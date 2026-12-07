import { Router } from 'express';
import { loginAdmin, getCurrentAdmin, changeAdminPassword } from '../controllers/admin.controller';
import {
  listTeam,
  inviteMember,
  changeMemberRole,
  removeMember,
  listRoles,
  createRole,
  updateRole,
  deleteRole
} from '../controllers/adminTeam.controller';
import { authenticateAdmin } from '../middlewares/authenticateAdmin';
import { requirePermission } from '../middlewares/requirePermission';

const router = Router();

/**
 * POST /api/admin/auth/login
 * Body: { email, password }
 * Returns { token, user, permissions }.
 */
router.post('/auth/login', loginAdmin);

/**
 * GET /api/admin/auth/me
 * Returns the signed-in admin as { user, permissions }.
 */
router.get('/auth/me', authenticateAdmin, getCurrentAdmin);

/**
 * POST /api/admin/auth/change-password
 * Body: { currentPassword, newPassword }
 */
router.post('/auth/change-password', authenticateAdmin, changeAdminPassword);

// ---------------------------------------------------------------------------
// Team and roles: all need the TEAM permission for that action.
// ---------------------------------------------------------------------------

/**
 * GET /api/admin/team
 * Lists every admin, with their role name.
 */
router.get('/team', authenticateAdmin, requirePermission('TEAM', 'view'), listTeam);

/**
 * POST /api/admin/team/invite
 * Body: { name, email, roleId }
 * Emails the new admin a temporary password.
 */
router.post('/team/invite', authenticateAdmin, requirePermission('TEAM', 'create'), inviteMember);

/**
 * PATCH /api/admin/team/:id/role
 * Body: { roleId }
 */
router.patch('/team/:id/role', authenticateAdmin, requirePermission('TEAM', 'update'), changeMemberRole);

/**
 * DELETE /api/admin/team/:id
 */
router.delete('/team/:id', authenticateAdmin, requirePermission('TEAM', 'delete'), removeMember);

/**
 * GET /api/admin/roles
 * Lists every role, with how many admins have it (memberCount).
 */
router.get('/roles', authenticateAdmin, requirePermission('TEAM', 'view'), listRoles);

/**
 * POST /api/admin/roles
 * Body: { name, description?, permissions: [{ tag, action: [...] }] }
 */
router.post('/roles', authenticateAdmin, requirePermission('TEAM', 'create'), createRole);

/**
 * PUT /api/admin/roles/:id
 * Body: same as creating a role.
 */
router.put('/roles/:id', authenticateAdmin, requirePermission('TEAM', 'update'), updateRole);

/**
 * DELETE /api/admin/roles/:id
 * Only roles with no members, and never the Super Admin role.
 */
router.delete('/roles/:id', authenticateAdmin, requirePermission('TEAM', 'delete'), deleteRole);

export default router;
