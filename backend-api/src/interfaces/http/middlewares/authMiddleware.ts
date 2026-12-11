import { NextFunction, Request, Response } from 'express';
import { IAuditoriaRepository, ITokenService, JwtPayload } from '../../../application/ports';
import { RolNombre } from '../../../domain/entities';
import { ForbiddenError, UnauthorizedError } from '../../../domain/errors/DomainError';

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export function createAuthMiddleware(tokenService: ITokenService) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new UnauthorizedError('Token de autenticación requerido', 'TOKEN_REQUIRED'));
    }
    const token = authHeader.slice(7).trim();
    try {
      req.user = tokenService.verifyAccessToken(token);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function requireRoles(roles: RolNombre[], auditoriaRepo?: IAuditoriaRepository) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Sesión no autenticada'));
    }
    if (!roles.includes(req.user.rol)) {
      if (auditoriaRepo) {
        await auditoriaRepo.log({
          usuarioId: req.user.sub,
          tipoOperacion: 'ACCESO_DENEGADO_RBAC',
          recursoAfectado: req.path,
          resultado: 'DENEGADO',
          ipOrigen: req.ip ?? null,
          observaciones: `Rol ${req.user.rol} sin permiso (requerido: ${roles.join(', ')})`,
        });
      }
      return next(new ForbiddenError(`Acceso restringido. Roles permitidos: ${roles.join(', ')}`));
    }
    return next();
  };
}
