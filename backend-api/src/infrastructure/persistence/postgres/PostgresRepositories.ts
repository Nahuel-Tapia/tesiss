import { Pool } from 'pg';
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
  NivelUrgencia,
  Pedido,
  RefreshTokenRecord,
  ResultadoAuditoria,
  Usuario,
  Vehiculo,
} from '../../../domain/entities';

/**
 * Implementación concreta para PostgreSQL 16 + PostGIS (database/init.sql).
 * Todas las consultas utilizan parámetros posicionales ($1, $2...) previniendo SQL Injection (OWASP).
 */
export function createPostgresPool(connectionString: string) {
  return new Pool({ connectionString });
}

export class PostgresUsuarioRepository implements IUsuarioRepository {
  constructor(private readonly pool: Pool) {}

  private mapRow(r: Record<string, unknown>): Usuario {
    return {
      id: String(r.id),
      email: String(r.email),
      passwordHash: String(r.password_hash),
      nombreCompleto: String(r.nombre_completo),
      rolId: Number(r.rol_id),
      rolNombre: r.rol_nombre as Usuario['rolNombre'],
      activo: Boolean(r.activo),
      intentosFallidos: Number(r.intentos_fallidos),
      bloqueadoHasta: r.bloqueado_hasta ? new Date(String(r.bloqueado_hasta)).toISOString() : null,
      ultimoAccesoEn: r.ultimo_acceso_en ? new Date(String(r.ultimo_acceso_en)).toISOString() : null,
      creadoEn: new Date(String(r.creado_en)).toISOString(),
    };
  }

  async findByEmail(email: string): Promise<Usuario | null> {
    const res = await this.pool.query(
      `SELECT u.*, r.nombre AS rol_nombre
       FROM usuarios u JOIN roles r ON r.id = u.rol_id
       WHERE LOWER(u.email) = LOWER($1)`,
      [email]
    );
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }

  async findById(id: string): Promise<Usuario | null> {
    const res = await this.pool.query(
      `SELECT u.*, r.nombre AS rol_nombre
       FROM usuarios u JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1`,
      [id]
    );
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }

  async findAll(): Promise<Usuario[]> {
    const res = await this.pool.query(
      `SELECT u.*, r.nombre AS rol_nombre FROM usuarios u JOIN roles r ON r.id = u.rol_id ORDER BY u.creado_en ASC`
    );
    return res.rows.map((r) => this.mapRow(r));
  }

  async updateLoginSuccess(id: string): Promise<void> {
    await this.pool.query(
      `UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso_en = NOW() WHERE id = $1`,
      [id]
    );
  }

  async incrementFailedAttempts(id: string, maxAttempts: number) {
    const res = await this.pool.query(
      `UPDATE usuarios
       SET intentos_fallidos = intentos_fallidos + 1,
           bloqueado_hasta = CASE WHEN intentos_fallidos + 1 >= $2 THEN NOW() + INTERVAL '30 minutes' ELSE bloqueado_hasta END
       WHERE id = $1
       RETURNING intentos_fallidos, bloqueado_hasta`,
      [id, maxAttempts]
    );
    const row = res.rows[0];
    return {
      intentos: Number(row?.intentos_fallidos ?? 0),
      bloqueadoHasta: row?.bloqueado_hasta ? new Date(row.bloqueado_hasta).toISOString() : null,
    };
  }

  async unlockAccount(id: string): Promise<Usuario | null> {
    await this.pool.query(
      `UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = $1`,
      [id]
    );
    return this.findById(id);
  }

