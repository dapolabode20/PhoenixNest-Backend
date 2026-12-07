import { Request, Response } from 'express';
import Joi from 'joi';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { ValidationHelper, objectId } from '../helpers/validation.helper';
import { createErrorResponse, createSuccessResponse } from '../helpers/response.utils';
import { httpStatus } from '../helpers/httpStatus.utils';
import { adminRepository } from '../repositories/admin.repository';
import { roleRepository } from '../repositories/role.repository';
import { tokenRepository } from '../repositories/token.repository';
import { emailService } from '../services/email.service';
import { PERMISSIONS, Permission } from '../config/permissions';
import { IRole } from '../models/role.model';
import { toAdminUser } from './admin.controller';
import { InviteAdminBody, ChangeRoleBody, SaveRoleBody, IdParams } from '../dtos/admin.dto';

// Returns the validated value, or sends the 400 and returns undefined,
// so handlers can just `if (!body) return;`.
function parseOrReject<T>(res: Response, data: unknown, schema: Joi.ObjectSchema): T | undefined {
  const validation = ValidationHelper.validateObject<T>(data, schema);
  if (validation.err || !validation.value) {
    res.status(httpStatus.badRequest).json(createErrorResponse(validation.err?.message ?? 'Invalid request.', validation.err));
    return undefined;
  }
  return validation.value;
}

// True if every permission in `wanted` is also in `mine`. An admin can only
// give out, or manage, access they have themselves.
function canGrant(mine: Permission[], wanted: Permission[]): boolean {
  return wanted.every((p) => p.action.every((action) =>
    mine.some((m) => m.tag === p.tag && m.action.includes(action))
  ));
}

// Sends the 400 and returns true if `role` (the Super Admin role) has only
// one member left, so that member can't be removed or given another role.
async function rejectIfLastSuperAdmin(role: IRole, res: Response): Promise<boolean> {
  const countResult = await adminRepository.countByRole(String(role._id));
  if (countResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to count Super Admins.'));
    return true;
  }
  if ((countResult.value ?? 0) <= 1) {
    res.status(httpStatus.badRequest).json(createErrorResponse('There must always be at least one Super Admin.'));
    return true;
  }
  return false;
}

const idParamsSchema = Joi.object({ id: objectId.required() });

const permissionsSchema = Joi.array()
  .items(Joi.object({
    tag: Joi.string().valid(...Object.keys(PERMISSIONS)).required(),
    action: Joi.array().items(Joi.string().valid('view', 'create', 'update', 'delete')).min(1).unique().required()
  }))
  .min(1)
  .unique('tag')
  .required()
  .messages({ 'array.min': 'Give the role access to at least one module.' });

// ---------------------------------------------------------------------------
// GET /api/admin/team
// ---------------------------------------------------------------------------
export const listTeam = async (req: Request, res: Response) => {
  const [adminsResult, rolesResult] = await Promise.all([adminRepository.findAll(), roleRepository.findAll()]);
  if (adminsResult.err || rolesResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve team.'));
    return;
  }

  const roleNames = new Map((rolesResult.value ?? []).map((role) => [String(role._id), role.name]));
  const members = (adminsResult.value ?? []).map((admin) =>
    toAdminUser(admin, roleNames.get(String(admin.roleId)) ?? 'No role')
  );

  res.status(httpStatus.ok).json(createSuccessResponse(members, 'Team retrieved successfully.'));
};

// ---------------------------------------------------------------------------
// POST /api/admin/team/invite
// Body: { name, email, roleId }
// Emails the new admin a temporary password. If the email can't be sent, the
// invite is undone so nothing is left half-done; the Super Admin can retry.
// ---------------------------------------------------------------------------
export const inviteMember = async (req: Request, res: Response) => {
  const body = parseOrReject<InviteAdminBody>(res, req.body, Joi.object({
    name: Joi.string().trim().required(),
    email: Joi.string().trim().lowercase().email().required(),
    roleId: objectId.required()
  }));
  if (!body) return;

  const roleResult = await roleRepository.findById(body.roleId);
  if (roleResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve role.'));
    return;
  }
  const role = roleResult.value;
  if (!role) {
    res.status(httpStatus.notFound).json(createErrorResponse('That role no longer exists.'));
    return;
  }
  if (!canGrant(req.admin!.role.permissions, role.permissions)) {
    res.status(httpStatus.forbidden).json(createErrorResponse(`You can't give the ${role.name} role — it has access you don't have.`));
    return;
  }

  const existing = await adminRepository.findByEmail(body.email);
  if (existing.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to check email.'));
    return;
  }
  if (existing.value) {
    res.status(httpStatus.conflict).json(createErrorResponse('Someone with this email is already on the team.'));
    return;
  }

  // 12 random characters. Only the hash is saved; the email is the one place
  // the plain password appears.
  const temporaryPassword = crypto.randomBytes(9).toString('base64url');
  const created = await adminRepository.createAdmin({
    name: body.name,
    email: body.email,
    password: await bcrypt.hash(temporaryPassword, 10),
    roleId: role._id as mongoose.Types.ObjectId,
    status: 'invited'
  });
  if (created.err || !created.value) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to create invite.'));
    return;
  }

  const sent = await emailService.sendAdminInviteEmail(body.email, role.name, temporaryPassword);
  if (sent.err) {
    console.log(sent.err.message);
    await adminRepository.deleteById(String(created.value._id));
    res.status(httpStatus.serverError).json(createErrorResponse("Couldn't send the invite email. Please try again."));
    return;
  }

  res.status(httpStatus.created).json(createSuccessResponse(toAdminUser(created.value, role.name), 'Invitation sent.'));
};

