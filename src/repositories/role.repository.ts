import { Role, IRole } from '../models/role.model';
import { Result } from '../helpers/result.helpers';
import { Model, Document } from 'mongoose';

interface IRoleRepository {
  createRole(data: Partial<IRole>): Promise<Result<IRole>>;
  findById(id: string): Promise<Result<IRole | null>>;
  findByName(name: string): Promise<Result<IRole | null>>;
  updateById(id: string, data: Partial<IRole>): Promise<Result<IRole | null>>;
}

export class RoleRepository implements IRoleRepository {
  constructor(
    private readonly model: Model<IRole & Document>
  ) { }

  async createRole(data: Partial<IRole>): Promise<Result<IRole>> {
    try {
      const role = new this.model(data);
      await role.save();
      return Result.value(role);
    } catch (error) {
      return Result.error(new Error('Failed to create role'));
    }
  }

  async findById(id: string): Promise<Result<IRole | null>> {
    try {
      const role = await this.model.findById(id).exec();
      return Result.value(role);
    } catch (error) {
      return Result.error(new Error('Failed to find role by id'));
    }
  }

  async findByName(name: string): Promise<Result<IRole | null>> {
    try {
      const role = await this.model.findOne({ name }).exec();
      return Result.value(role);
    } catch (error) {
      return Result.error(new Error('Failed to find role by name'));
    }
  }

  async updateById(id: string, data: Partial<IRole>): Promise<Result<IRole | null>> {
    try {
      const role = await this.model.findByIdAndUpdate(id, data, { returnDocument: 'after' }).exec();
      return Result.value(role);
    } catch (error) {
      return Result.error(new Error('Failed to update role'));
    }
  }
}

export const roleRepository = new RoleRepository(Role);