  async saveRefreshToken(rec: Omit<RefreshTokenRecord, 'id'>): Promise<RefreshTokenRecord> {
    const res = await this.pool.query(
      `INSERT INTO refresh_tokens (usuario_id, token_hash, ultima_actividad, expira_en, revocado, ip_origen)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [rec.usuarioId, rec.tokenHash, rec.ultimaActividad, rec.expiraEn, rec.revocado, rec.ipOrigen]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      usuarioId: r.usuario_id,
      tokenHash: r.token_hash,
      ultimaActividad: new Date(r.ultima_actividad).toISOString(),
      expiraEn: new Date(r.expira_en).toISOString(),
      revocado: r.revocado,
      ipOrigen: r.ip_origen,
    };
  }

  async findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const res = await this.pool.query(`SELECT * FROM refresh_tokens WHERE token_hash = $1`, [tokenHash]);
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      usuarioId: r.usuario_id,
      tokenHash: r.token_hash,
      ultimaActividad: new Date(r.ultima_actividad).toISOString(),
      expiraEn: new Date(r.expira_en).toISOString(),
      revocado: r.revocado,
      ipOrigen: r.ip_origen,
    };
  }

  async touchRefreshToken(id: string): Promise<void> {
    await this.pool.query(`UPDATE refresh_tokens SET ultima_actividad = NOW() WHERE id = $1`, [id]);
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await this.pool.query(`UPDATE refresh_tokens SET revocado = TRUE WHERE token_hash = $1`, [tokenHash]);
  }
}

export class PostgresVehiculoRepository implements IVehiculoRepository {
  constructor(private readonly pool: Pool) {}

  private mapRow(r: Record<string, unknown>): Vehiculo {
    return {
      id: Number(r.id),
      patente: String(r.patente),
      marcaModelo: String(r.marca_modelo),
      taraKg: Number(r.tara_kg),
      cargaUtilMaximaKg: Number(r.carga_util_maxima_kg),
      pesoMaximoEjeKg: Number(r.peso_maximo_eje_kg),
      cantidadEjes: Number(r.cantidad_ejes),
      largoCajaCm: Number(r.largo_caja_cm),
      anchoCajaCm: Number(r.ancho_caja_cm),
      altoCajaCm: Number(r.alto_caja_cm),
      capacidadVolumetricaM3: Number(r.capacidad_volumetrica_m3),
      estado: r.estado as EstadoVehiculo,
      creadoEn: new Date(String(r.creado_en)).toISOString(),
      eliminadoEn: r.eliminado_en ? new Date(String(r.eliminado_en)).toISOString() : null,
    };
  }

  async findAll(estado?: EstadoVehiculo): Promise<Vehiculo[]> {
    const res = estado
      ? await this.pool.query(`SELECT * FROM vehiculos WHERE eliminado_en IS NULL AND estado = $1 ORDER BY id`, [estado])
      : await this.pool.query(`SELECT * FROM vehiculos WHERE eliminado_en IS NULL ORDER BY id`);
    return res.rows.map((r) => this.mapRow(r));
  }

  async findById(id: number): Promise<Vehiculo | null> {
    const res = await this.pool.query(`SELECT * FROM vehiculos WHERE id = $1 AND eliminado_en IS NULL`, [id]);
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }

  async findByPatente(patente: string): Promise<Vehiculo | null> {
    const res = await this.pool.query(
      `SELECT * FROM vehiculos WHERE UPPER(patente) = UPPER($1) AND eliminado_en IS NULL`,
      [patente]
    );
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }

  async create(d: CreateVehiculoDTO): Promise<Vehiculo> {
    const res = await this.pool.query(
      `INSERT INTO vehiculos (
         patente, marca_modelo, tara_kg, carga_util_maxima_kg, peso_maximo_eje_kg,
         cantidad_ejes, largo_caja_cm, ancho_caja_cm, alto_caja_cm, estado
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        d.patente.toUpperCase(),
        d.marcaModelo,
        d.taraKg,
        d.cargaUtilMaximaKg,
        d.pesoMaximoEjeKg,
        d.cantidadEjes,
        d.largoCajaCm,
        d.anchoCajaCm,
        d.altoCajaCm,
        d.estado ?? 'OPERATIVO',
      ]
    );
    return this.mapRow(res.rows[0]);
  }

