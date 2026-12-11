from typing import List, Literal, Optional
from pydantic import BaseModel, Field


# ============================================================================
# 1. VISIÓN ARTIFICIAL (HU-04)
# ============================================================================

class DimensionesCm(BaseModel):
    ancho_cm: float
    profundidad_cm: float
    alto_cm: float


class CalibracionInfo(BaseModel):
    aruco_detectado_cenital: bool
    aruco_detectado_lateral: bool
    px_por_cm_cenital: float
    px_por_cm_lateral: Optional[float] = None
    confianza_contorno: float
    error_estimado_pct: float


class VisionMeasureResponse(BaseModel):
    ok: bool
    dimensiones_cm: DimensionesCm
    calibracion: CalibracionInfo
    tiempo_procesamiento_ms: int
    imagen_evidencia_base64: str


class SyntheticTestRequest(BaseModel):
    ancho_cm: float = Field(default=42.0, gt=5, le=120)
    profundidad_cm: float = Field(default=32.0, gt=5, le=120)
    alto_cm: float = Field(default=25.0, gt=5, le=120)
    aruco_marker_cm: float = Field(default=5.0, gt=2, le=20)


# ============================================================================
# 2. 3D BIN PACKING (HU-05)
# ============================================================================

class VehiculoBinInput(BaseModel):
    id: int
    largo_caja_cm: float = Field(gt=0)
    ancho_caja_cm: float = Field(gt=0)
    alto_caja_cm: float = Field(gt=0)
    carga_util_maxima_kg: float = Field(gt=0)


class ItemBinInput(BaseModel):
    pedido_id: int
    articulo_id: str
    articulo_nombre: Optional[str] = None
    orden_visita: int = Field(default=1, ge=1)
    urgencia: Literal["ALTA", "MEDIA", "BAJA"] = "MEDIA"
    ancho_cm: float = Field(gt=0)
    profundidad_cm: float = Field(gt=0)
    alto_cm: float = Field(gt=0)
    peso_kg: float = Field(gt=0)
    cantidad: int = Field(ge=1)


class BinPackingRequest(BaseModel):
    vehiculo: VehiculoBinInput
    items: List[ItemBinInput] = Field(min_length=1)
    respetar_orden_lifo: bool = True


class BultoUbicado(BaseModel):
    pedido_id: int
    articulo_id: str
    articulo_nombre: str
    orden_visita: int
    indice: int
    x: float
    y: float
    z: float
    dx: float
    dy: float
    dz: float
    peso_kg: float
    rotacion: str


class BultoRechazado(BaseModel):
    pedido_id: int
    articulo_id: str
    articulo_nombre: str
    motivo: str


class DistribucionEjes(BaseModel):
    cog_x_cm: float
    cog_y_cm: float
    cog_z_cm: float
    peso_eje_delantero_kg: float
    peso_eje_trasero_kg: float
    desbalance_pct: float


class BinPackingResponse(BaseModel):
    aprobado: bool
    alerta_preventiva_90: bool
    peso_total_kg: float
    peso_maximo_kg: float
    porcentaje_ocupacion_peso: float
    volumen_ocupado_m3: float
    volumen_maximo_m3: float
    porcentaje_ocupacion_volumen: float
    excedente_peso_pct: float
    excedente_volumen_pct: float
    total_bultos: int
    distribucion_ejes: Optional[DistribucionEjes] = None
    bultos_ubicados: List[BultoUbicado]
    bultos_rechazados: List[BultoRechazado]
    sugerencia: Optional[str] = None
    pedidos_sugeridos_desmarcar: List[int] = Field(default_factory=list)
    tiempo_procesamiento_ms: int


# ============================================================================
# 3. RUTEO CVRP / TSP (HU-06)
# ============================================================================

class Coordenada(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class VehiculoRutaInput(BaseModel):
    id: int
    patente: Optional[str] = None
    carga_util_maxima_kg: float = Field(gt=0)
    volumen_max_m3: float = Field(gt=0)


class NodoDemandaInput(BaseModel):
    pedido_id: int
    institucion_id: int
    institucion_nombre: Optional[str] = None
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    peso_kg: float = Field(ge=0)
    volumen_m3: float = Field(ge=0)
    urgencia: Literal["ALTA", "MEDIA", "BAJA"] = "MEDIA"


class CvrpRequest(BaseModel):
    deposito: Coordenada
    vehiculos: List[VehiculoRutaInput] = Field(min_length=1)
    nodos: List[NodoDemandaInput] = Field(min_length=1)
    usar_osrm: bool = True


class ParadaCalculada(BaseModel):
    orden_visita: int
    pedido_id: int
    institucion_id: int
    km_parcial: float
    tiempo_parcial_min: int


class GeoJsonLineString(BaseModel):
    type: Literal["LineString"] = "LineString"
    coordinates: List[List[float]]  # [[lng, lat], ...]


class RutaCalculada(BaseModel):
    vehiculo_id: int
    distancia_total_km: float
    tiempo_estimado_mins: int
    peso_asignado_kg: float
    volumen_asignado_m3: float
    paradas: List[ParadaCalculada]
    geometria_geojson: GeoJsonLineString


class CvrpResponse(BaseModel):
    fuente_matriz: Literal["OSRM", "HAVERSINE"]
    rutas: List[RutaCalculada]
    pedidos_no_asignados: List[int]
    distancia_total_flota_km: float
    distancia_manual_referencia_km: float = 0.0
    ahorro_km_pct: float = 0.0
    geometria_manual_geojson: Optional[GeoJsonLineString] = None
    tiempo_procesamiento_ms: int


# ============================================================================
# 4. BENCHMARK EMPÍRICO Y QA (VALIDACIÓN DE TESIS)
# ============================================================================

class BenchmarkRoutingRequest(BaseModel):
    deposito: Coordenada
    vehiculos: List[VehiculoRutaInput] = Field(min_length=1)
    nodos: List[NodoDemandaInput] = Field(min_length=2)
    precio_combustible_ars: float = Field(default=1350.0, gt=0)
    consumo_litros_100km: float = Field(default=14.5, gt=0)
    viajes_mensuales_estimados: int = Field(default=44, ge=1)
    costo_vps_mensual_ars: float = Field(default=75000.0, ge=0)
    usar_osrm: bool = False


class VisionQaCaseResult(BaseModel):
    caso_id: int
    etiqueta: str
    real_cm: DimensionesCm
    medido_cm: DimensionesCm
    error_ancho_pct: float
    error_prof_pct: float
    error_alto_pct: float
    error_promedio_pct: float
    tiempo_ms: int
    cumple_qa: bool


class VisionQaBatteryResponse(BaseModel):
    total_casos: int
    aprobados_qa: int
    tasa_exito_pct: float
    error_medio_global_pct: float
    error_maximo_pct: float
    latencia_media_ms: float
    latencia_maxima_ms: int
    cumple_rnf01_3s: bool
    cumple_rnf02_5pct: bool
    casos: List[VisionQaCaseResult]
