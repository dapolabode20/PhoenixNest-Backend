import mongoose, { Document, Schema } from 'mongoose';

// Admin portal accounts. Kept separate from `User` (founders and investors),
// since admins have no profile and don't sign up themselves.
export interface IAdmin extends Document {
  name: string;
  email: string;
  password?: string; // bcrypt hash; empty until an invited admin sets one
  roleId: mongoose.Types.ObjectId;
  status: 'active' | 'invited';
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AdminSchema = new Schema<IAdmin>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    status: { type: String, enum: ['active', 'invited'], default: 'invited' },
    lastLoginAt: { type: Date }
  },
  { timestamps: true }
);

export const Admin = mongoose.model<IAdmin>('Admin', AdminSchema);