  async update(id: number, d: Partial<CreateVehiculoDTO>): Promise<Vehiculo | null> {
    const current = await this.findById(id);
    if (!current) return null;
    const res = await this.pool.query(
      `UPDATE vehiculos SET
         patente = $1, marca_modelo = $2, tara_kg = $3, carga_util_maxima_kg = $4,
         peso_maximo_eje_kg = $5, cantidad_ejes = $6, largo_caja_cm = $7,
         ancho_caja_cm = $8, alto_caja_cm = $9, estado = $10
       WHERE id = $11 RETURNING *`,
      [
        d.patente ?? current.patente,
        d.marcaModelo ?? current.marcaModelo,
        d.taraKg ?? current.taraKg,
        d.cargaUtilMaximaKg ?? current.cargaUtilMaximaKg,
        d.pesoMaximoEjeKg ?? current.pesoMaximoEjeKg,
        d.cantidadEjes ?? current.cantidadEjes,
        d.largoCajaCm ?? current.largoCajaCm,
        d.anchoCajaCm ?? current.anchoCajaCm,
        d.altoCajaCm ?? current.altoCajaCm,
        d.estado ?? current.estado,
        id,
      ]
    );
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }

  async softDelete(id: number): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE vehiculos SET eliminado_en = NOW(), estado = 'BAJA' WHERE id = $1 AND eliminado_en IS NULL`,
      [id]
    );
    return (res.rowCount ?? 0) > 0;
  }

  async hasActiveRoutes(vehiculoId: number): Promise<boolean> {
    const res = await this.pool.query(
      `SELECT 1 FROM hojas_ruta WHERE vehiculo_id = $1 AND estado IN ('SIMULACION_APROBADA', 'EN_TRANSITO') LIMIT 1`,
      [vehiculoId]
    );
    return (res.rowCount ?? 0) > 0;
  }
}

export class PostgresDepositoRepository implements IDepositoRepository {
  constructor(private readonly pool: Pool) {}

  async findAll(): Promise<Deposito[]> {
    const res = await this.pool.query(
      `SELECT id, nombre, domicilio, departamento, activo,
              ST_Y(ubicacion::geometry) AS lat, ST_X(ubicacion::geometry) AS lng
       FROM depositos WHERE activo = TRUE ORDER BY id`
    );
    return res.rows.map((r) => ({
      id: Number(r.id),
      nombre: r.nombre,
      domicilio: r.domicilio,
      departamento: r.departamento,
      lat: Number(r.lat),
      lng: Number(r.lng),
      activo: Boolean(r.activo),
    }));
  }

  async findDefault(): Promise<Deposito> {
    const all = await this.findAll();
    return all[0];
  }
}

export class PostgresArticuloRepository implements IArticuloRepository {
  constructor(private readonly pool: Pool) {}

  private mapDim(r: Record<string, unknown>): DimensionBulto {
    return {
      id: Number(r.dim_id ?? r.id),
      articuloId: String(r.articulo_id),
      altoCm: Number(r.alto_cm),
      anchoCm: Number(r.ancho_cm),
      profundidadCm: Number(r.profundidad_cm),
      volumenCm3: Number(r.volumen_cm3),
      pesoUnitarioKg: Number(r.peso_unitario_kg),
      errorToleranciaPct: r.error_tolerancia_pct !== null ? Number(r.error_tolerancia_pct) : null,
      capturaManual: Boolean(r.captura_manual),
      esVigente: Boolean(r.es_vigente),
      imagenEvidenciaUrl: r.imagen_evidencia_url ? String(r.imagen_evidencia_url) : null,
      capturadoPor: String(r.capturado_por),
      creadoEn: new Date(String(r.dim_creado_en ?? r.creado_en)).toISOString(),
    };
  }

  async findAllWithDimensions(): Promise<Articulo[]> {
    const res = await this.pool.query(
      `SELECT a.id, a.nombre, a.descripcion, a.activo,
              b.id AS dim_id, b.articulo_id, b.alto_cm, b.ancho_cm, b.profundidad_cm,
              b.volumen_cm3, b.peso_unitario_kg, b.error_tolerancia_pct, b.captura_manual,
              b.es_vigente, b.imagen_evidencia_url, b.capturado_por, b.creado_en AS dim_creado_en
       FROM articulos a
       LEFT JOIN bultos_dimensiones b ON b.articulo_id = a.id AND b.es_vigente = TRUE
       ORDER BY a.id`
    );
    return res.rows.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      descripcion: r.descripcion,
      activo: r.activo,
      dimensionVigente: r.dim_id ? this.mapDim(r) : null,
    }));
  }

  async findById(id: string): Promise<Articulo | null> {
    const all = await this.findAllWithDimensions();
    return all.find((a) => a.id === id) ?? null;
  }

  async saveDimension(
    data: Omit<DimensionBulto, 'id' | 'volumenCm3' | 'creadoEn' | 'esVigente'>
  ): Promise<DimensionBulto> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE bultos_dimensiones SET es_vigente = FALSE WHERE articulo_id = $1 AND es_vigente = TRUE`,
        [data.articuloId]
      );
      const res = await client.query(
        `INSERT INTO bultos_dimensiones (
           articulo_id, alto_cm, ancho_cm, profundidad_cm, peso_unitario_kg,
           error_tolerancia_pct, captura_manual, es_vigente, imagen_evidencia_url, capturado_por
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8,$9) RETURNING *`,
        [
          data.articuloId,
          data.altoCm,
          data.anchoCm,
          data.profundidadCm,
          data.pesoUnitarioKg,
          data.errorToleranciaPct,
          data.capturaManual,
          data.imagenEvidenciaUrl,
          data.capturadoPor,
        ]
      );
      await client.query('COMMIT');
      return this.mapDim(res.rows[0]);
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async getHistory(articuloId: string): Promise<DimensionBulto[]> {
    const res = await this.pool.query(
      `SELECT * FROM bultos_dimensiones WHERE articulo_id = $1 ORDER BY id DESC`,
      [articuloId]
    );
    return res.rows.map((r) => this.mapDim(r));
  }
}

