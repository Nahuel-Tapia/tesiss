-- ============================================================================
-- Sistema Inteligente de Optimización Logística y Captación de Dimensiones
-- Ministerio de Educación de la Provincia de San Juan
-- Motor: PostgreSQL 16 + PostGIS 3.4
-- Versión del esquema: 2.0 (Corregido para desarrollo MVP)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- ============================================================================
-- 1. TIPOS ENUMERADOS (Integridad de dominio en base de datos)
-- ============================================================================

CREATE TYPE estado_vehiculo_enum AS ENUM (
    'OPERATIVO',
    'EN_TALLER',
    'BAJA'
);

CREATE TYPE estado_pedido_enum AS ENUM (
    'PENDIENTE',
    'CUBICAJE_APROBADO',
    'EN_TRANSITO',
    'ENTREGADO',
    'CANCELADO'
);

CREATE TYPE nivel_urgencia_enum AS ENUM (
    'ALTA',
    'MEDIA',
    'BAJA'
);

CREATE TYPE estado_hoja_ruta_enum AS ENUM (
    'SIMULACION_APROBADA',
    'EN_TRANSITO',
    'FINALIZADA',
    'CANCELADA'
);

CREATE TYPE resultado_auditoria_enum AS ENUM (
    'EXITO',
    'ERROR',
    'DENEGADO'
);

-- ============================================================================
-- 2. MÓDULO I: SEGURIDAD, AUTENTICACIÓN Y CONTROL DE ACCESO (HU-01)
-- ============================================================================

CREATE TABLE roles (
    id          SERIAL PRIMARY KEY,
    nombre      VARCHAR(50) NOT NULL UNIQUE,
    descripcion TEXT
);

