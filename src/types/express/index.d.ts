import 'express-serve-static-core';
import { JwtPayload } from 'jsonwebtoken';
import { IAdmin } from '../../models/admin.model';
import { IRole } from '../../models/role.model';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: JwtPayload & {
      userId: string;
      email: string;
      profile: 'business_owner' | 'investor';
    };
    // Set by `authenticateAdmin` on admin routes.
    admin?: {
      account: IAdmin;
      role: IRole;
    };
    files?: {
      [fieldname: string]: Express.Multer.File[];
    } | Express.Multer.File[];
  }
}