import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  dbDriver: (process.env.DB_DRIVER ?? (process.env.DATABASE_URL ? 'postgres' : 'local')) as 'postgres' | 'local',
  databaseUrl: process.env.DATABASE_URL ?? '',
  optimizerServiceUrl: process.env.OPTIMIZER_SERVICE_URL ?? 'http://127.0.0.1:8000',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-tesis-jwt-secret-san-juan-2026',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-tesis-refresh-secret-san-juan-2026',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174',
  inactivityMinutes: Number(process.env.INACTIVITY_MINUTES ?? 60),
  maxFailedLoginAttempts: Number(process.env.MAX_FAILED_LOGIN_ATTEMPTS ?? 5),
};
