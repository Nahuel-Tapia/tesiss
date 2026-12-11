# Arquitectura y Diagramas Corregidos del Sistema

Este documento reúne los diagramas corregidos en formato **Mermaid** listos para exportar a PNG/SVG e incorporar en la tesis (reemplazando la Figura 1, la Figura 3 faltante, el DER de pág. 20, el Diagrama de Clases de pág. 38 y el esquema ASCII de pág. 55).

---

## 1. Flujo Corregido del Módulo de Visión Artificial 3D (Reemplaza Figura 1 — Pág. 7)

Incluye **calibración métrica con marcadores ArUco**, captura ortogonal **cenital + lateral** (para obtener las 3 dimensiones reales sin distorsión de perspectiva) y el flujo de contingencia manual (`C-01`).

```mermaid
flowchart LR
    A["Captura 2 Vistas (Cenital + Lateral) con ArUco"] --> B["Deteccion de Marcador ArUco (Calibracion px/cm)"]
    B --> C["Preprocesamiento (Gris + Filtro Gaussiano)"]
    C --> D["Segmentacion y Bordes (Canny + Contorno Cerrado)"]
    D --> E{"Error estimado < 5% y tiempo < 3s?"}
    E -- Si --> F["Calculo 3D (Largo, Ancho, Alto cm) + Evidencia"]
    E -- No --> G["Contingencia C-01: Bloqueo y Modo Manual (captura_manual=TRUE)"]
    F --> H["Ingreso / Lectura de Peso (kg)"]
    G --> H
    H --> I["Persistencia en PostgreSQL (bultos_dimensiones)"]
```

---

## 2. Diagrama de Clean Architecture (Reemplaza Figura 3 en blanco — Pág. 12)

Respeta estrictamente la **Regla de Dependencia**: las capas externas dependen de las internas mediante puertos (interfaces) e inyección de dependencias.

```mermaid
flowchart TB
    subgraph L4["Capa 4: Frameworks e Infraestructura"]
        direction LR
        FE["Frontend React + Vite + Three.js + Leaflet"]
        EXP["Express HTTP Server (Node.js + TS)"]
        PG["PostgreSQL 16 + PostGIS"]
        PY["Microservicio Python FastAPI (OpenCV / BinPacking / OR-Tools)"]
        OSRM["OSRM / OpenStreetMap API"]
        B2G["API Externa Ministerio (B2G)"]
    end

    subgraph L3["Capa 3: Adaptadores de Interfaz"]
        direction LR
        CTRL["Controladores REST + Middlewares JWT/RBAC + Zod"]
        REPO["Repositorios Postgres/PostGIS"]
        EXT["Adaptadores HTTP (Vision, Optimizador, B2G, PDFKit/CSV)"]
    end

    subgraph L2["Capa 2: Casos de Uso (Application Business Rules)"]
        direction LR
        UC1["AutenticarUsuario (HU-01)"]
        UC2["GestionarFlotaVehicular (HU-02)"]
        UC3["SincronizarPedidosB2G (HU-03)"]
        UC4["CapturarDimensionBulto (HU-04)"]
        UC5["EjecutarBinPacking3D (HU-05)"]
        UC6["GenerarRutaOptimaCVRP (HU-06)"]
        UC7["GenerarRemitoPDF (HU-07)"]
        UC8["ConfirmarEntregaQR (HU-08)"]
    end

    subgraph L1["Capa 1: Entidades del Dominio (Enterprise Business Rules)"]
        direction LR
        DOM["Usuario | Rol | Vehiculo | Deposito | Articulo | DimensionBulto | Institucion | Pedido | DetallePedido | HojaRuta | ItinerarioParada | EventoAuditoria"]
    end

    FE --> EXP
    EXP --> CTRL
    CTRL --> L2
    REPO -. implementa puertos .-> L2
    EXT -. implementa puertos .-> L2
    L2 --> L1
    REPO --> PG
    EXT --> PY
    EXT --> OSRM
    EXT --> B2G
```

---

## 3. Diagrama de Clases Corregido (Reemplaza Pág. 38)

Corrige la ausencia de `Vehiculo`, incorpora `Deposito` y `EventoAuditoria`, elimina los textos corruptos y los métodos mal asignados.

