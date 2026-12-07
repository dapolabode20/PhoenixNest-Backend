import { Permission } from '../config/permissions';

// Admin login reuses `LoginBody` from auth.dto.ts.

export interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
}

export interface InviteAdminBody {
  name: string;
  email: string;
  roleId: string;
}

export interface ChangeRoleBody {
  roleId: string;
}

// Used to create a role and to update one.
export interface SaveRoleBody {
  name: string;
  description?: string;
  permissions: Permission[];
}

// For /team/:id and /roles/:id.
export interface IdParams {
  id: string;
}
