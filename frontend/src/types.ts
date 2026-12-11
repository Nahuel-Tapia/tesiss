export type RolNombre = 'ADMINISTRADOR' | 'COORDINADOR' | 'OPERADOR' | 'CHOFER';

export interface AuthUser {
  id: string;
  email: string;
  nombreCompleto: string;
  rol: RolNombre;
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
  estado: 'OPERATIVO' | 'EN_TALLER' | 'BAJA';
  creadoEn: string;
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

export interface Articulo {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  dimensionVigente: DimensionBulto | null;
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

export interface Pedido {
  id: number;
  idMinisterioExterno: string;
  institucionId: number;
  institucion?: Institucion;
  estado: 'PENDIENTE' | 'CUBICAJE_APROBADO' | 'EN_TRANSITO' | 'ENTREGADO' | 'CANCELADO';
  nivelUrgencia: 'ALTA' | 'MEDIA' | 'BAJA';
  fechaPrioritaria: string | null;
  sincronizadoEn: string;
  detalles: Array<{
    id: number;
    articuloId: string;
    articuloNombre?: string;
    cantidad: number;
    dimensionVigente?: DimensionBulto | null;
  }>;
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
  deposito?: { id: number; nombre: string; lat: number; lng: number; departamento: string };
  vehiculoId: number;
  vehiculo?: Vehiculo;
  choferNombre: string | null;
  estado: 'SIMULACION_APROBADA' | 'EN_TRANSITO' | 'FINALIZADA' | 'CANCELADA';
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

export interface EventoAuditoria {
  id: number;
  usuarioId: string | null;
  usuarioEmail?: string | null;
  ejecutadoEn: string;
  tipoOperacion: string;
  recursoAfectado: string;
  recursoId: string | null;
  resultado: 'EXITO' | 'ERROR' | 'DENEGADO';
  ipOrigen: string | null;
  observaciones: string | null;
}
