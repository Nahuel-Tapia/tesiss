import crypto from 'crypto';
import {
  CreateHojaRutaDTO,
  CreateVehiculoDTO,
  IArticuloRepository,
  IAuditoriaRepository,
  IDepositoRepository,
  IHojaRutaRepository,
  IInstitucionRepository,
  IPedidoRepository,
  IUsuarioRepository,
  IVehiculoRepository,
  UpsertPedidoB2GDTO,
} from '../../../application/ports';
import {
  Articulo,
  Deposito,
  DimensionBulto,
  EstadoPedido,
  EstadoVehiculo,
  EventoAuditoria,
  HojaRuta,
  Institucion,
  ItinerarioParada,
  NivelUrgencia,
  Pedido,
  RefreshTokenRecord,
  ResultadoAuditoria,
  Usuario,
  Vehiculo,
  calcularVolumenM3,
} from '../../../domain/entities';
import { LocalDatabase } from './LocalDatabase';

export class LocalUsuarioRepository implements IUsuarioRepository {
  constructor(private readonly db: LocalDatabase) {}

  async findByEmail(email: string): Promise<Usuario | null> {
    return this.db.state.usuarios.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  async findById(id: string): Promise<Usuario | null> {
    return this.db.state.usuarios.find((u) => u.id === id) ?? null;
  }

  async findAll(): Promise<Usuario[]> {
    return [...this.db.state.usuarios];
  }

  async updateLoginSuccess(id: string): Promise<void> {
    const user = this.db.state.usuarios.find((u) => u.id === id);
    if (user) {
      user.intentosFallidos = 0;
      user.bloqueadoHasta = null;
      user.ultimoAccesoEn = new Date().toISOString();
      this.db.save();
    }
  }

  async incrementFailedAttempts(id: string, maxAttempts: number) {
    const user = this.db.state.usuarios.find((u) => u.id === id);
    if (!user) return { intentos: 0, bloqueadoHasta: null };
    user.intentosFallidos += 1;
    if (user.intentosFallidos >= maxAttempts) {
      user.bloqueadoHasta = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    }
    this.db.save();
    return { intentos: user.intentosFallidos, bloqueadoHasta: user.bloqueadoHasta };
  }

  async unlockAccount(id: string): Promise<Usuario | null> {
    const user = this.db.state.usuarios.find((u) => u.id === id);
    if (!user) return null;
    user.intentosFallidos = 0;
    user.bloqueadoHasta = null;
    this.db.save();
    return user;
  }

  async saveRefreshToken(rec: Omit<RefreshTokenRecord, 'id'>): Promise<RefreshTokenRecord> {
    const full: RefreshTokenRecord = { id: crypto.randomUUID(), ...rec };
    this.db.state.refreshTokens.push(full);
    this.db.save();
    return full;
  }

  async findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.db.state.refreshTokens.find((t) => t.tokenHash === tokenHash) ?? null;
  }

  async touchRefreshToken(id: string): Promise<void> {
    const rec = this.db.state.refreshTokens.find((t) => t.id === id);
    if (rec) {
      rec.ultimaActividad = new Date().toISOString();
      this.db.save();
    }
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    const rec = this.db.state.refreshTokens.find((t) => t.tokenHash === tokenHash);
    if (rec) {
      rec.revocado = true;
      this.db.save();
    }
  }
}

export class LocalVehiculoRepository implements IVehiculoRepository {
  constructor(private readonly db: LocalDatabase) {}

  async findAll(estado?: EstadoVehiculo): Promise<Vehiculo[]> {
    return this.db.state.vehiculos.filter(
      (v) => v.eliminadoEn === null && (!estado || v.estado === estado)
    );
  }

  async findById(id: number): Promise<Vehiculo | null> {
    return this.db.state.vehiculos.find((v) => v.id === id && v.eliminadoEn === null) ?? null;
  }

  async findByPatente(patente: string): Promise<Vehiculo | null> {
    return (
      this.db.state.vehiculos.find(
        (v) => v.patente.toUpperCase() === patente.toUpperCase() && v.eliminadoEn === null
      ) ?? null
    );
  }