CREATE TABLE usuarios (
    id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email             VARCHAR(150) NOT NULL UNIQUE,
    password_hash     VARCHAR(255) NOT NULL,
    nombre_completo   VARCHAR(150) NOT NULL,
    rol_id            INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    activo            BOOLEAN NOT NULL DEFAULT TRUE,
    intentos_fallidos INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
    bloqueado_hasta   TIMESTAMPTZ NULL,
    ultimo_acceso_en  TIMESTAMPTZ NULL,
    creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Soporta ventana deslizante de inactividad de 60 min (HU-01) y revocación de JWT
CREATE TABLE refresh_tokens (
    id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    usuario_id        UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    token_hash        VARCHAR(255) NOT NULL UNIQUE,
    ultima_actividad  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expira_en         TIMESTAMPTZ NOT NULL,
    revocado          BOOLEAN NOT NULL DEFAULT FALSE,
    ip_origen         INET NULL,
    creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. MÓDULO II: INFRAESTRUCTURA LOGÍSTICA (DEPÓSITOS Y FLOTA VEHICULAR - HU-02)
-- ============================================================================

-- Nodo origen para el grafo CVRP/TSP (Depósito Central del Ministerio)
CREATE TABLE depositos (
    id           SERIAL PRIMARY KEY,
    nombre       VARCHAR(150) NOT NULL UNIQUE,
    domicilio    VARCHAR(255) NOT NULL,
    departamento VARCHAR(100) NOT NULL,
    ubicacion    GEOGRAPHY(Point, 4326) NOT NULL,
    activo       BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE vehiculos (
    id                       SERIAL PRIMARY KEY,
    patente                  VARCHAR(20) NOT NULL UNIQUE,
    marca_modelo             VARCHAR(120) NOT NULL,
    tara_kg                  NUMERIC(10, 2) NOT NULL CHECK (tara_kg > 0),
    carga_util_maxima_kg     NUMERIC(10, 2) NOT NULL CHECK (carga_util_maxima_kg > 0),
    peso_maximo_eje_kg       NUMERIC(10, 2) NOT NULL CHECK (peso_maximo_eje_kg > 0),
    cantidad_ejes            SMALLINT NOT NULL DEFAULT 2 CHECK (cantidad_ejes >= 2),
    -- Dimensiones interiores de la caja de carga (indispensables para 3D Bin Packing)
    largo_caja_cm            NUMERIC(8, 2) NOT NULL CHECK (largo_caja_cm > 0),
    ancho_caja_cm            NUMERIC(8, 2) NOT NULL CHECK (ancho_caja_cm > 0),
    alto_caja_cm             NUMERIC(8, 2) NOT NULL CHECK (alto_caja_cm > 0),
    capacidad_volumetrica_m3 NUMERIC(10, 4) GENERATED ALWAYS AS (
        (largo_caja_cm * ancho_caja_cm * alto_caja_cm) / 1000000.0
    ) STORED,
    estado                   estado_vehiculo_enum NOT NULL DEFAULT 'OPERATIVO',
    creado_en                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    eliminado_en             TIMESTAMPTZ NULL
);

-- ============================================================================
-- 4. MÓDULO III: CATÁLOGO DE ARTÍCULOS Y CAPTURA VOLUMÉTRICA CV (HU-04)
-- ============================================================================

CREATE TABLE articulos (
    id             VARCHAR(80) PRIMARY KEY, -- SKU o código de barras oficial del Ministerio
    nombre         VARCHAR(200) NOT NULL,
    descripcion    TEXT,
    activo         BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE bultos_dimensiones (
    id                    SERIAL PRIMARY KEY,
    articulo_id           VARCHAR(80) NOT NULL REFERENCES articulos(id) ON DELETE CASCADE,
    alto_cm               NUMERIC(8, 2) NOT NULL CHECK (alto_cm > 0),
    ancho_cm              NUMERIC(8, 2) NOT NULL CHECK (ancho_cm > 0),
    profundidad_cm        NUMERIC(8, 2) NOT NULL CHECK (profundidad_cm > 0),
    volumen_cm3           NUMERIC(14, 2) GENERATED ALWAYS AS (
        alto_cm * ancho_cm * profundidad_cm
    ) STORED,
    peso_unitario_kg      NUMERIC(8, 3) NOT NULL CHECK (peso_unitario_kg > 0),
    error_tolerancia_pct  NUMERIC(5, 2) NULL CHECK (error_tolerancia_pct >= 0 AND error_tolerancia_pct <= 100),
    captura_manual        BOOLEAN NOT NULL DEFAULT FALSE, -- Contingencia C-01
    es_vigente            BOOLEAN NOT NULL DEFAULT TRUE,
    imagen_evidencia_url  VARCHAR(500) NULL,
    capturado_por         UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    creado_en             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Garantiza que cada artículo tenga como máximo una medición vigente activa, preservando historial
CREATE UNIQUE INDEX uq_bultos_dimensiones_vigente
    ON bultos_dimensiones (articulo_id)
    WHERE es_vigente = TRUE;

-- ============================================================================
-- 5. MÓDULO IV: INSTITUCIONES Y GESTIÓN DE PEDIDOS B2G (HU-03)
-- ============================================================================

CREATE TABLE instituciones (
    id                         SERIAL PRIMARY KEY,
    cue                        VARCHAR(20) NOT NULL UNIQUE, -- Código Único de Establecimiento
    nombre                     VARCHAR(200) NOT NULL,
    domicilio                  VARCHAR(255) NULL,
    telefono                   VARCHAR(50) NULL,
    departamento               VARCHAR(100) NOT NULL,
    ubicacion                  GEOGRAPHY(Point, 4326) NULL, -- WGS84 con cálculo métrico nativo
    geolocalizacion_verificada BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_instituciones_ubicacion ON instituciones USING GIST (ubicacion);

CREATE TABLE pedidos (
    id                    SERIAL PRIMARY KEY,
    id_ministerio_externo VARCHAR(100) NOT NULL UNIQUE, -- Clave natural para UPSERT B2G (HU-03)
    institucion_id        INTEGER NOT NULL REFERENCES instituciones(id) ON DELETE RESTRICT,
    estado                estado_pedido_enum NOT NULL DEFAULT 'PENDIENTE',
    nivel_urgencia        nivel_urgencia_enum NOT NULL DEFAULT 'MEDIA',
    fecha_prioritaria     DATE NULL,
    sincronizado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_en             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pedidos_estado ON pedidos (estado);

CREATE TABLE detalle_pedidos (
    id          SERIAL PRIMARY KEY,
    pedido_id   INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
    articulo_id VARCHAR(80) NOT NULL REFERENCES articulos(id) ON DELETE RESTRICT,
    cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
    CONSTRAINT uq_detalle_pedido_articulo UNIQUE (pedido_id, articulo_id)
);

-- ============================================================================
-- 6. MÓDULO V: CUBICAJE 3D, RUTEO CVRP/TSP Y DESPACHO (HU-05, HU-06, HU-07, HU-08)
-- ============================================================================

CREATE TABLE hojas_ruta (
    id                    SERIAL PRIMARY KEY,
    deposito_origen_id    INTEGER NOT NULL REFERENCES depositos(id) ON DELETE RESTRICT,
    vehiculo_id           INTEGER NOT NULL REFERENCES vehiculos(id) ON DELETE RESTRICT,
    coordinador_id        UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    chofer_id             UUID NULL REFERENCES usuarios(id) ON DELETE SET NULL,
    chofer_nombre         VARCHAR(150) NULL,
    estado                estado_hoja_ruta_enum NOT NULL DEFAULT 'SIMULACION_APROBADA',
    fecha_programada      DATE NOT NULL DEFAULT CURRENT_DATE,
    distancia_total_km    NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (distancia_total_km >= 0),
    tiempo_estimado_mins  INTEGER NOT NULL DEFAULT 0 CHECK (tiempo_estimado_mins >= 0),
    peso_total_kg         NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (peso_total_kg >= 0),
    volumen_ocupado_m3    NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (volumen_ocupado_m3 >= 0),
    porcentaje_ocupacion  NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (porcentaje_ocupacion >= 0 AND porcentaje_ocupacion <= 100),
    -- Coordenadas 3D de estiba (x, y, z, dx, dy, dz, rotacion, orden_lifo) para visor Three.js
    plan_estiba_json      JSONB NULL,
    codigo_qr_serial      VARCHAR(128) NOT NULL UNIQUE,
    creado_en             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_hojas_ruta_estado ON hojas_ruta (estado);

CREATE TABLE itinerario_paradas (
    id                 SERIAL PRIMARY KEY,
    hoja_ruta_id       INTEGER NOT NULL REFERENCES hojas_ruta(id) ON DELETE CASCADE,
    pedido_id          INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE RESTRICT,
    orden_visita       INTEGER NOT NULL CHECK (orden_visita >= 1),
    km_parcial         NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (km_parcial >= 0),
    tiempo_parcial_min INTEGER NOT NULL DEFAULT 0 CHECK (tiempo_parcial_min >= 0),
    codigo_qr_parada   VARCHAR(128) NOT NULL UNIQUE, -- Permite confirmar parada individual (HU-08)
    fecha_hora_entrega TIMESTAMPTZ NULL,
    nombre_receptor    VARCHAR(150) NULL,
    dni_receptor       VARCHAR(20) NULL,
    firma_recibo       BOOLEAN NOT NULL DEFAULT FALSE,
    observaciones      TEXT NULL,
    CONSTRAINT uq_hoja_orden_visita UNIQUE (hoja_ruta_id, orden_visita),
    CONSTRAINT uq_hoja_pedido UNIQUE (hoja_ruta_id, pedido_id)
);

-- ============================================================================
-- 7. MÓDULO VI: AUDITORÍA Y TRAZABILIDAD TRANSVERSAL (Págs. 59-60, 67-69)
-- ============================================================================

CREATE TABLE auditoria_eventos (
    id               BIGSERIAL PRIMARY KEY,
    usuario_id       UUID NULL REFERENCES usuarios(id) ON DELETE SET NULL,
    ejecutado_en     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    tipo_operacion   VARCHAR(80) NOT NULL, -- ej: LOGIN_EXITO, CAPTURA_CV, GENERAR_RUTA, CONFIRMAR_ENTREGA
    recurso_afectado VARCHAR(80) NOT NULL, -- ej: vehiculos, hojas_ruta, pedidos
    recurso_id       VARCHAR(100) NULL,
    resultado        resultado_auditoria_enum NOT NULL,
    ip_origen        INET NULL,
    observaciones    TEXT NULL,
    metadata         JSONB NULL
);

CREATE INDEX idx_auditoria_ejecutado_en ON auditoria_eventos (ejecutado_en DESC);
CREATE INDEX idx_auditoria_usuario ON auditoria_eventos (usuario_id);

-- ============================================================================
-- 8. TRIGGERS DE ACTUALIZACIÓN AUTOMÁTICA DE TIMESTAMPS
-- ============================================================================

CREATE OR REPLACE FUNCTION set_actualizado_en()
RETURNS TRIGGER AS $$
BEGIN
    NEW.actualizado_en = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_usuarios_updated BEFORE UPDATE ON usuarios
    FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
CREATE TRIGGER trg_vehiculos_updated BEFORE UPDATE ON vehiculos
    FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
CREATE TRIGGER trg_articulos_updated BEFORE UPDATE ON articulos
    FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
CREATE TRIGGER trg_instituciones_updated BEFORE UPDATE ON instituciones
    FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
CREATE TRIGGER trg_pedidos_updated BEFORE UPDATE ON pedidos
    FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();
CREATE TRIGGER trg_hojas_ruta_updated BEFORE UPDATE ON hojas_ruta
    FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();

-- ============================================================================
-- 9. DATOS SEMILLA INICIALES (Roles unificados + Depósito Central San Juan)
-- ============================================================================

INSERT INTO roles (nombre, descripcion) VALUES
    ('ADMINISTRADOR', 'Gestión integral de usuarios, roles, depósitos, auditoría y desbloqueo de cuentas.'),
    ('COORDINADOR', 'Administración de flota vehicular, sincronización B2G, cubicaje 3D, ruteo CVRP y emisión de remitos.'),
    ('OPERADOR', 'Estación de captura dimensional mediante Visión Artificial (OpenCV) e ingreso manual de contingencia.'),
    ('CHOFER', 'Consulta de hoja de ruta asignada y confirmación digital de entrega en escuela mediante código QR.')
ON CONFLICT (nombre) DO NOTHING;

-- Depósito Central de referencia en Ciudad de San Juan (ajustar a coordenadas exactas del Ministerio)
INSERT INTO depositos (nombre, domicilio, departamento, ubicacion) VALUES
    (
        'Depósito Central - Ministerio de Educación de San Juan',
        'Av. Libertador Gral. San Martín 750 Oeste, Centro Cívico',
        'Capital',
        ST_SetSRID(ST_MakePoint(-68.5364, -31.5375), 4326)::geography
    )
ON CONFLICT (nombre) DO NOTHING;
