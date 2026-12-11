import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { DomainError } from '../../../domain/errors/DomainError';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      mensaje: 'Los datos enviados no cumplen el esquema requerido.',
      detalles: err.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    });
  }

  if (err instanceof DomainError) {
    return res.status(err.statusCode).json({
      error: err.code,
      mensaje: err.message,
      detalles: err.details,
    });
  }

  console.error('[UNHANDLED_ERROR]', err);
  return res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    mensaje: 'Sistema momentáneamente fuera de servicio. Intente nuevamente.',
  });
}
