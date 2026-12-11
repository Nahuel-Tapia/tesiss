import { EstadoVehiculo } from '../../domain/entities';
import { ConflictError, NotFoundError } from '../../domain/errors/DomainError';
import {
  CreateVehiculoDTO,
  IAuditoriaRepository,
  IVehiculoRepository,
} from '../ports';

export class FlotaUseCases {
  constructor(
    private readonly vehiculoRepo: IVehiculoRepository,
    private readonly auditoriaRepo: IAuditoriaRepository
  ) {}

  async listar(estado?: EstadoVehiculo) {
    return this.vehiculoRepo.findAll(estado);
  }

  async crear(data: CreateVehiculoDTO, actorId: string, ipOrigen: string | null) {
    const patenteNorm = data.patente.trim().toUpperCase();
    const existente = await this.vehiculoRepo.findByPatente(patenteNorm);
    if (existente) {
      throw new ConflictError(`La patente ${patenteNorm} ya se encuentra registrada en la flota.`);
    }

    const creado = await this.vehiculoRepo.create({
      ...data,
      patente: patenteNorm,
      estado: data.estado ?? 'OPERATIVO',
    });

    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'ALTA_VEHICULO',
      recursoAfectado: 'vehiculos',
      recursoId: String(creado.id),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Alta vehículo ${creado.patente} (${creado.capacidadVolumetricaM3} m³)`,
    });

    return creado;
  }

  async actualizar(
    id: number,
    data: Partial<CreateVehiculoDTO>,
    actorId: string,
    ipOrigen: string | null
  ) {
    const actual = await this.vehiculoRepo.findById(id);
    if (!actual) {
      throw new NotFoundError('Vehículo no encontrado');
    }

    if (data.patente) {
      const patNorm = data.patente.trim().toUpperCase();
      if (patNorm !== actual.patente) {
        const dup = await this.vehiculoRepo.findByPatente(patNorm);
        if (dup) {
          throw new ConflictError(`La patente ${patNorm} ya está asignada a otro vehículo.`);
        }
      }
      data.patente = patNorm;
    }

    const cambiaDimensiones =
      (data.largoCajaCm !== undefined && data.largoCajaCm !== actual.largoCajaCm) ||
      (data.anchoCajaCm !== undefined && data.anchoCajaCm !== actual.anchoCajaCm) ||
      (data.altoCajaCm !== undefined && data.altoCajaCm !== actual.altoCajaCm);

    if (cambiaDimensiones) {
      const tieneRutas = await this.vehiculoRepo.hasActiveRoutes(id);
      if (tieneRutas) {
        throw new ConflictError(
          'No se puede alterar las dimensiones volumétricas de un vehículo con hojas de ruta activas sin concluir (HU-02).'
        );
      }
    }

    const actualizado = await this.vehiculoRepo.update(id, data);
    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'MODIFICACION_VEHICULO',
      recursoAfectado: 'vehiculos',
      recursoId: String(id),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Actualización vehículo ${actual.patente}`,
    });

    return actualizado;
  }

  async cambiarEstado(id: number, estado: EstadoVehiculo, actorId: string, ipOrigen: string | null) {
    const actual = await this.vehiculoRepo.findById(id);
    if (!actual) {
      throw new NotFoundError('Vehículo no encontrado');
    }
    const actualizado = await this.vehiculoRepo.update(id, { estado });
    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'CAMBIO_ESTADO_VEHICULO',
      recursoAfectado: 'vehiculos',
      recursoId: String(id),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Estado de ${actual.patente}: ${actual.estado} -> ${estado}`,
    });
    return actualizado;
  }

  async eliminar(id: number, actorId: string, ipOrigen: string | null) {
    const actual = await this.vehiculoRepo.findById(id);
    if (!actual) {
      throw new NotFoundError('Vehículo no encontrado');
    }
    const tieneRutas = await this.vehiculoRepo.hasActiveRoutes(id);
    if (tieneRutas) {
      throw new ConflictError(
        'El vehículo tiene rutas agendadas o en tránsito y no puede ser dado de baja (HU-02).'
      );
    }

    await this.vehiculoRepo.softDelete(id);
    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'BAJA_LOGICA_VEHICULO',
      recursoAfectado: 'vehiculos',
      recursoId: String(id),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Baja lógica de vehículo ${actual.patente}`,
    });
  }
}