export class PostgresInstitucionRepository implements IInstitucionRepository {
  constructor(private readonly pool: Pool) {}

  private mapRow(r: Record<string, unknown>): Institucion {
    return {
      id: Number(r.id),
      cue: String(r.cue),
      nombre: String(r.nombre),
      domicilio: r.domicilio ? String(r.domicilio) : null,
      telefono: r.telefono ? String(r.telefono) : null,
      departamento: String(r.departamento),
      lat: r.lat !== null ? Number(r.lat) : null,
      lng: r.lng !== null ? Number(r.lng) : null,
      geolocalizacionVerificada: Boolean(r.geolocalizacion_verificada),
    };
  }

  async findAll(): Promise<Institucion[]> {
    const res = await this.pool.query(
      `SELECT id, cue, nombre, domicilio, telefono, departamento, geolocalizacion_verificada,
              ST_Y(ubicacion::geometry) AS lat, ST_X(ubicacion::geometry) AS lng
       FROM instituciones ORDER BY id`
    );
    return res.rows.map((r) => this.mapRow(r));
  }

  async findById(id: number): Promise<Institucion | null> {
    const res = await this.pool.query(
      `SELECT id, cue, nombre, domicilio, telefono, departamento, geolocalizacion_verificada,
              ST_Y(ubicacion::geometry) AS lat, ST_X(ubicacion::geometry) AS lng
       FROM instituciones WHERE id = $1`,
      [id]
    );
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }

  async findByCue(cue: string): Promise<Institucion | null> {
    const res = await this.pool.query(
      `SELECT id, cue, nombre, domicilio, telefono, departamento, geolocalizacion_verificada,
              ST_Y(ubicacion::geometry) AS lat, ST_X(ubicacion::geometry) AS lng
       FROM instituciones WHERE cue = $1`,
      [cue]
    );
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }

