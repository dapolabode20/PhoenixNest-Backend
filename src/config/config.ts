import dotenv from 'dotenv';

export interface AppConfig {
  environment: string;
  port: number;
  dbUrl: string;
  accessTokenSecret: string;
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
  brevoApiKey: string;
  smtpFromAddress: string;
  // Only used by `npm run seed:admin`, so they're optional: the server starts
  // without them, and the seed script says which one is missing.
  adminSeedName: string;
  adminSeedEmail: string;
  adminSeedPassword: string;
  // SMTP fields kept for reference in case we revert to Nodemailer/SMTP
  // smtpHost: string;
  // smtpPort: number;
  // smtpUser: string;
  // smtpPass: string;
}

// Load environment variables
dotenv.config({ quiet: true });

function getEnvVariable(key: string): string {
  const value = process.env[key];
  if (!value && process.env.NODE_ENV !== 'test') {
    throw new Error(`Environment variable ${key} is not defined`);
  }
  return value || '';
}

const config: AppConfig = {
  environment: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3001,
  dbUrl: getEnvVariable('DB_URL'),
  accessTokenSecret: getEnvVariable('ACCESS_TOKEN_SECRET'),
  cloudinaryCloudName: getEnvVariable('CLOUDINARY_CLOUD_NAME'),
  cloudinaryApiKey: getEnvVariable('CLOUDINARY_API_KEY'),
  cloudinaryApiSecret: getEnvVariable('CLOUDINARY_API_SECRET'),
  brevoApiKey: getEnvVariable('BREVO_API_KEY'),
  smtpFromAddress: getEnvVariable('SMTP_FROM_ADDRESS'),
  adminSeedName: process.env.ADMIN_SEED_NAME ?? '',
  adminSeedEmail: process.env.ADMIN_SEED_EMAIL ?? '',
  adminSeedPassword: process.env.ADMIN_SEED_PASSWORD ?? ''
  // smtpHost: getEnvVariable('SMTP_HOST'),
  // smtpPort: Number(process.env.SMTP_PORT) || 587,
  // smtpUser: getEnvVariable('SMTP_USER'),
  // smtpPass: getEnvVariable('SMTP_PASS'),
};

// const _loggable: any = { ...config };
// console.dir({ env: _loggable }, { depth: null, colors: true });

export default config;