  async create(data: CreateVehiculoDTO): Promise<Vehiculo> {
    this.db.state.seq.vehiculos += 1;
    const v: Vehiculo = {
      id: this.db.state.seq.vehiculos,
      patente: data.patente.toUpperCase(),
      marcaModelo: data.marcaModelo,
      taraKg: data.taraKg,
      cargaUtilMaximaKg: data.cargaUtilMaximaKg,
      pesoMaximoEjeKg: data.pesoMaximoEjeKg,
      cantidadEjes: data.cantidadEjes,
      largoCajaCm: data.largoCajaCm,
      anchoCajaCm: data.anchoCajaCm,
      altoCajaCm: data.altoCajaCm,
      capacidadVolumetricaM3: calcularVolumenM3(data.largoCajaCm, data.anchoCajaCm, data.altoCajaCm),
      estado: data.estado ?? 'OPERATIVO',
      creadoEn: new Date().toISOString(),
      eliminadoEn: null,
    };
    this.db.state.vehiculos.push(v);
    this.db.save();
    return v;
  }

  async update(id: number, data: Partial<CreateVehiculoDTO>): Promise<Vehiculo | null> {
    const v = this.db.state.vehiculos.find((item) => item.id === id && item.eliminadoEn === null);
    if (!v) return null;
    Object.assign(v, data);
    v.capacidadVolumetricaM3 = calcularVolumenM3(v.largoCajaCm, v.anchoCajaCm, v.altoCajaCm);
    this.db.save();
    return v;
  }

  async softDelete(id: number): Promise<boolean> {
    const v = this.db.state.vehiculos.find((item) => item.id === id && item.eliminadoEn === null);
    if (!v) return false;
    v.eliminadoEn = new Date().toISOString();
    v.estado = 'BAJA';
    this.db.save();
    return true;
  }

  async hasActiveRoutes(vehiculoId: number): Promise<boolean> {
    return this.db.state.hojasRuta.some(
      (hr) =>
        hr.vehiculoId === vehiculoId &&
        (hr.estado === 'SIMULACION_APROBADA' || hr.estado === 'EN_TRANSITO')
    );
  }
}

export class LocalDepositoRepository implements IDepositoRepository {
  constructor(private readonly db: LocalDatabase) {}

  async findDefault(): Promise<Deposito> {
    return this.db.state.depositos[0];
  }

  async findAll(): Promise<Deposito[]> {
    return [...this.db.state.depositos];
  }
}

export class LocalArticuloRepository implements IArticuloRepository {
  constructor(private readonly db: LocalDatabase) {}

  async findAllWithDimensions(): Promise<Articulo[]> {
    return this.db.state.articulos.map((art) => ({
      ...art,
      dimensionVigente:
        this.db.state.bultosDimensiones.find((b) => b.articuloId === art.id && b.esVigente) ?? null,
    }));
  }

  async findById(id: string): Promise<Articulo | null> {
    const art = this.db.state.articulos.find((a) => a.id === id);
    if (!art) return null;
    return {
      ...art,
      dimensionVigente:
        this.db.state.bultosDimensiones.find((b) => b.articuloId === art.id && b.esVigente) ?? null,
    };
  }

  async saveDimension(
    data: Omit<DimensionBulto, 'id' | 'volumenCm3' | 'creadoEn' | 'esVigente'>
  ): Promise<DimensionBulto> {
    for (const prev of this.db.state.bultosDimensiones) {
      if (prev.articuloId === data.articuloId && prev.esVigente) {
        prev.esVigente = false;
      }
    }
    this.db.state.seq.bultos += 1;
    const saved: DimensionBulto = {
      id: this.db.state.seq.bultos,
      ...data,
      volumenCm3: Number((data.altoCm * data.anchoCm * data.profundidadCm).toFixed(2)),
      esVigente: true,
      creadoEn: new Date().toISOString(),
    };
    this.db.state.bultosDimensiones.push(saved);
    this.db.save();
    return saved;
  }

  async getHistory(articuloId: string): Promise<DimensionBulto[]> {
    return this.db.state.bultosDimensiones
      .filter((b) => b.articuloId === articuloId)
      .sort((a, b) => b.id - a.id);
  }
}

