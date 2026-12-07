import mongoose, { Document, Schema } from 'mongoose';
import { PERMISSIONS, Permission } from '../config/permissions';

export interface IRole extends Document {
  name: string;
  description?: string;
  permissions: Permission[];
  system: boolean; // true only for Super Admin, which can't be edited or deleted
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<IRole>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, trim: true },
    permissions: {
      type: [
        {
          _id: false,
          tag: { type: String, enum: Object.keys(PERMISSIONS), required: true },
          action: { type: [String], enum: ['view', 'create', 'update', 'delete'], required: true }
        }
      ],
      default: []
    },
    system: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const Role = mongoose.model<IRole>('Role', RoleSchema);
