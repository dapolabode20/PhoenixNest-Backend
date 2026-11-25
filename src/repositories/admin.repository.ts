import { Admin, IAdmin } from '../models/admin.model';
import { Result } from '../helpers/result.helpers';
import { Model, Document } from 'mongoose';

interface IAdminRepository {
  createAdmin(data: Partial<IAdmin>): Promise<Result<IAdmin>>;
  findById(id: string): Promise<Result<IAdmin | null>>;
  findByEmail(email: string): Promise<Result<IAdmin | null>>;
  updateById(id: string, data: Partial<IAdmin>): Promise<Result<IAdmin | null>>;
  count(): Promise<Result<number>>;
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
}

export const adminRepository = new AdminRepository(Admin);