  async updateUbicacion(id: number, lat: number, lng: number): Promise<Institucion | null> {
    const res = await this.pool.query(
      `UPDATE instituciones
       SET ubicacion = ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
           geolocalizacion_verificada = TRUE
       WHERE id = $3
       RETURNING id, cue, nombre, domicilio, telefono, departamento, geolocalizacion_verificada,
                 ST_Y(ubicacion::geometry) AS lat, ST_X(ubicacion::geometry) AS lng`,
      [lat, lng, id]
    );
    return res.rows[0] ? this.mapRow(res.rows[0]) : null;
  }
}

export class PostgresPedidoRepository implements IPedidoRepository {
  constructor(
    private readonly pool: Pool,
    private readonly instRepo: PostgresInstitucionRepository,
    private readonly artRepo: PostgresArticuloRepository
  ) {}

  private async hydrateMany(rows: Array<Record<string, unknown>>): Promise<Pedido[]> {
    if (rows.length === 0) return [];
    const [insts, arts] = await Promise.all([
      this.instRepo.findAll(),
      this.artRepo.findAllWithDimensions(),
    ]);
    const instMap = new Map(insts.map((i) => [i.id, i]));
    const artMap = new Map(arts.map((a) => [a.id, a]));
    const pedidoIds = rows.map((r) => Number(r.id));
    const detRes = await this.pool.query(
      `SELECT * FROM detalle_pedidos WHERE pedido_id = ANY($1::int[]) ORDER BY id`,
      [pedidoIds]
    );
    return rows.map((r) => {
      const id = Number(r.id);
      return {
        id,
        idMinisterioExterno: String(r.id_ministerio_externo),
        institucionId: Number(r.institucion_id),
        institucion: instMap.get(Number(r.institucion_id)),
        estado: r.estado as EstadoPedido,
        nivelUrgencia: r.nivel_urgencia as NivelUrgencia,
        fechaPrioritaria: r.fecha_prioritaria ? String(r.fecha_prioritaria).slice(0, 10) : null,
        sincronizadoEn: new Date(String(r.sincronizado_en)).toISOString(),
        detalles: detRes.rows
          .filter((d) => Number(d.pedido_id) === id)
          .map((d) => {
            const art = artMap.get(String(d.articulo_id));
            return {
              id: Number(d.id),
              pedidoId: id,
              articuloId: String(d.articulo_id),
              articuloNombre: art?.nombre ?? String(d.articulo_id),
              cantidad: Number(d.cantidad),
              dimensionVigente: art?.dimensionVigente ?? null,
            };
          }),
      };
    });
  }