export class LocalInstitucionRepository implements IInstitucionRepository {
  constructor(private readonly db: LocalDatabase) {}

  async findAll(): Promise<Institucion[]> {
    return [...this.db.state.instituciones];
  }

  async findById(id: number): Promise<Institucion | null> {
    return this.db.state.instituciones.find((i) => i.id === id) ?? null;
  }

  async findByCue(cue: string): Promise<Institucion | null> {
    return this.db.state.instituciones.find((i) => i.cue === cue) ?? null;
  }

  async updateUbicacion(id: number, lat: number, lng: number): Promise<Institucion | null> {
    const inst = this.db.state.instituciones.find((i) => i.id === id);
    if (!inst) return null;
    inst.lat = lat;
    inst.lng = lng;
    inst.geolocalizacionVerificada = true;
    this.db.save();
    return inst;
  }
}

export class LocalPedidoRepository implements IPedidoRepository {
  constructor(private readonly db: LocalDatabase) {}

  private hydrate(p: LocalDatabase['state']['pedidos'][number]): Pedido {
    const institucion = this.db.state.instituciones.find((i) => i.id === p.institucionId);
    const detalles = this.db.state.detallePedidos
      .filter((d) => d.pedidoId === p.id)
      .map((d) => {
        const art = this.db.state.articulos.find((a) => a.id === d.articuloId);
        const dim =
          this.db.state.bultosDimensiones.find((b) => b.articuloId === d.articuloId && b.esVigente) ??
          null;
        return {
          ...d,
          articuloNombre: art?.nombre ?? d.articuloId,
          dimensionVigente: dim,
        };
      });
    return { ...p, institucion, detalles };
  }

  async findAll(filters?: { estado?: EstadoPedido; urgencia?: NivelUrgencia }): Promise<Pedido[]> {
    return this.db.state.pedidos
      .filter(
        (p) =>
          (!filters?.estado || p.estado === filters.estado) &&
          (!filters?.urgencia || p.nivelUrgencia === filters.urgencia)
      )
      .map((p) => this.hydrate(p));
  }

  async findByIds(ids: number[]): Promise<Pedido[]> {
    const set = new Set(ids);
    return this.db.state.pedidos.filter((p) => set.has(p.id)).map((p) => this.hydrate(p));
  }

  async findById(id: number): Promise<Pedido | null> {
    const p = this.db.state.pedidos.find((item) => item.id === id);
    return p ? this.hydrate(p) : null;
  }

  async upsertFromMinisterio(items: UpsertPedidoB2GDTO[]) {
    let insertados = 0;
    let actualizados = 0;
    const now = new Date().toISOString();

    for (const item of items) {
      const inst = this.db.state.instituciones.find((i) => i.cue === item.institucionCue);
      if (!inst) continue;

      const existing = this.db.state.pedidos.find(
        (p) => p.idMinisterioExterno === item.idMinisterioExterno
      );
      if (existing) {
        if (existing.estado === 'PENDIENTE') {
          existing.nivelUrgencia = item.nivelUrgencia;
          existing.fechaPrioritaria = item.fechaPrioritaria;
          existing.sincronizadoEn = now;
          actualizados += 1;
        }
      } else {
        this.db.state.seq.pedidos += 1;
        const newId = this.db.state.seq.pedidos;
        this.db.state.pedidos.push({
          id: newId,
          idMinisterioExterno: item.idMinisterioExterno,
          institucionId: inst.id,
          estado: 'PENDIENTE',
          nivelUrgencia: item.nivelUrgencia,
          fechaPrioritaria: item.fechaPrioritaria,
          sincronizadoEn: now,
        });
        for (const det of item.detalles) {
          this.db.state.seq.detalles += 1;
          this.db.state.detallePedidos.push({
            id: this.db.state.seq.detalles,
            pedidoId: newId,
            articuloId: det.articuloId,
            cantidad: det.cantidad,
          });
        }
        insertados += 1;
      }
    }
    this.db.save();
    return { insertados, actualizados };
  }

