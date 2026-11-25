// Every admin module and the actions it supports. This must match the admin
// portal's list. Roles can only be given permissions from here, and the
// Super Admin role gets all of them.
export const PERMISSIONS = {
  STARTUPS: ['view', 'update', 'delete'],
  INVESTORS: ['view', 'update', 'delete'],
  DOCUMENTS: ['view', 'update'],
  DOCUMENT_REQUIREMENTS: ['view', 'create', 'update'],
  SUBSCRIPTION: ['view', 'update'],
  TEAM: ['view', 'create', 'update', 'delete'],
  ACTIVITY_LOG: ['view']
} as const;

export type PermissionTag = keyof typeof PERMISSIONS;
export type PermissionAction = 'view' | 'create' | 'update' | 'delete';

// Stored on a role, e.g. { tag: 'STARTUPS', action: ['view', 'update'] }.
// The shape matches what the admin portal sends and expects back.
export interface Permission {
  tag: PermissionTag;
  action: PermissionAction[];
}

// Every permission, used for the Super Admin role.
export const ALL_PERMISSIONS: Permission[] = Object.entries(PERMISSIONS).map(([tag, actions]) => ({
  tag: tag as PermissionTag,
  action: [...actions]
}));
