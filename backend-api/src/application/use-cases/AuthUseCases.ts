import {
  LockedAccountError,
  NotFoundError,
  UnauthorizedError,
} from '../../domain/errors/DomainError';
import {
  IAuditoriaRepository,
  IPasswordHasher,
  ITokenService,
  IUsuarioRepository,
} from '../ports';

export class AuthUseCases {
  constructor(
    private readonly usuarioRepo: IUsuarioRepository,
    private readonly auditoriaRepo: IAuditoriaRepository,
    private readonly hasher: IPasswordHasher,
    private readonly tokenService: ITokenService,
    private readonly inactivityMinutes: number,
    private readonly maxFailedAttempts: number
  ) {}

  async login(email: string, password: string, ipOrigen: string | null) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.usuarioRepo.findByEmail(normalizedEmail);

    if (!user || !user.activo) {
      await this.auditoriaRepo.log({
        usuarioId: user?.id ?? null,
        tipoOperacion: 'LOGIN_FALLIDO',
        recursoAfectado: 'usuarios',
        recursoId: normalizedEmail,
        resultado: 'DENEGADO',
        ipOrigen,
        observaciones: 'Credenciales inválidas o usuario inactivo.',
      });
      throw new UnauthorizedError('Usuario o contraseña incorrecta');
    }

    if (user.bloqueadoHasta && new Date(user.bloqueadoHasta).getTime() > Date.now()) {
      await this.auditoriaRepo.log({
        usuarioId: user.id,
        tipoOperacion: 'LOGIN_BLOQUEADO',
        recursoAfectado: 'usuarios',
        recursoId: user.id,
        resultado: 'DENEGADO',
        ipOrigen,
        observaciones: `Cuenta bloqueada hasta ${user.bloqueadoHasta}`,
      });
      throw new LockedAccountError(
        'Cuenta bloqueada temporalmente por exceso de intentos fallidos. Contacte a un Administrador.'
      );
    }

    const valid = await this.hasher.compare(password, user.passwordHash);
    if (!valid) {
      const { intentos, bloqueadoHasta } = await this.usuarioRepo.incrementFailedAttempts(
        user.id,
        this.maxFailedAttempts
      );
      await this.auditoriaRepo.log({
        usuarioId: user.id,
        tipoOperacion: bloqueadoHasta ? 'CUENTA_BLOQUEADA' : 'LOGIN_FALLIDO',
        recursoAfectado: 'usuarios',
        recursoId: user.id,
        resultado: 'DENEGADO',
        ipOrigen,
        observaciones: `Intento fallido #${intentos}`,
      });
      if (bloqueadoHasta) {
        throw new LockedAccountError(
          'Cuenta bloqueada por superar el umbral de intentos fallidos. Solicite desbloqueo a un Administrador.'
        );
      }
      throw new UnauthorizedError('Usuario o contraseña incorrecta');
    }

    await this.usuarioRepo.updateLoginSuccess(user.id);

    const payload = {
      sub: user.id,
      email: user.email,
      rol: user.rolNombre,
      nombreCompleto: user.nombreCompleto,
    };
    const accessToken = this.tokenService.signAccessToken(payload);
    const refresh = this.tokenService.generateOpaqueRefreshToken();
    const expiraEn = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    await this.usuarioRepo.saveRefreshToken({
      usuarioId: user.id,
      tokenHash: refresh.hash,
      ultimaActividad: new Date().toISOString(),
      expiraEn,
      revocado: false,
      ipOrigen,
    });

    await this.auditoriaRepo.log({
      usuarioId: user.id,
      tipoOperacion: 'LOGIN_EXITO',
      recursoAfectado: 'usuarios',
      recursoId: user.id,
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Inicio de sesión exitoso (${user.rolNombre})`,
    });

    return {
      accessToken,
      refreshToken: refresh.raw,
      usuario: {
        id: user.id,
        email: user.email,
        nombreCompleto: user.nombreCompleto,
        rol: user.rolNombre,
      },
    };
  }

  async refresh(rawRefreshToken: string, ipOrigen: string | null) {
    const hash = this.tokenService.hashToken(rawRefreshToken);
    const record = await this.usuarioRepo.findRefreshToken(hash);
    if (!record || record.revocado || new Date(record.expiraEn).getTime() <= Date.now()) {
      throw new UnauthorizedError('Sesión expirada o revocada', 'SESSION_EXPIRED');
    }

    const inactiveMs = Date.now() - new Date(record.ultimaActividad).getTime();
    if (inactiveMs > this.inactivityMinutes * 60 * 1000) {
      await this.usuarioRepo.revokeRefreshToken(hash);
      throw new UnauthorizedError(
        `Sesión expirada por inactividad superior a ${this.inactivityMinutes} minutos`,
        'INACTIVITY_EXPIRED'
      );
    }

    const user = await this.usuarioRepo.findById(record.usuarioId);
    if (!user || !user.activo) {
      throw new UnauthorizedError('Usuario inactivo', 'SESSION_EXPIRED');
    }

    await this.usuarioRepo.touchRefreshToken(record.id);

    const accessToken = this.tokenService.signAccessToken({
      sub: user.id,
      email: user.email,
      rol: user.rolNombre,
      nombreCompleto: user.nombreCompleto,
    });

    await this.auditoriaRepo.log({
      usuarioId: user.id,
      tipoOperacion: 'TOKEN_REFRESH',
      recursoAfectado: 'usuarios',
      recursoId: user.id,
      resultado: 'EXITO',
      ipOrigen,
    });

    return {
      accessToken,
      usuario: {
        id: user.id,
        email: user.email,
        nombreCompleto: user.nombreCompleto,
        rol: user.rolNombre,
      },
    };
  }

  async logout(rawRefreshToken: string | undefined, userId: string | null, ipOrigen: string | null) {
    if (rawRefreshToken) {
      await this.usuarioRepo.revokeRefreshToken(this.tokenService.hashToken(rawRefreshToken));
    }
    await this.auditoriaRepo.log({
      usuarioId: userId,
      tipoOperacion: 'LOGOUT',
      recursoAfectado: 'usuarios',
      recursoId: userId,
      resultado: 'EXITO',
      ipOrigen,
    });
  }

  async listarUsuarios() {
    const users = await this.usuarioRepo.findAll();
    return users.map(({ passwordHash: _ph, ...safe }) => safe);
  }

  async desbloquearUsuario(targetId: string, adminId: string, ipOrigen: string | null) {
    const unlocked = await this.usuarioRepo.unlockAccount(targetId);
    if (!unlocked) {
      throw new NotFoundError('Usuario no encontrado');
    }
    await this.auditoriaRepo.log({
      usuarioId: adminId,
      tipoOperacion: 'DESBLOQUEO_CUENTA',
      recursoAfectado: 'usuarios',
      recursoId: targetId,
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Desbloqueo administrativo de cuenta ${unlocked.email}`,
    });
    const { passwordHash: _ph, ...safe } = unlocked;
    return safe;
  }
}
