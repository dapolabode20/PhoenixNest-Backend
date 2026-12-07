import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../config/config';
import { ALL_PERMISSIONS } from '../config/permissions';
import { roleRepository } from '../repositories/role.repository';
import { adminRepository } from '../repositories/admin.repository';

const SUPER_ADMIN_ROLE = 'Super Admin';

// Runs on every server start, once the database is connected.
// 1. Makes sure the Super Admin role exists and has every permission, so new
//    modules added to PERMISSIONS reach it automatically.
// 2. Creates the first admin from ADMIN_SEED_* only when there are no admins
//    at all. After that the .env values are ignored: credentials are changed
//    from the portal, and editing .env can't reset or add a Super Admin.
export async function seedSuperAdmin(): Promise<void> {
  const roleResult = await roleRepository.findByName(SUPER_ADMIN_ROLE);
  if (roleResult.err) {
    console.error('Super Admin seed: failed to look up role.', roleResult.err.message);
    return;
  }

  let roleId = roleResult.value?._id as mongoose.Types.ObjectId | undefined;
  if (roleId) {
    await roleRepository.updateById(roleId.toString(), { permissions: ALL_PERMISSIONS });
  } else {
    const created = await roleRepository.createRole({
      name: SUPER_ADMIN_ROLE,
      description: 'Full access to everything, including the team and roles.',
      permissions: ALL_PERMISSIONS,
      system: true
    });
    if (created.err || !created.value) {
      console.error('Super Admin seed: failed to create role.', created.err?.message);
      return;
    }
    roleId = created.value._id as mongoose.Types.ObjectId;
    console.log(`Super Admin seed: created role "${SUPER_ADMIN_ROLE}".`);
  }

  const countResult = await adminRepository.count();
  if (countResult.err) {
    console.error('Super Admin seed: failed to count admins.', countResult.err.message);
    return;
  }
  if (countResult.value) return; // admins already exist, nothing to seed

  const { adminSeedName: name, adminSeedEmail: email, adminSeedPassword: password } = config;
  const missing = [
    !name && 'ADMIN_SEED_NAME',
    !email && 'ADMIN_SEED_EMAIL',
    !password && 'ADMIN_SEED_PASSWORD'
  ].filter(Boolean);
  if (missing.length) {
    console.warn(`Super Admin seed: no admins yet and ${missing.join(', ')} not set. Nobody can log in to the admin portal until they are.`);
    return;
  }
  if (password.length < 8) {
    console.warn('Super Admin seed: ADMIN_SEED_PASSWORD must be at least 8 characters. No admin created.');
    return;
  }

  const created = await adminRepository.createAdmin({
    name,
    email,
    password: await bcrypt.hash(password, 10),
    roleId,
    status: 'active'
  });
  if (created.err) {
    console.error('Super Admin seed: failed to create admin.', created.err.message);
    return;
  }
  console.log(`Super Admin seed: created admin ${email}.`);
}