```mermaid
classDiagram
    direction TB

    class Rol {
        -id: int
        -nombre: string
        -descripcion: string
        +tienePermiso(permiso: string): boolean
    }

    class Usuario {
        -id: UUID
        -email: string
        -passwordHash: string
        -nombreCompleto: string
        -activo: boolean
        -intentosFallidos: int
        -bloqueadoHasta: DateTime
        -ultimoAccesoEn: DateTime
        +autenticar(password: string): boolean
        +registrarIntentoFallido(): void
        +estaBloqueado(): boolean
        +desbloquear(): void
    }

    class Deposito {
        -id: int
        -nombre: string
        -domicilio: string
        -departamento: string
        -latitud: double
        -longitud: double
        -activo: boolean
    }

    class Vehiculo {
        -id: int
        -patente: string
        -marcaModelo: string
        -taraKg: double
        -cargaUtilMaximaKg: double
        -pesoMaximoEjeKg: double
        -cantidadEjes: int
        -largoCajaCm: double
        -anchoCajaCm: double
        -altoCajaCm: double
        -estado: EstadoVehiculo
        +calcularVolumenM3(): double
        +estaOperativo(): boolean
        +puedeSoportarPeso(pesoKg: double): boolean
    }

    class Articulo {
        -id: string
        -nombre: string
        -descripcion: string
        -activo: boolean
        +tieneDimensionVigente(): boolean
    }

    class DimensionBulto {
        -id: int
        -altoCm: double
        -anchoCm: double
        -profundidadCm: double
        -pesoUnitarioKg: double
        -errorToleranciaPct: double
        -capturaManual: boolean
        -esVigente: boolean
        -imagenEvidenciaUrl: string
        -creadoEn: DateTime
        +calcularVolumenCm3(): double
        +cumpleToleranciaCalidad(): boolean
    }

    class Institucion {
        -id: int
        -cue: string
        -nombre: string
        -domicilio: string
        -telefono: string
        -departamento: string
        -latitud: double
        -longitud: double
        -geolocalizacionVerificada: boolean
        +esRuteable(): boolean
    }

    class Pedido {
        -id: int
        -idMinisterioExterno: string
        -estado: EstadoPedido
        -nivelUrgencia: NivelUrgencia
        -fechaPrioritaria: Date
        -sincronizadoEn: DateTime
        +calcularPesoTotalKg(): double
        +calcularVolumenTotalM3(): double
        +cambiarEstado(nuevoEstado: EstadoPedido): void
    }

    class DetallePedido {
        -id: int
        -cantidad: int
        +calcularSubtotalPesoKg(): double
        +calcularSubtotalVolumenM3(): double
    }

    class HojaRuta {
        -id: int
        -estado: EstadoHojaRuta
        -fechaProgramada: Date
        -distanciaTotalKm: double
        -tiempoEstimadoMins: int
        -pesoTotalKg: double
        -volumenOcupadoM3: double
        -porcentajeOcupacion: double
        -codigoQrSerial: string
        +calcularPorcentajeOcupacion(): double
        +despachar(): void
        +finalizar(): void
    }

    class ItinerarioParada {
        -id: int
        -ordenVisita: int
        -kmParcial: double
        -tiempoParcialMin: int
        -codigoQrParada: string
        -fechaHoraEntrega: DateTime
        -nombreReceptor: string
        -dniReceptor: string
        -firmaRecibo: boolean
        +confirmarEntrega(receptor: string, dni: string): void
    }

    class EventoAuditoria {
        -id: long
        -ejecutadoEn: DateTime
        -tipoOperacion: string
        -recursoAfectado: string
        -recursoId: string
        -resultado: ResultadoAuditoria
        -ipOrigen: string
        -observaciones: string
    }

    Usuario "0..*" --> "1" Rol : posee
    Articulo "1" *-- "0..*" DimensionBulto : registra
    DimensionBulto "0..*" --> "1" Usuario : capturadoPor
    Pedido "0..*" --> "1" Institucion : destino
    Pedido "1" *-- "1..*" DetallePedido : compone
    DetallePedido "0..*" --> "1" Articulo : referencia
    HojaRuta "0..*" --> "1" Deposito : parteDe
    HojaRuta "0..*" --> "1" Vehiculo : asigna
    HojaRuta "0..*" --> "1" Usuario : coordinadaPor
    HojaRuta "1" *-- "1..*" ItinerarioParada : planifica
    ItinerarioParada "0..*" --> "1" Pedido : despacha
    EventoAuditoria "0..*" --> "0..1" Usuario : ejecutadoPor
```

---

## 4. Diagrama Entidad-Relación (DER) Corregido (Reemplaza Pág. 20)

Sincronizado 1-a-1 con `database/init.sql`.