  async findAll(filters?: { estado?: EstadoPedido; urgencia?: NivelUrgencia }): Promise<Pedido[]> {
    const conds: string[] = [];
    const vals: unknown[] = [];
    if (filters?.estado) {
      vals.push(filters.estado);
      conds.push(`estado = $${vals.length}`);
    }
    if (filters?.urgencia) {
      vals.push(filters.urgencia);
      conds.push(`nivel_urgencia = $${vals.length}`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await this.pool.query(`SELECT * FROM pedidos ${where} ORDER BY id DESC`, vals);
    return this.hydrateMany(res.rows);
  }

  async findByIds(ids: number[]): Promise<Pedido[]> {
    if (ids.length === 0) return [];
    const res = await this.pool.query(`SELECT * FROM pedidos WHERE id = ANY($1::int[])`, [ids]);
    return this.hydrateMany(res.rows);
  }

  async findById(id: number): Promise<Pedido | null> {
    const list = await this.findByIds([id]);
    return list[0] ?? null;
  }

  async upsertFromMinisterio(items: UpsertPedidoB2GDTO[]) {
    let insertados = 0;
    let actualizados = 0;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const item of items) {
        const instRes = await client.query(`SELECT id FROM instituciones WHERE cue = $1`, [item.institucionCue]);
        if (!instRes.rows[0]) continue;
        const instId = Number(instRes.rows[0].id);

        const upsertRes = await client.query(
          `INSERT INTO pedidos (id_ministerio_externo, institucion_id, estado, nivel_urgencia, fecha_prioritaria, sincronizado_en)
           VALUES ($1, $2, 'PENDIENTE', $3, $4, NOW())
           ON CONFLICT (id_ministerio_externo) DO UPDATE
             SET nivel_urgencia = EXCLUDED.nivel_urgencia,
                 fecha_prioritaria = EXCLUDED.fecha_prioritaria,
                 sincronizado_en = NOW()
           WHERE pedidos.estado = 'PENDIENTE'
           RETURNING id, (xmax = 0) AS inserted`,
          [item.idMinisterioExterno, instId, item.nivelUrgencia, item.fechaPrioritaria]
        );
        if (!upsertRes.rows[0]) continue;
        const pedidoId = Number(upsertRes.rows[0].id);
        if (upsertRes.rows[0].inserted) {
          insertados += 1;
          for (const det of item.detalles) {
            await client.query(
              `INSERT INTO detalle_pedidos (pedido_id, articulo_id, cantidad)
               VALUES ($1, $2, $3)
               ON CONFLICT (pedido_id, articulo_id) DO UPDATE SET cantidad = EXCLUDED.cantidad`,
              [pedidoId, det.articuloId, det.cantidad]
            );
          }
        } else {
          actualizados += 1;
        }
      }
      await client.query('COMMIT');
      return { insertados, actualizados };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async updateEstadoMany(ids: number[], estado: EstadoPedido): Promise<void> {
    if (ids.length === 0) return;
    await this.pool.query(`UPDATE pedidos SET estado = $1 WHERE id = ANY($2::int[])`, [estado, ids]);
  }

  async getLastSyncTimestamp(): Promise<string | null> {
    const res = await this.pool.query(`SELECT MAX(sincronizado_en) AS last_sync FROM pedidos`);
    return res.rows[0]?.last_sync ? new Date(res.rows[0].last_sync).toISOString() : null;
  }
}

export class PostgresHojaRutaRepository implements IHojaRutaRepository {
  constructor(
    private readonly pool: Pool,
    private readonly vehRepo: PostgresVehiculoRepository,
    private readonly depRepo: PostgresDepositoRepository,
    private readonly pedRepo: PostgresPedidoRepository
  ) {}

  private async hydrateOne(r: Record<string, unknown>): Promise<HojaRuta> {
    const id = Number(r.id);
    const [vehiculo, depositos, parRes] = await Promise.all([
      this.vehRepo.findById(Number(r.vehiculo_id)),
      this.depRepo.findAll(),
      this.pool.query(`SELECT * FROM itinerario_paradas WHERE hoja_ruta_id = $1 ORDER BY orden_visita`, [id]),
    ]);
    const pedidoIds = parRes.rows.map((p) => Number(p.pedido_id));
    const pedidos = await this.pedRepo.findByIds(pedidoIds);
    const pedMap = new Map(pedidos.map((p) => [p.id, p]));

    return {
      id,
      depositoOrigenId: Number(r.deposito_origen_id),
      deposito: depositos.find((d) => d.id === Number(r.deposito_origen_id)),
      vehiculoId: Number(r.vehiculo_id),
      vehiculo: vehiculo ?? undefined,
      coordinadorId: String(r.coordinador_id),
      choferId: r.chofer_id ? String(r.chofer_id) : null,
      choferNombre: r.chofer_nombre ? String(r.chofer_nombre) : null,
      estado: r.estado as HojaRuta['estado'],
      fechaProgramada: String(r.fecha_programada).slice(0, 10),
      distanciaTotalKm: Number(r.distancia_total_km),
      tiempoEstimadoMins: Number(r.tiempo_estimado_mins),
      pesoTotalKg: Number(r.peso_total_kg),
      volumenOcupadoM3: Number(r.volumen_ocupado_m3),
      porcentajeOcupacion: Number(r.porcentaje_ocupacion),
      planEstibaJson: (r.plan_estiba_json as HojaRuta['planEstibaJson']) ?? null,
      codigoQrSerial: String(r.codigo_qr_serial),
      creadoEn: new Date(String(r.creado_en)).toISOString(),
      paradas: parRes.rows.map((p) => ({
        id: Number(p.id),
        hojaRutaId: id,
        pedidoId: Number(p.pedido_id),
        pedido: pedMap.get(Number(p.pedido_id)),
        ordenVisita: Number(p.orden_visita),
        kmParcial: Number(p.km_parcial),
        tiempoParcialMin: Number(p.tiempo_parcial_min),
        codigoQrParada: String(p.codigo_qr_parada),
        fechaHoraEntrega: p.fecha_hora_entrega ? new Date(String(p.fecha_hora_entrega)).toISOString() : null,
        nombreReceptor: p.nombre_receptor ? String(p.nombre_receptor) : null,
        dniReceptor: p.dni_receptor ? String(p.dni_receptor) : null,
        firmaRecibo: Boolean(p.firma_recibo),
        observaciones: p.observaciones ? String(p.observaciones) : null,
      })),
    };
  }

  async findAll(choferId?: string): Promise<HojaRuta[]> {
    const res = choferId
      ? await this.pool.query(
          `SELECT * FROM hojas_ruta WHERE chofer_id = $1 OR chofer_id IS NULL ORDER BY id DESC`,
          [choferId]
        )
      : await this.pool.query(`SELECT * FROM hojas_ruta ORDER BY id DESC`);
    return Promise.all(res.rows.map((r) => this.hydrateOne(r)));
  }

  async findById(id: number): Promise<HojaRuta | null> {
    const res = await this.pool.query(`SELECT * FROM hojas_ruta WHERE id = $1`, [id]);
    return res.rows[0] ? this.hydrateOne(res.rows[0]) : null;
  }

  async createWithParadas(data: CreateHojaRutaDTO): Promise<HojaRuta> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const hrRes = await client.query(
        `INSERT INTO hojas_ruta (
           deposito_origen_id, vehiculo_id, coordinador_id, chofer_id, chofer_nombre,
           estado, fecha_programada, distancia_total_km, tiempo_estimado_mins,
           peso_total_kg, volumen_ocupado_m3, porcentaje_ocupacion, plan_estiba_json, codigo_qr_serial
         ) VALUES ($1,$2,$3,$4,$5,'SIMULACION_APROBADA',$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [
          data.depositoOrigenId,
          data.vehiculoId,
          data.coordinadorId,
          data.choferId,
          data.choferNombre,
          data.fechaProgramada,
          data.distanciaTotalKm,
          data.tiempoEstimadoMins,
          data.pesoTotalKg,
          data.volumenOcupadoM3,
          data.porcentajeOcupacion,
          JSON.stringify(data.planEstibaJson ?? []),
          data.codigoQrSerial,
        ]
      );
      const hojaId = Number(hrRes.rows[0].id);
      for (const p of data.paradas) {
        await client.query(
          `INSERT INTO itinerario_paradas (hoja_ruta_id, pedido_id, orden_visita, km_parcial, tiempo_parcial_min, codigo_qr_parada)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [hojaId, p.pedidoId, p.ordenVisita, p.kmParcial, p.tiempoParcialMin, p.codigoQrParada]
        );
      }
      await client.query(`UPDATE pedidos SET estado = 'CUBICAJE_APROBADO' WHERE id = ANY($1::int[])`, [
        data.paradas.map((p) => p.pedidoId),
      ]);
      await client.query('COMMIT');
      const hydrated = await this.hydrateOne(hrRes.rows[0]);
      hydrated.geometriaGeoJson = data.geometriaGeoJson;
      hydrated.fuenteMatriz = data.fuenteMatriz;
      return hydrated;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async markDispatchedAtomic(hojaRutaId: number): Promise<HojaRuta> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`UPDATE hojas_ruta SET estado = 'EN_TRANSITO' WHERE id = $1`, [hojaRutaId]);
      await client.query(
        `UPDATE pedidos SET estado = 'EN_TRANSITO'
         WHERE id IN (SELECT pedido_id FROM itinerario_paradas WHERE hoja_ruta_id = $1)`,
        [hojaRutaId]
      );
      await client.query('COMMIT');
      return (await this.findById(hojaRutaId))!;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async findParadaByQr(codigoQrParada: string) {
    const res = await this.pool.query(
      `SELECT id, hoja_ruta_id FROM itinerario_paradas WHERE UPPER(codigo_qr_parada) = UPPER($1)`,
      [codigoQrParada]
    );
    if (!res.rows[0]) return null;
    const hojaRuta = await this.findById(Number(res.rows[0].hoja_ruta_id));
    if (!hojaRuta) return null;
    const parada = hojaRuta.paradas.find((p) => p.id === Number(res.rows[0].id))!;
    return { hojaRuta, parada };
  }

