export type RolNombre = 'ADMINISTRADOR' | 'COORDINADOR' | 'OPERADOR' | 'CHOFER';
export type EstadoVehiculo = 'OPERATIVO' | 'EN_TALLER' | 'BAJA';
export type EstadoPedido = 'PENDIENTE' | 'CUBICAJE_APROBADO' | 'EN_TRANSITO' | 'ENTREGADO' | 'CANCELADO';
export type NivelUrgencia = 'ALTA' | 'MEDIA' | 'BAJA';
export type EstadoHojaRuta = 'SIMULACION_APROBADA' | 'EN_TRANSITO' | 'FINALIZADA' | 'CANCELADA';
export type ResultadoAuditoria = 'EXITO' | 'ERROR' | 'DENEGADO';

export interface Rol {
  id: number;
  nombre: RolNombre;
  descripcion: string | null;
}

export interface Usuario {
  id: string;
  email: string;
  passwordHash: string;
  nombreCompleto: string;
  rolId: number;
  rolNombre: RolNombre;
  activo: boolean;
  intentosFallidos: number;
  bloqueadoHasta: string | null;
  ultimoAccesoEn: string | null;
  creadoEn: string;
}

export interface RefreshTokenRecord {
  id: string;
  usuarioId: string;
  tokenHash: string;
  ultimaActividad: string;
  expiraEn: string;
  revocado: boolean;
  ipOrigen: string | null;
}

export interface Deposito {
  id: number;
  nombre: string;
  domicilio: string;
  departamento: string;
  lat: number;
  lng: number;
  activo: boolean;
}

export interface Vehiculo {
  id: number;
  patente: string;
  marcaModelo: string;
  taraKg: number;
  cargaUtilMaximaKg: number;
  pesoMaximoEjeKg: number;
  cantidadEjes: number;
  largoCajaCm: number;
  anchoCajaCm: number;
  altoCajaCm: number;
  capacidadVolumetricaM3: number;
  estado: EstadoVehiculo;
  creadoEn: string;
  eliminadoEn: string | null;
}

export function calcularVolumenM3(largoCm: number, anchoCm: number, altoCm: number): number {
  return Number(((largoCm * anchoCm * altoCm) / 1_000_000).toFixed(4));
}

export interface Articulo {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  dimensionVigente?: DimensionBulto | null;
}

export interface DimensionBulto {
  id: number;
  articuloId: string;
  altoCm: number;
  anchoCm: number;
  profundidadCm: number;
  volumenCm3: number;
  pesoUnitarioKg: number;
  errorToleranciaPct: number | null;
  capturaManual: boolean;
  esVigente: boolean;
  imagenEvidenciaUrl: string | null;
  capturadoPor: string;
  creadoEn: string;
}

export interface Institucion {
  id: number;
  cue: string;
  nombre: string;
  domicilio: string | null;
  telefono: string | null;
  departamento: string;
  lat: number | null;
  lng: number | null;
  geolocalizacionVerificada: boolean;
}

export interface DetallePedido {
  id: number;
  pedidoId: number;
  articuloId: string;
  articuloNombre?: string;
  cantidad: number;
  dimensionVigente?: DimensionBulto | null;
}

export interface Pedido {
  id: number;
  idMinisterioExterno: string;
  institucionId: number;
  institucion?: Institucion;
  estado: EstadoPedido;
  nivelUrgencia: NivelUrgencia;
  fechaPrioritaria: string | null;
  sincronizadoEn: string;
  detalles: DetallePedido[];
}

export interface BultoUbicado3D {
  pedido_id: number;
  articulo_id: string;
  articulo_nombre: string;
  orden_visita: number;
  indice: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  peso_kg: number;
  rotacion: string;
}

export interface ItinerarioParada {
  id: number;
  hojaRutaId: number;
  pedidoId: number;
  pedido?: Pedido;
  ordenVisita: number;
  kmParcial: number;
  tiempoParcialMin: number;
  codigoQrParada: string;
  fechaHoraEntrega: string | null;
  nombreReceptor: string | null;
  dniReceptor: string | null;
  firmaRecibo: boolean;
  observaciones: string | null;
}

export interface HojaRuta {
  id: number;
  depositoOrigenId: number;
  deposito?: Deposito;
  vehiculoId: number;
  vehiculo?: Vehiculo;
  coordinadorId: string;
  choferId: string | null;
  choferNombre: string | null;
  estado: EstadoHojaRuta;
  fechaProgramada: string;
  distanciaTotalKm: number;
  tiempoEstimadoMins: number;
  pesoTotalKg: number;
  volumenOcupadoM3: number;
  porcentajeOcupacion: number;
  planEstibaJson: BultoUbicado3D[] | null;
  geometriaGeoJson?: { type: 'LineString'; coordinates: number[][] } | null;
  fuenteMatriz?: 'OSRM' | 'HAVERSINE';
  codigoQrSerial: string;
  creadoEn: string;
  paradas: ItinerarioParada[];
}

export interface EventoAuditoria {
  id: number;
  usuarioId: string | null;
  usuarioEmail?: string | null;
  ejecutadoEn: string;
  tipoOperacion: string;
  recursoAfectado: string;
  recursoId: string | null;
  resultado: ResultadoAuditoria;
  ipOrigen: string | null;
  observaciones: string | null;
  metadata?: Record<string, unknown> | null;
}
