import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { IPasswordHasher, ITokenService, JwtPayload } from '../../application/ports';
import { UnauthorizedError } from '../../domain/errors/DomainError';

export class BcryptPasswordHasher implements IPasswordHasher {
  async hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, 12);
  }

  async compare(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}

export class JwtTokenService implements ITokenService {
  constructor(private readonly secret: string) {}

  signAccessToken(payload: JwtPayload): string {
    return jwt.sign(payload, this.secret, { expiresIn: '15m' });
  }

  verifyAccessToken(token: string): JwtPayload {
    try {
      return jwt.verify(token, this.secret) as JwtPayload;
    } catch {
      throw new UnauthorizedError('Token de acceso inválido o expirado', 'TOKEN_EXPIRED');
    }
  }

  generateOpaqueRefreshToken(): { raw: string; hash: string } {
    const raw = crypto.randomBytes(40).toString('hex');
    return { raw, hash: this.hashToken(raw) };
  }

  hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }
}