  async confirmParadaDelivery(
    codigoQrParada: string,
    receptor: { nombreReceptor: string; dniReceptor: string; observaciones?: string }
  ) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const pRes = await client.query(
        `UPDATE itinerario_paradas
         SET fecha_hora_entrega = NOW(), nombre_receptor = $1, dni_receptor = $2, firma_recibo = TRUE, observaciones = $3
         WHERE UPPER(codigo_qr_parada) = UPPER($4)
         RETURNING id, hoja_ruta_id, pedido_id`,
        [receptor.nombreReceptor, receptor.dniReceptor, receptor.observaciones ?? null, codigoQrParada]
      );
      const row = pRes.rows[0];
      await client.query(`UPDATE pedidos SET estado = 'ENTREGADO' WHERE id = $1`, [row.pedido_id]);
      const pending = await client.query(
        `SELECT COUNT(*) AS cnt FROM itinerario_paradas WHERE hoja_ruta_id = $1 AND firma_recibo = FALSE`,
        [row.hoja_ruta_id]
      );
      if (Number(pending.rows[0].cnt) === 0) {
        await client.query(`UPDATE hojas_ruta SET estado = 'FINALIZADA' WHERE id = $1`, [row.hoja_ruta_id]);
      }
      await client.query('COMMIT');
      const hojaRuta = (await this.findById(Number(row.hoja_ruta_id)))!;
      const parada = hojaRuta.paradas.find((p) => p.id === Number(row.id))!;
      return { hojaRuta, parada };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
}

