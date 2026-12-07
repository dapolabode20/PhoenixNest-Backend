import { Request, Response, NextFunction } from 'express';
import { PERMISSIONS, PermissionTag } from '../config/permissions';
import { createErrorResponse } from '../helpers/response.utils';
import { httpStatus } from '../helpers/httpStatus.utils';

// Use after `authenticateAdmin`, e.g. requirePermission('STARTUPS', 'delete').
// Only lets the request through if the admin's role has that action on that
// module. TypeScript only accepts actions the module supports.
export const requirePermission = <T extends PermissionTag>(
  tag: T,
  action: (typeof PERMISSIONS)[T][number]
) => (req: Request, res: Response, next: NextFunction) => {
  const permissions = req.admin?.role.permissions ?? [];
  const allowed = permissions.some(
    (p) => p.tag === tag && p.action.includes(action)
  );
  if (!allowed) {
    res.status(httpStatus.forbidden).json(createErrorResponse("You don't have permission to do this."));
    return;
  }
  next();
};
