import { Admin, IAdmin } from '../models/admin.model';
import { Result } from '../helpers/result.helpers';
import { Model, Document } from 'mongoose';

interface IAdminRepository {
  createAdmin(data: Partial<IAdmin>): Promise<Result<IAdmin>>;
  findById(id: string): Promise<Result<IAdmin | null>>;
  findByEmail(email: string): Promise<Result<IAdmin | null>>;
  updateById(id: string, data: Partial<IAdmin>): Promise<Result<IAdmin | null>>;
  count(): Promise<Result<number>>;
  countByRole(roleId: string): Promise<Result<number>>;
  findAll(): Promise<Result<IAdmin[]>>;
  deleteById(id: string): Promise<Result<boolean>>;
}

export class AdminRepository implements IAdminRepository {
  constructor(
    private readonly model: Model<IAdmin & Document>
  ) { }

  async createAdmin(data: Partial<IAdmin>): Promise<Result<IAdmin>> {
    try {
      const admin = new this.model(data);
      await admin.save();
      return Result.value(admin);
    } catch (error) {
      return Result.error(new Error('Failed to create admin'));
    }
  }

  async findById(id: string): Promise<Result<IAdmin | null>> {
    try {
      const admin = await this.model.findById(id).exec();
      return Result.value(admin);
    } catch (error) {
      return Result.error(new Error('Failed to find admin by id'));
    }
  }

  async findByEmail(email: string): Promise<Result<IAdmin | null>> {
    try {
      const admin = await this.model.findOne({ email: email.toLowerCase().trim() }).exec();
      return Result.value(admin);
    } catch (error) {
      return Result.error(new Error('Failed to find admin by email'));
    }
  }

  async updateById(id: string, data: Partial<IAdmin>): Promise<Result<IAdmin | null>> {
    try {
      const admin = await this.model.findByIdAndUpdate(id, data, { returnDocument: 'after' }).exec();
      return Result.value(admin);
    } catch (error) {
      return Result.error(new Error('Failed to update admin'));
    }
  }

  async count(): Promise<Result<number>> {
    try {
      const total = await this.model.countDocuments().exec();
      return Result.value(total);
    } catch (error) {
      return Result.error(new Error('Failed to count admins'));
    }
  }

  async countByRole(roleId: string): Promise<Result<number>> {
    try {
      const total = await this.model.countDocuments({ roleId }).exec();
      return Result.value(total);
    } catch (error) {
      return Result.error(new Error('Failed to count admins by role'));
    }
  }

  async findAll(): Promise<Result<IAdmin[]>> {
    try {
      const admins = await this.model.find().sort({ createdAt: 1 }).exec();
      return Result.value(admins);
    } catch (error) {
      return Result.error(new Error('Failed to list admins'));
    }
  }

  async deleteById(id: string): Promise<Result<boolean>> {
    try {
      const result = await this.model.deleteOne({ _id: id }).exec();
      return Result.value(result.deletedCount === 1);
    } catch (error) {
      return Result.error(new Error('Failed to delete admin'));
    }
  }
}

export const adminRepository = new AdminRepository(Admin);
