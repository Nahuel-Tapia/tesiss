export class DomainError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = 'DOMAIN_ERROR', details?: unknown) {
    super(message);
    this.name = 'DomainError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Usuario o contraseña incorrecta', code = 'UNAUTHORIZED') {
    super(message, 401, code);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'No posee permisos suficientes para esta operación') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Recurso no encontrado') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(message, 409, 'CONFLICT', details);
  }
}

export class LockedAccountError extends DomainError {
  constructor(message = 'Cuenta bloqueada temporalmente por exceso de intentos fallidos') {
    super(message, 423, 'ACCOUNT_LOCKED');
  }
}

export class UnprocessableError extends DomainError {
  constructor(message: string, code = 'UNPROCESSABLE', details?: unknown) {
    super(message, 422, code, details);
  }
}
