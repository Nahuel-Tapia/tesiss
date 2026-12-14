import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { errorHandler } from './middlewares/errorHandler';
import { AppUseCases, buildApiRouter } from './routes/apiRoutes';

export function createApp(useCases: AppUseCases, corsOrigin = 'http://localhost:5173') {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  const allowedOrigins = corsOrigin.split(',').map((s) => s.trim());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Permite peticiones sin origin (curl/Postman) y orígenes configurados o red LAN en desarrollo mobile
        if (
          !origin ||
          allowedOrigins.includes(origin) ||
          /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(new Error('Origen CORS no autorizado'));
      },
      credentials: true,
      exposedHeaders: ['X-Fallback-Format', 'Content-Disposition'],
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(cookieParser());

  app.use(
    '/api/v1/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 40,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'RATE_LIMITED', mensaje: 'Demasiados intentos. Aguarde unos minutos.' },
    })
  );

  app.use('/api/v1', buildApiRouter(useCases));
  app.use(errorHandler);

  return app;
}