  async updateEstadoMany(ids: number[], estado: EstadoPedido): Promise<void> {
    const set = new Set(ids);
    for (const p of this.db.state.pedidos) {
      if (set.has(p.id)) {
        p.estado = estado;
      }
    }
    this.db.save();
  }

  async getLastSyncTimestamp(): Promise<string | null> {
    if (this.db.state.pedidos.length === 0) return null;
    return this.db.state.pedidos.reduce(
      (max, p) => (p.sincronizadoEn > max ? p.sincronizadoEn : max),
      this.db.state.pedidos[0].sincronizadoEn
    );
  }
}

export class LocalHojaRutaRepository implements IHojaRutaRepository {
  constructor(
    private readonly db: LocalDatabase,
    private readonly pedidoRepo: LocalPedidoRepository
  ) {}

  private async hydrateHoja(raw: LocalDatabase['state']['hojasRuta'][number]): Promise<HojaRuta> {
    const vehiculo = this.db.state.vehiculos.find((v) => v.id === raw.vehiculoId);
    const deposito = this.db.state.depositos.find((d) => d.id === raw.depositoOrigenId);
    const paradasRaw = this.db.state.itinerarioParadas
      .filter((p) => p.hojaRutaId === raw.id)
      .sort((a, b) => a.ordenVisita - b.ordenVisita);

    const paradas: ItinerarioParada[] = await Promise.all(
      paradasRaw.map(async (p) => ({
        ...p,
        pedido: (await this.pedidoRepo.findById(p.pedidoId)) ?? undefined,
      }))
    );

    return { ...raw, vehiculo, deposito, paradas };
  }

  async findAll(choferId?: string): Promise<HojaRuta[]> {
    const list = this.db.state.hojasRuta
      .filter((h) => !choferId || h.choferId === choferId || h.choferId === null)
      .sort((a, b) => b.id - a.id);
    return Promise.all(list.map((h) => this.hydrateHoja(h)));
  }

  async findById(id: number): Promise<HojaRuta | null> {
    const h = this.db.state.hojasRuta.find((item) => item.id === id);
    return h ? this.hydrateHoja(h) : null;
  }

  async createWithParadas(data: CreateHojaRutaDTO): Promise<HojaRuta> {
    this.db.state.seq.hojasRuta += 1;
    const hojaId = this.db.state.seq.hojasRuta;
    const rawHoja = {
      id: hojaId,
      depositoOrigenId: data.depositoOrigenId,
      vehiculoId: data.vehiculoId,
      coordinadorId: data.coordinadorId,
      choferId: data.choferId,
      choferNombre: data.choferNombre,
      estado: 'SIMULACION_APROBADA' as const,
      fechaProgramada: data.fechaProgramada,
      distanciaTotalKm: data.distanciaTotalKm,
      tiempoEstimadoMins: data.tiempoEstimadoMins,
      pesoTotalKg: data.pesoTotalKg,
      volumenOcupadoM3: data.volumenOcupadoM3,
      porcentajeOcupacion: data.porcentajeOcupacion,
      planEstibaJson: data.planEstibaJson,
      geometriaGeoJson: data.geometriaGeoJson,
      fuenteMatriz: data.fuenteMatriz,
      codigoQrSerial: data.codigoQrSerial,
      creadoEn: new Date().toISOString(),
    };
    this.db.state.hojasRuta.push(rawHoja);

    for (const p of data.paradas) {
      this.db.state.seq.paradas += 1;
      this.db.state.itinerarioParadas.push({
        id: this.db.state.seq.paradas,
        hojaRutaId: hojaId,
        pedidoId: p.pedidoId,
        ordenVisita: p.ordenVisita,
        kmParcial: p.kmParcial,
        tiempoParcialMin: p.tiempoParcialMin,
        codigoQrParada: p.codigoQrParada,
        fechaHoraEntrega: null,
        nombreReceptor: null,
        dniReceptor: null,
        firmaRecibo: false,
        observaciones: null,
      });
    }

    await this.pedidoRepo.updateEstadoMany(
      data.paradas.map((p) => p.pedidoId),
      'CUBICAJE_APROBADO'
    );

    this.db.save();
    return this.hydrateHoja(rawHoja);
  }