```mermaid
erDiagram
    ROLES ||--o{ USUARIOS : asigna
    USUARIOS ||--o{ REFRESH_TOKENS : mantiene
    USUARIOS ||--o{ BULTOS_DIMENSIONES : captura
    USUARIOS ||--o{ HOJAS_RUTA : coordina
    USUARIOS ||--o{ AUDITORIA_EVENTOS : genera
    ARTICULOS ||--o{ BULTOS_DIMENSIONES : tiene
    ARTICULOS ||--o{ DETALLE_PEDIDOS : incluido_en
    INSTITUCIONES ||--o{ PEDIDOS : solicita
    PEDIDOS ||--|{ DETALLE_PEDIDOS : contiene
    DEPOSITOS ||--o{ HOJAS_RUTA : origina
    VEHICULOS ||--o{ HOJAS_RUTA : ejecuta
    HOJAS_RUTA ||--|{ ITINERARIO_PARADAS : organiza
    PEDIDOS ||--o{ ITINERARIO_PARADAS : entrega_en

    ROLES {
        int id PK
        varchar nombre UK
        text descripcion
    }
    USUARIOS {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar nombre_completo
        int rol_id FK
        boolean activo
        int intentos_fallidos
        timestamptz bloqueado_hasta
        timestamptz ultimo_acceso_en
    }
    VEHICULOS {
        int id PK
        varchar patente UK
        varchar marca_modelo
        numeric tara_kg
        numeric carga_util_maxima_kg
        numeric peso_maximo_eje_kg
        smallint cantidad_ejes
        numeric largo_caja_cm
        numeric ancho_caja_cm
        numeric alto_caja_cm
        numeric capacidad_volumetrica_m3
        enum estado
        timestamptz eliminado_en
    }
    DEPOSITOS {
        int id PK
        varchar nombre UK
        varchar domicilio
        varchar departamento
        geography ubicacion
    }
    ARTICULOS {
        varchar id PK
        varchar nombre
        text descripcion
        boolean activo
    }
    BULTOS_DIMENSIONES {
        int id PK
        varchar articulo_id FK
        numeric alto_cm
        numeric ancho_cm
        numeric profundidad_cm
        numeric peso_unitario_kg
        numeric error_tolerancia_pct
        boolean captura_manual
        boolean es_vigente
        varchar imagen_evidencia_url
        uuid capturado_por FK
    }
    INSTITUCIONES {
        int id PK
        varchar cue UK
        varchar nombre
        varchar domicilio
        varchar departamento
        geography ubicacion
        boolean geolocalizacion_verificada
    }
    PEDIDOS {
        int id PK
        varchar id_ministerio_externo UK
        int institucion_id FK
        enum estado
        enum nivel_urgencia
        timestamptz sincronizado_en
    }
    DETALLE_PEDIDOS {
        int id PK
        int pedido_id FK
        varchar articulo_id FK
        int cantidad
    }
    HOJAS_RUTA {
        int id PK
        int deposito_origen_id FK
        int vehiculo_id FK
        uuid coordinador_id FK
        uuid chofer_id FK
        enum estado
        numeric distancia_total_km
        int tiempo_estimado_mins
        numeric peso_total_kg
        numeric volumen_ocupado_m3
        jsonb plan_estiba_json
        varchar codigo_qr_serial UK
    }
    ITINERARIO_PARADAS {
        int id PK
        int hoja_ruta_id FK
        int pedido_id FK
        int orden_visita
        numeric km_parcial
        varchar codigo_qr_parada UK
        timestamptz fecha_hora_entrega
        varchar nombre_receptor
        boolean firma_recibo
    }
    AUDITORIA_EVENTOS {
        bigint id PK
        uuid usuario_id FK
        timestamptz ejecutado_en
        varchar tipo_operacion
        varchar recurso_afectado
        enum resultado
        inet ip_origen
    }
```

---

## 5. Flujo de Ejecución de Planificación Logística (Reemplaza ASCII de Pág. 55)

```mermaid
sequenceDiagram
    actor Coord as Coordinador Logistico
    participant FE as Frontend React
    participant API as Backend Node.js (Clean Arch)
    participant DB as PostgreSQL + PostGIS
    participant PY as Python FastAPI (Optimizador)
    participant OSRM as OSRM / OpenStreetMap

    Coord->>FE: Selecciona pedidos y modo (1 vehiculo o Flota CVRP)
    FE->>API: POST /api/v1/planificacion/optimizar (JWT)
    API->>DB: Consulta pedidos, dimensiones vigentes, vehiculos y deposito
    DB-->>API: Datos validados (aisla nodos con geolocalizacion_verificada=FALSE)
    API->>PY: POST /api/v1/routing/cvrp (coordenadas + demandas + flota)
    PY->>OSRM: Solicita matriz de distancias y tiempos reales
    alt OSRM disponible
        OSRM-->>PY: Matriz real vial (km, segundos)
    else Contingencia C-04 (OSRM caido)
        PY->>PY: Calcula matriz de respaldo con formula Haversine
    end
    PY->>PY: Resuelve CVRP/TSP (OR-Tools) + 3D Bin Packing LIFO (FFD)
    PY-->>API: Rutas optimas + plan_estiba_json (coordenadas 3D por bulto)
    API->>DB: Transaccion ACID: persiste hojas_ruta, itinerario_paradas, auditoria
    API-->>FE: 201 Created (mapa + visor 3D + alertas de nodos excluidos)
    FE-->>Coord: Renderiza mapa Leaflet y camion 3D en Three.js
```
