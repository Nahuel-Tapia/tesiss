import {
  Articulo,
  BultoUbicado3D,
  Deposito,
  DimensionBulto,
  EstadoHojaRuta,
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
  RolNombre,
  Usuario,
  Vehiculo,
} from '../../domain/entities';

export interface IUsuarioRepository {
  findByEmail(email: string): Promise<Usuario | null>;
  findById(id: string): Promise<Usuario | null>;
  findAll(): Promise<Usuario[]>;
  updateLoginSuccess(id: string): Promise<void>;
  incrementFailedAttempts(id: string, maxAttempts: number): Promise<{ intentos: number; bloqueadoHasta: string | null }>;
  unlockAccount(id: string): Promise<Usuario | null>;
  saveRefreshToken(rec: Omit<RefreshTokenRecord, 'id'>): Promise<RefreshTokenRecord>;
  findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null>;
  touchRefreshToken(id: string): Promise<void>;
  revokeRefreshToken(tokenHash: string): Promise<void>;
}

export interface CreateVehiculoDTO {
  patente: string;
  marcaModelo: string;
  taraKg: number;
  cargaUtilMaximaKg: number;
  pesoMaximoEjeKg: number;
  cantidadEjes: number;
  largoCajaCm: number;
  anchoCajaCm: number;
  altoCajaCm: number;
  estado?: EstadoVehiculo;
}

export interface IVehiculoRepository {
  findAll(estado?: EstadoVehiculo): Promise<Vehiculo[]>;
  findById(id: number): Promise<Vehiculo | null>;
  findByPatente(patente: string): Promise<Vehiculo | null>;
  create(data: CreateVehiculoDTO): Promise<Vehiculo>;
  update(id: number, data: Partial<CreateVehiculoDTO>): Promise<Vehiculo | null>;
  softDelete(id: number): Promise<boolean>;
  hasActiveRoutes(vehiculoId: number): Promise<boolean>;
}

export interface IDepositoRepository {
  findDefault(): Promise<Deposito>;
  findAll(): Promise<Deposito[]>;
}

export interface IArticuloRepository {
  findAllWithDimensions(): Promise<Articulo[]>;
  findById(id: string): Promise<Articulo | null>;
  saveDimension(data: Omit<DimensionBulto, 'id' | 'volumenCm3' | 'creadoEn' | 'esVigente'>): Promise<DimensionBulto>;
  getHistory(articuloId: string): Promise<DimensionBulto[]>;
}

export interface IInstitucionRepository {
  findAll(): Promise<Institucion[]>;
  findById(id: number): Promise<Institucion | null>;
  findByCue(cue: string): Promise<Institucion | null>;
  updateUbicacion(id: number, lat: number, lng: number): Promise<Institucion | null>;
}

export interface UpsertPedidoB2GDTO {
  idMinisterioExterno: string;
  institucionCue: string;
  nivelUrgencia: NivelUrgencia;
  fechaPrioritaria: string | null;
  detalles: Array<{ articuloId: string; cantidad: number }>;
}

export interface IPedidoRepository {
  findAll(filters?: { estado?: EstadoPedido; urgencia?: NivelUrgencia }): Promise<Pedido[]>;
  findByIds(ids: number[]): Promise<Pedido[]>;
  findById(id: number): Promise<Pedido | null>;
  upsertFromMinisterio(items: UpsertPedidoB2GDTO[]): Promise<{ insertados: number; actualizados: number }>;
  updateEstadoMany(ids: number[], estado: EstadoPedido): Promise<void>;
  getLastSyncTimestamp(): Promise<string | null>;
}

export interface CreateHojaRutaDTO {
  depositoOrigenId: number;
  vehiculoId: number;
  coordinadorId: string;
  choferId: string | null;
  choferNombre: string | null;
  fechaProgramada: string;
  distanciaTotalKm: number;
  tiempoEstimadoMins: number;
  pesoTotalKg: number;
  volumenOcupadoM3: number;
  porcentajeOcupacion: number;
  planEstibaJson: BultoUbicado3D[] | null;
  geometriaGeoJson: { type: 'LineString'; coordinates: number[][] } | null;
  fuenteMatriz: 'OSRM' | 'HAVERSINE';
  codigoQrSerial: string;
  paradas: Array<{
    pedidoId: number;
    ordenVisita: number;
    kmParcial: number;
    tiempoParcialMin: number;
    codigoQrParada: string;
  }>;
}

export interface IHojaRutaRepository {
  findAll(choferId?: string): Promise<HojaRuta[]>;
  findById(id: number): Promise<HojaRuta | null>;
  createWithParadas(data: CreateHojaRutaDTO): Promise<HojaRuta>;
  markDispatchedAtomic(hojaRutaId: number): Promise<HojaRuta>;
  findParadaByQr(codigoQrParada: string): Promise<{ hojaRuta: HojaRuta; parada: ItinerarioParada } | null>;
  confirmParadaDelivery(
    codigoQrParada: string,
    receptor: { nombreReceptor: string; dniReceptor: string; observaciones?: string }
  ): Promise<{ hojaRuta: HojaRuta; parada: ItinerarioParada }>;
}

