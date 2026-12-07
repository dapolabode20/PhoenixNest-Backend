import { Request, Response } from 'express';
import Joi from 'joi';
import bcrypt from 'bcryptjs';
import { ValidationHelper } from '../helpers/validation.helper';
import { createAccessToken } from '../helpers/createAccessToken.utils';
import { createErrorResponse, createSuccessResponse } from '../helpers/response.utils';
import { httpStatus } from '../helpers/httpStatus.utils';
import { adminRepository } from '../repositories/admin.repository';
import { roleRepository } from '../repositories/role.repository';
import { tokenRepository } from '../repositories/token.repository';
import { IAdmin } from '../models/admin.model';
import { IRole } from '../models/role.model';
import { LoginBody } from '../dtos/auth.dto';
import { ChangePasswordBody } from '../dtos/admin.dto';

// One admin as the portal shows it (login, /me and the team list).
// The password hash is never included.
export function toAdminUser(account: IAdmin, roleName: string) {
  return {
    _id: account._id,
    name: account.name,
    email: account.email,
    roleId: account.roleId,
    roleName,
    status: account.status,
    lastLoginAt: account.lastLoginAt ?? null
  };
}

// The `{ user, permissions }` shape the admin portal expects from login and /me.
function toAdminResponse(account: IAdmin, role: IRole) {
  return { user: toAdminUser(account, role.name), permissions: role.permissions };
}

// ---------------------------------------------------------------------------
// POST /api/admin/auth/login
// ---------------------------------------------------------------------------
export const loginAdmin = async (req: Request, res: Response) => {
  const validation = ValidationHelper.validateObject<LoginBody>(req.body, Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  }));
  if (validation.err) {
    res.status(httpStatus.badRequest).json(createErrorResponse(validation.err.message, validation.err));
    return;
  }
  if (!validation.value) {
    res.status(httpStatus.badRequest).json(createErrorResponse('Invalid request body.'));
    return;
  }

  const { email, password } = validation.value;

  const adminResult = await adminRepository.findByEmail(email);
  if (adminResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve admin.'));
    return;
  }

  // Same message for every failure, so the response never reveals which
  // emails belong to admins.
  const account = adminResult.value;
  const passwordMatch = account?.password ? await bcrypt.compare(password, account.password) : false;
  if (!account || !passwordMatch) {
    res.status(httpStatus.unauthorized).json(createErrorResponse('Invalid email or password.'));
    return;
  }

  const roleResult = await roleRepository.findById(account.roleId.toString());
  if (roleResult.err || !roleResult.value) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve admin role.'));
    return;
  }

  const adminId = String(account._id);
  const tokenResult = createAccessToken({ adminId, email: account.email, type: 'admin' });
  if (!tokenResult) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to create access token.'));
    return;
  }

  // One stored token per account, the same as user login.
  const existingToken = await tokenRepository.findByUserId(adminId);
  if (existingToken.value) {
    await tokenRepository.updateToken(existingToken.value._id.toString(), { token: tokenResult.token, expiresAt: tokenResult.expiresAt });
  } else {
    await tokenRepository.createToken({ userId: adminId as any, token: tokenResult.token, expiresAt: tokenResult.expiresAt });
  }

  // An invited admin becomes active the first time they log in with the
  // temporary password from their invite email.
  const updated = await adminRepository.updateById(adminId, { lastLoginAt: new Date(), status: 'active' });
  if (updated.err || !updated.value) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to complete login.'));
    return;
  }

  res.status(httpStatus.ok).json(createSuccessResponse(
    { token: tokenResult.token, ...toAdminResponse(updated.value, roleResult.value) },
    'Login successful.'
  ));
};

// ---------------------------------------------------------------------------
// GET /api/admin/auth/me
// The portal calls this on load to refresh the signed-in admin and their
// permissions. `authenticateAdmin` has already loaded both.
// ---------------------------------------------------------------------------
export const getCurrentAdmin = async (req: Request, res: Response) => {
  const { account, role } = req.admin!;
  res.status(httpStatus.ok).json(createSuccessResponse(toAdminResponse(account, role), 'Admin retrieved successfully.'));
};

// ---------------------------------------------------------------------------
// POST /api/admin/auth/change-password
// ---------------------------------------------------------------------------
export const changeAdminPassword = async (req: Request, res: Response) => {
  const validation = ValidationHelper.validateObject<ChangePasswordBody>(req.body, Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(8).required()
  }));
  if (validation.err) {
    res.status(httpStatus.badRequest).json(createErrorResponse(validation.err.message, validation.err));
    return;
  }
  if (!validation.value) {
    res.status(httpStatus.badRequest).json(createErrorResponse('Invalid request body.'));
    return;
  }

  const { currentPassword, newPassword } = validation.value;
  const { account } = req.admin!;

  const currentMatch = account.password ? await bcrypt.compare(currentPassword, account.password) : false;
  if (!currentMatch) {
    res.status(httpStatus.badRequest).json(createErrorResponse('Your current password is incorrect.'));
    return;
  }
  if (currentPassword === newPassword) {
    res.status(httpStatus.badRequest).json(createErrorResponse("Choose a password you haven't used here before."));
    return;
  }

  const updated = await adminRepository.updateById(String(account._id), {
    password: await bcrypt.hash(newPassword, 10)
  });
  if (updated.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to update password.'));
    return;
  }

  res.status(httpStatus.ok).json(createSuccessResponse(null, 'Password changed successfully.'));
};