// ---------------------------------------------------------------------------
// PATCH /api/admin/team/:id/role
// Body: { roleId }
// ---------------------------------------------------------------------------
export const changeMemberRole = async (req: Request, res: Response) => {
  const params = parseOrReject<IdParams>(res, req.params, idParamsSchema);
  if (!params) return;
  const body = parseOrReject<ChangeRoleBody>(res, req.body, Joi.object({ roleId: objectId.required() }));
  if (!body) return;

  if (params.id === String(req.admin!.account._id)) {
    res.status(httpStatus.badRequest).json(createErrorResponse("You can't change your own role. Ask another Super Admin."));
    return;
  }

  const memberResult = await adminRepository.findById(params.id);
  if (memberResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve team member.'));
    return;
  }
  const member = memberResult.value;
  if (!member) {
    res.status(httpStatus.notFound).json(createErrorResponse('Team member not found.'));
    return;
  }

  const [currentRoleResult, newRoleResult] = await Promise.all([
    roleRepository.findById(String(member.roleId)),
    roleRepository.findById(body.roleId)
  ]);
  if (currentRoleResult.err || newRoleResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve role.'));
    return;
  }
  const currentRole = currentRoleResult.value;
  const newRole = newRoleResult.value;
  if (!newRole) {
    res.status(httpStatus.notFound).json(createErrorResponse('That role no longer exists.'));
    return;
  }

  const mine = req.admin!.role.permissions;
  if (!canGrant(mine, newRole.permissions)) {
    res.status(httpStatus.forbidden).json(createErrorResponse(`You can't give the ${newRole.name} role — it has access you don't have.`));
    return;
  }
  if (currentRole && !canGrant(mine, currentRole.permissions)) {
    res.status(httpStatus.forbidden).json(createErrorResponse(`You can't change ${member.name}'s role — their role has access you don't have.`));
    return;
  }
  if (currentRole?.system && !newRole.system && await rejectIfLastSuperAdmin(currentRole, res)) return;

  const updated = await adminRepository.updateById(params.id, { roleId: newRole._id as mongoose.Types.ObjectId });
  if (updated.err || !updated.value) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to change role.'));
    return;
  }

  res.status(httpStatus.ok).json(createSuccessResponse(toAdminUser(updated.value, newRole.name), 'Role changed successfully.'));
};

// ---------------------------------------------------------------------------
// DELETE /api/admin/team/:id
// ---------------------------------------------------------------------------
export const removeMember = async (req: Request, res: Response) => {
  const params = parseOrReject<IdParams>(res, req.params, idParamsSchema);
  if (!params) return;

  if (params.id === String(req.admin!.account._id)) {
    res.status(httpStatus.badRequest).json(createErrorResponse("You can't remove yourself."));
    return;
  }

  const memberResult = await adminRepository.findById(params.id);
  if (memberResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve team member.'));
    return;
  }
  const member = memberResult.value;
  if (!member) {
    res.status(httpStatus.notFound).json(createErrorResponse('Team member not found.'));
    return;
  }

  const roleResult = await roleRepository.findById(String(member.roleId));
  if (roleResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve role.'));
    return;
  }
  const role = roleResult.value;
  if (role && !canGrant(req.admin!.role.permissions, role.permissions)) {
    res.status(httpStatus.forbidden).json(createErrorResponse(`You can't remove ${member.name} — their role has access you don't have.`));
    return;
  }
  if (role?.system && await rejectIfLastSuperAdmin(role, res)) return;

  const deleted = await adminRepository.deleteById(params.id);
  if (deleted.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to remove team member.'));
    return;
  }
  // End their session now, rather than on their next request.
  await tokenRepository.deleteByUserId(params.id);

  res.status(httpStatus.ok).json(createSuccessResponse(null, `Removed ${member.name} from the team.`));
};

// ---------------------------------------------------------------------------
// GET /api/admin/roles
// ---------------------------------------------------------------------------
export const listRoles = async (req: Request, res: Response) => {
  const [rolesResult, adminsResult] = await Promise.all([roleRepository.findAll(), adminRepository.findAll()]);
  if (rolesResult.err || adminsResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve roles.'));
    return;
  }

  // Count members per role from one list of admins, instead of a query per role.
  const memberCounts = new Map<string, number>();
  for (const admin of adminsResult.value ?? []) {
    const key = String(admin.roleId);
    memberCounts.set(key, (memberCounts.get(key) ?? 0) + 1);
  }

  const roles = (rolesResult.value ?? []).map((role) => ({
    _id: role._id,
    name: role.name,
    description: role.description ?? '',
    permissions: role.permissions,
    system: role.system,
    createdAt: role.createdAt,
    memberCount: memberCounts.get(String(role._id)) ?? 0
  }));

  res.status(httpStatus.ok).json(createSuccessResponse(roles, 'Roles retrieved successfully.'));
};

