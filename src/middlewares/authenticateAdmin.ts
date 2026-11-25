import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../helpers/verifyAccessToken';
import { createErrorResponse } from '../helpers/response.utils';
import { httpStatus } from '../helpers/httpStatus.utils';
import { adminRepository } from '../repositories/admin.repository';
import { roleRepository } from '../repositories/role.repository';

// Like `authenticate`, but for admin routes. Only accepts admin tokens, and
// loads the admin and their role on every request, so a removed admin or a
// changed role takes effect immediately.
export const authenticateAdmin = async (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) {
    res.status(httpStatus.unauthorized).json(createErrorResponse('Access token is missing'));
    return;
  }

  const result = await verifyAccessToken(token);
  if (!result.ok) {
    res.status(httpStatus.unauthorized).json(createErrorResponse(result.reason));
    return;
  }
  if (result.payload.type !== 'admin') {
    res.status(httpStatus.unauthorized).json(createErrorResponse('Admin access token required'));
    return;
  }

  const adminResult = await adminRepository.findById(result.payload.adminId);
  if (adminResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve admin.'));
    return;
  }
  const account = adminResult.value;
  if (!account || account.status !== 'active') {
    res.status(httpStatus.unauthorized).json(createErrorResponse('Your account no longer exists.'));
    return;
  }

  const roleResult = await roleRepository.findById(account.roleId.toString());
  if (roleResult.err || !roleResult.value) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve admin role.'));
    return;
  }

  req.admin = { account, role: roleResult.value };
  next();
};
