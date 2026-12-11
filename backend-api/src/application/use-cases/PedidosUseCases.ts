import { EstadoPedido, NivelUrgencia } from '../../domain/entities';
import { NotFoundError } from '../../domain/errors/DomainError';
import {
  IAuditoriaRepository,
  IInstitucionRepository,
  IMinisterioB2GGateway,
  IPedidoRepository,
} from '../ports';

export class PedidosUseCases {
  constructor(
    private readonly pedidoRepo: IPedidoRepository,
    private readonly institucionRepo: IInstitucionRepository,
    private readonly b2gGateway: IMinisterioB2GGateway,
    private readonly auditoriaRepo: IAuditoriaRepository
  ) {}

  async listarPedidos(filters?: { estado?: EstadoPedido; urgencia?: NivelUrgencia }) {
    return this.pedidoRepo.findAll(filters);
  }

  async listarInstituciones() {
    return this.institucionRepo.findAll();
  }

  async sincronizarDesdeMinisterio(
    actorId: string,
    ipOrigen: string | null,
    simularCaida = false
  ) {
    try {
      // Timeout estricto de 5 segundos según HU-03 y Contingencia C-02
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('TIMEOUT_B2G_5S')), 5000)
      );
      const externos = await Promise.race([
        this.b2gGateway.fetchPendingApprovedOrders(simularCaida),
        timeoutPromise,
      ]);

      const { insertados, actualizados } = await this.pedidoRepo.upsertFromMinisterio(externos);
      const pedidos = await this.pedidoRepo.findAll({ estado: 'PENDIENTE' });
      const ultimaSincronizacion = await this.pedidoRepo.getLastSyncTimestamp();

      await this.auditoriaRepo.log({
        usuarioId: actorId,
        tipoOperacion: 'SINCRONIZACION_B2G',
        recursoAfectado: 'pedidos',
        resultado: 'EXITO',
        ipOrigen,
        observaciones: `Sincronización B2G exitosa: ${insertados} nuevos, ${actualizados} actualizados.`,
      });

      return {
        modoOffline: false,
        mensaje: `Sincronización exitosa: ${insertados} pedidos nuevos y ${actualizados} actualizados.`,
        insertados,
        actualizados,
        ultimaSincronizacion,
        pedidos,
      };
    } catch (err) {
      // Contingencia C-02: modo offline con caché local en PostgreSQL
      const ultimaSincronizacion = await this.pedidoRepo.getLastSyncTimestamp();
      const pedidos = await this.pedidoRepo.findAll({ estado: 'PENDIENTE' });

      await this.auditoriaRepo.log({
        usuarioId: actorId,
        tipoOperacion: 'SINCRONIZACION_B2G_OFFLINE',
        recursoAfectado: 'pedidos',
        resultado: 'ERROR',
        ipOrigen,
        observaciones: `Falla de conexión ministerial (${(err as Error).message}). Activado modo offline.`,
      });

      return {
        modoOffline: true,
        mensaje:
          'Error crítico de sincronización con Ministerio. Trabajando en modo offline con la última sincronización cacheada.',
        insertados: 0,
        actualizados: 0,
        ultimaSincronizacion,
        pedidos,
      };
    }
  }

  async crearPedidoManual(
    data: {
      institucionCue: string;
      nivelUrgencia: NivelUrgencia;
      fechaPrioritaria: string | null;
      detalles: Array<{ articuloId: string; cantidad: number }>;
    },
    actorId: string,
    ipOrigen: string | null
  ) {
    const inst = await this.institucionRepo.findByCue(data.institucionCue);
    if (!inst) {
      throw new NotFoundError(`No existe institución con CUE ${data.institucionCue}`);
    }
    const extId = `MED-SJ-MAN-${Date.now().toString(36).toUpperCase()}`;
    await this.pedidoRepo.upsertFromMinisterio([
      {
        idMinisterioExterno: extId,
        institucionCue: data.institucionCue,
        nivelUrgencia: data.nivelUrgencia,
        fechaPrioritaria: data.fechaPrioritaria,
        detalles: data.detalles,
      },
    ]);
    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'ALTA_PEDIDO_MANUAL',
      recursoAfectado: 'pedidos',
      recursoId: extId,
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Pedido ${extId} registrado para ${inst.nombre} (${data.detalles.length} renglones).`,
    });
    const all = await this.pedidoRepo.findAll();
    return all.find((p) => p.idMinisterioExterno === extId) ?? all[0];
  }

  async corregirUbicacionInstitucion(
    institucionId: number,
    lat: number,
    lng: number,
    actorId: string,
    ipOrigen: string | null
  ) {
    const updated = await this.institucionRepo.updateUbicacion(institucionId, lat, lng);
    if (!updated) {
      throw new NotFoundError('Institución educativa no encontrada');
    }

    await this.auditoriaRepo.log({
      usuarioId: actorId,
      tipoOperacion: 'CORRECCION_GEOLOCALIZACION',
      recursoAfectado: 'instituciones',
      recursoId: String(institucionId),
      resultado: 'EXITO',
      ipOrigen,
      observaciones: `Coordenadas verificadas manualmente para ${updated.nombre}: (${lat}, ${lng})`,
    });

    return updated;
  }
}