  async markDispatchedAtomic(hojaRutaId: number): Promise<HojaRuta> {
    const hoja = this.db.state.hojasRuta.find((h) => h.id === hojaRutaId)!;
    hoja.estado = 'EN_TRANSITO';
    const pedidoIds = this.db.state.itinerarioParadas
      .filter((p) => p.hojaRutaId === hojaRutaId)
      .map((p) => p.pedidoId);
    await this.pedidoRepo.updateEstadoMany(pedidoIds, 'EN_TRANSITO');
    this.db.save();
    return this.hydrateHoja(hoja);
  }

  async findParadaByQr(codigoQrParada: string) {
    const paradaRaw = this.db.state.itinerarioParadas.find(
      (p) => p.codigoQrParada.toUpperCase() === codigoQrParada.toUpperCase()
    );
    if (!paradaRaw) return null;
    const hojaRuta = await this.findById(paradaRaw.hojaRutaId);
    if (!hojaRuta) return null;
    const parada = hojaRuta.paradas.find((p) => p.id === paradaRaw.id)!;
    return { hojaRuta, parada };
  }

  async confirmParadaDelivery(
    codigoQrParada: string,
    receptor: { nombreReceptor: string; dniReceptor: string; observaciones?: string }
  ) {
    const paradaRaw = this.db.state.itinerarioParadas.find(
      (p) => p.codigoQrParada.toUpperCase() === codigoQrParada.toUpperCase()
    )!;
    paradaRaw.fechaHoraEntrega = new Date().toISOString();
    paradaRaw.nombreReceptor = receptor.nombreReceptor;
    paradaRaw.dniReceptor = receptor.dniReceptor;
    paradaRaw.firmaRecibo = true;
    paradaRaw.observaciones = receptor.observaciones ?? null;

    await this.pedidoRepo.updateEstadoMany([paradaRaw.pedidoId], 'ENTREGADO');

    const todasEntregadas = this.db.state.itinerarioParadas
      .filter((p) => p.hojaRutaId === paradaRaw.hojaRutaId)
      .every((p) => p.firmaRecibo);

    if (todasEntregadas) {
      const hoja = this.db.state.hojasRuta.find((h) => h.id === paradaRaw.hojaRutaId);
      if (hoja) hoja.estado = 'FINALIZADA';
    }

    this.db.save();
    const hojaRuta = (await this.findById(paradaRaw.hojaRutaId))!;
    const parada = hojaRuta.paradas.find((p) => p.id === paradaRaw.id)!;
    return { hojaRuta, parada };
  }
}

export class LocalAuditoriaRepository implements IAuditoriaRepository {
  constructor(private readonly db: LocalDatabase) {}

  async log(entry: {
    usuarioId: string | null;
    tipoOperacion: string;
    recursoAfectado: string;
    recursoId?: string | null;
    resultado: ResultadoAuditoria;
    ipOrigen?: string | null;
    observaciones?: string | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<void> {
    this.db.state.seq.auditoria += 1;
    const u = entry.usuarioId
      ? this.db.state.usuarios.find((usr) => usr.id === entry.usuarioId)
      : null;
    this.db.state.auditoriaEventos.unshift({
      id: this.db.state.seq.auditoria,
      usuarioId: entry.usuarioId,
      usuarioEmail: u?.email ?? null,
      ejecutadoEn: new Date().toISOString(),
      tipoOperacion: entry.tipoOperacion,
      recursoAfectado: entry.recursoAfectado,
      recursoId: entry.recursoId ?? null,
      resultado: entry.resultado,
      ipOrigen: entry.ipOrigen ?? null,
      observaciones: entry.observaciones ?? null,
      metadata: entry.metadata ?? null,
    });
    if (this.db.state.auditoriaEventos.length > 500) {
      this.db.state.auditoriaEventos.length = 500;
    }
    this.db.save();
  }

  async findRecent(limit = 100): Promise<EventoAuditoria[]> {
    return this.db.state.auditoriaEventos.slice(0, limit);
  }
}