// ---------------------------------------------------------------------------
// POST /api/admin/roles        (create)
// PUT  /api/admin/roles/:id    (update)
// Body: { name, description?, permissions }
// ---------------------------------------------------------------------------
export const createRole = (req: Request, res: Response) => saveRole(req, res, undefined);

export const updateRole = async (req: Request, res: Response) => {
  const params = parseOrReject<IdParams>(res, req.params, idParamsSchema);
  if (!params) return;
  await saveRole(req, res, params.id);
};

async function saveRole(req: Request, res: Response, id: string | undefined) {
  const body = parseOrReject<SaveRoleBody>(res, req.body, Joi.object({
    name: Joi.string().trim().required(),
    description: Joi.string().trim().allow('').optional(),
    permissions: permissionsSchema
  }));
  if (!body) return;

  const rolesResult = await roleRepository.findAll();
  if (rolesResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve roles.'));
    return;
  }
  const roles = rolesResult.value ?? [];
  const mine = req.admin!.role.permissions;

  // Updating: the role must exist, mustn't be Super Admin, and mustn't have
  // more access than you (the same rule as changing a member's role).
  const existing = id ? roles.find((r) => String(r._id) === id) : undefined;
  if (id) {
    if (!existing) {
      res.status(httpStatus.notFound).json(createErrorResponse('Role not found.'));
      return;
    }
    if (existing.system) {
      res.status(httpStatus.badRequest).json(createErrorResponse("The Super Admin role can't be changed."));
      return;
    }
    if (!canGrant(mine, existing.permissions)) {
      res.status(httpStatus.forbidden).json(createErrorResponse(`You can't edit the ${existing.name} role — it has access you don't have.`));
      return;
    }
  }

  // Joi checks tags and actions separately; this checks each pair, e.g.
  // DOCUMENTS has no `delete`.
  const badPair = body.permissions.find((p) => p.action.some((a) => !(PERMISSIONS[p.tag] as readonly string[]).includes(a)));
  if (badPair) {
    res.status(httpStatus.badRequest).json(createErrorResponse(`${badPair.tag} only supports: ${PERMISSIONS[badPair.tag].join(', ')}.`));
    return;
  }
  if (!canGrant(mine, body.permissions)) {
    res.status(httpStatus.forbidden).json(createErrorResponse("You can't give a role access you don't have yourself."));
    return;
  }
  if (roles.some((r) => r.name.toLowerCase() === body.name.toLowerCase() && String(r._id) !== id)) {
    res.status(httpStatus.conflict).json(createErrorResponse('A role with this name already exists.'));
    return;
  }

  const data = { name: body.name, description: body.description ?? '', permissions: body.permissions };

  if (!existing) {
    const created = await roleRepository.createRole(data);
    if (created.err || !created.value) {
      res.status(httpStatus.serverError).json(createErrorResponse('Failed to create role.'));
      return;
    }
    res.status(httpStatus.created).json(createSuccessResponse(created.value, 'Role created successfully.'));
    return;
  }

  const updated = await roleRepository.updateById(String(existing._id), data);
  if (updated.err || !updated.value) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to update role.'));
    return;
  }
  res.status(httpStatus.ok).json(createSuccessResponse(updated.value, 'Role updated successfully.'));
}

// ---------------------------------------------------------------------------
// DELETE /api/admin/roles/:id
// ---------------------------------------------------------------------------
export const deleteRole = async (req: Request, res: Response) => {
  const params = parseOrReject<IdParams>(res, req.params, idParamsSchema);
  if (!params) return;

  const roleResult = await roleRepository.findById(params.id);
  if (roleResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to retrieve role.'));
    return;
  }
  const role = roleResult.value;
  if (!role) {
    res.status(httpStatus.notFound).json(createErrorResponse('Role not found.'));
    return;
  }
  if (role.system) {
    res.status(httpStatus.badRequest).json(createErrorResponse("The Super Admin role can't be deleted."));
    return;
  }

  const countResult = await adminRepository.countByRole(params.id);
  if (countResult.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to count role members.'));
    return;
  }
  const members = countResult.value ?? 0;
  if (members > 0) {
    res.status(httpStatus.badRequest).json(createErrorResponse(
      `${members} team ${members === 1 ? 'member has' : 'members have'} this role. Move them to another role first.`
    ));
    return;
  }

  const deleted = await roleRepository.deleteById(params.id);
  if (deleted.err) {
    res.status(httpStatus.serverError).json(createErrorResponse('Failed to delete role.'));
    return;
  }
  res.status(httpStatus.ok).json(createSuccessResponse(null, `Deleted the ${role.name} role.`));
};