export class PostgresAuditoriaRepository implements IAuditoriaRepository {
  constructor(private readonly pool: Pool) {}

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
    await this.pool.query(
      `INSERT INTO auditoria_eventos (
         usuario_id, tipo_operacion, recurso_afectado, recurso_id, resultado, ip_origen, observaciones, metadata
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        entry.usuarioId,
        entry.tipoOperacion,
        entry.recursoAfectado,
        entry.recursoId ?? null,
        entry.resultado,
        entry.ipOrigen ?? null,
        entry.observaciones ?? null,
        entry.metadata ? JSON.stringify(entry.metadata) : null,
      ]
    );
  }

  async findRecent(limit = 100): Promise<EventoAuditoria[]> {
    const res = await this.pool.query(
      `SELECT a.*, u.email AS usuario_email
       FROM auditoria_eventos a LEFT JOIN usuarios u ON u.id = a.usuario_id
       ORDER BY a.ejecutado_en DESC LIMIT $1`,
      [limit]
    );
    return res.rows.map((r) => ({
      id: Number(r.id),
      usuarioId: r.usuario_id ? String(r.usuario_id) : null,
      usuarioEmail: r.usuario_email ? String(r.usuario_email) : null,
      ejecutadoEn: new Date(String(r.ejecutado_en)).toISOString(),
      tipoOperacion: String(r.tipo_operacion),
      recursoAfectado: String(r.recurso_afectado),
      recursoId: r.recurso_id ? String(r.recurso_id) : null,
      resultado: r.resultado as ResultadoAuditoria,
      ipOrigen: r.ip_origen ? String(r.ip_origen) : null,
      observaciones: r.observaciones ? String(r.observaciones) : null,
      metadata: (r.metadata as Record<string, unknown>) ?? null,
    }));
  }
}
