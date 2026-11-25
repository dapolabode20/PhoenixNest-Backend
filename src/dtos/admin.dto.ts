// Admin login reuses `LoginBody` from auth.dto.ts.

export interface ChangePasswordBody {
  currentPassword: string;
  newPassword: string;
}
