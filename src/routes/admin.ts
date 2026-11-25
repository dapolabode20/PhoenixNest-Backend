import { Router } from 'express';
import { loginAdmin, getAdminMe, changeAdminPassword } from '../controllers/admin.controller';
import { authenticateAdmin } from '../middlewares/authenticateAdmin';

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
router.get('/auth/me', authenticateAdmin, getAdminMe);

/**
 * POST /api/admin/auth/change-password
 * Body: { currentPassword, newPassword }
 */
router.post('/auth/change-password', authenticateAdmin, changeAdminPassword);

export default router;