export interface IAuditoriaRepository {
  log(entry: {
    usuarioId: string | null;
    tipoOperacion: string;
    recursoAfectado: string;
    recursoId?: string | null;
    resultado: ResultadoAuditoria;
    ipOrigen?: string | null;
    observaciones?: string | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<void>;
  findRecent(limit?: number): Promise<EventoAuditoria[]>;
}

export interface IPasswordHasher {
  hash(plain: string): Promise<string>;
  compare(plain: string, hash: string): Promise<boolean>;
}

export interface JwtPayload {
  sub: string;
  email: string;
  rol: RolNombre;
  nombreCompleto: string;
}

export interface ITokenService {
  signAccessToken(payload: JwtPayload): string;
  verifyAccessToken(token: string): JwtPayload;
  generateOpaqueRefreshToken(): { raw: string; hash: string };
  hashToken(raw: string): string;
}

export interface VisionMeasureResult {
  ok: boolean;
  dimensiones_cm: { ancho_cm: number; profundidad_cm: number; alto_cm: number };
  calibracion: {
    aruco_detectado_cenital: boolean;
    aruco_detectado_lateral: boolean;
    px_por_cm_cenital: number;
    px_por_cm_lateral: number | null;
    confianza_contorno: number;
    error_estimado_pct: number;
  };
  tiempo_procesamiento_ms: number;
  imagen_evidencia_base64: string;
}

export interface DistribucionEjes {
  cog_x_cm: number;
  cog_y_cm: number;
  cog_z_cm: number;
  peso_eje_delantero_kg: number;
  peso_eje_trasero_kg: number;
  desbalance_pct: number;
}

export interface BinPackingResult {
  aprobado: boolean;
  alerta_preventiva_90: boolean;
  peso_total_kg: number;
  peso_maximo_kg: number;
  porcentaje_ocupacion_peso: number;
  volumen_ocupado_m3: number;
  volumen_maximo_m3: number;
  porcentaje_ocupacion_volumen: number;
  excedente_peso_pct: number;
  excedente_volumen_pct: number;
  total_bultos: number;
  distribucion_ejes?: DistribucionEjes | null;
  bultos_ubicados: BultoUbicado3D[];
  bultos_rechazados: Array<{ pedido_id: number; articulo_id: string; articulo_nombre: string; motivo: string }>;
  sugerencia: string | null;
  pedidos_sugeridos_desmarcar: number[];
  tiempo_procesamiento_ms: number;
}

export interface CvrpResult {
  fuente_matriz: 'OSRM' | 'HAVERSINE';
  rutas: Array<{
    vehiculo_id: number;
    distancia_total_km: number;
    tiempo_estimado_mins: number;
    peso_asignado_kg: number;
    volumen_asignado_m3: number;
    paradas: Array<{
      orden_visita: number;
      pedido_id: number;
      institucion_id: number;
      km_parcial: number;
      tiempo_parcial_min: number;
    }>;
    geometria_geojson: { type: 'LineString'; coordinates: number[][] };
  }>;
  pedidos_no_asignados: number[];
  distancia_total_flota_km: number;
  distancia_manual_referencia_km?: number;
  ahorro_km_pct?: number;
  geometria_manual_geojson?: { type: 'LineString'; coordinates: number[][] } | null;
  tiempo_procesamiento_ms: number;
}

export interface IOptimizerGateway {
  measureBox(params: {
    cenitalBuffer: Buffer;
    cenitalName: string;
    lateralBuffer?: Buffer;
    lateralName?: string;
    arucoMarkerCm: number;
    altoManualCm?: number;
  }): Promise<VisionMeasureResult>;
  syntheticMeasureTest(params: {
    anchoCm: number;
    profundidadCm: number;
    altoCm: number;
    arucoMarkerCm: number;
  }): Promise<VisionMeasureResult>;
  getArucoTemplatePng(arucoCm?: number): Promise<Buffer>;
  solveBinPacking(payload: unknown): Promise<BinPackingResult>;
  solveCvrp(payload: unknown): Promise<CvrpResult>;
  runRoutingBenchmark(payload: unknown): Promise<Record<string, unknown>>;
  runVisionQaBattery(): Promise<Record<string, unknown>>;
}

export interface IMinisterioB2GGateway {
  fetchPendingApprovedOrders(simularCaida?: boolean): Promise<UpsertPedidoB2GDTO[]>;
}

export interface IRemitoGenerator {
  generatePdf(hojaRuta: HojaRuta): Promise<Buffer>;
  generateCsvFallback(hojaRuta: HojaRuta): string;
}
