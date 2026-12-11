# Contratos de API y Matriz RBAC Unificada

Este documento sirve como contrato formal entre el **Frontend (React)**, el **Backend API (Node.js + Express + TypeScript)** y el **Microservicio de Visión y Optimización (Python + FastAPI)**.

---

## 1. Matriz RBAC Unificada

Resuelve la inconsistencia de roles del documento original consolidando **4 perfiles exactos**:

| Módulo / Operación | `ADMINISTRADOR` | `COORDINADOR` | `OPERADOR` | `CHOFER` |
| :--- | :---: | :---: | :---: | :---: |
| Gestión de usuarios, roles y desbloqueo de cuentas (C-06) | Sí | No | No | No |
| Consulta de logs de auditoría (`auditoria_eventos`) | Sí | Lectura propia | No | No |
| ABM de Depósitos y Flota Vehicular (HU-02) | Sí | Sí | Lectura | No |
| Sincronización B2G de Pedidos e Instituciones (HU-03) | Sí | Sí | Lectura | No |
| Corrección manual de geolocalización de escuelas (C-04) | Sí | Sí | No | No |
| Captura dimensional CV y fallback manual (HU-04 / C-01) | Sí | Lectura | Sí | No |
| Simulación de Cubicaje 3D y Ruteo CVRP/TSP (HU-05 / HU-06) | Sí | Sí | No | No |
| Emisión de Remito PDF / CSV y despacho (HU-07 / C-05) | Sí | Sí | No | Descarga propia |
| Confirmación de entrega en escuela vía QR (HU-08) | Sí | Sí | No | Sí |

---

## 2. Política de Autenticación y Sesiones (HU-01 + Contingencia C-06)

* **Hash de contraseñas:** `bcrypt` con `saltRounds = 12`.
* **Access Token (JWT HS256/RS256):** vigencia de **15 minutos**, incluye `{ sub: userId, rol, email }`.
* **Refresh Token:** cookie `HttpOnly; Secure; SameSite=Strict` con rotación y **ventana deslizante de 60 minutos de inactividad** (`refresh_tokens.ultima_actividad`). Si pasan > 60 min sin requests, se revoca automáticamente y devuelve `401 TOKEN_EXPIRED`.
* **Fuerza bruta:** Al alcanzar **5 intentos fallidos consecutivos**, `bloqueado_hasta = NOW() + INTERVAL '30 minutes'` (o bloqueo administrativo si reincide), devolviendo `423 LOCKED` sin usar `activo = FALSE` (que queda reservado para bajas).

---

## 3. Contratos REST — `backend-api` (Node.js + Express)

Prefijo base: `/api/v1`

### 3.1. Autenticación y Usuarios (HU-01)
| Método | Ruta | Roles | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Público | Valida credenciales, registra auditoría, emite Access + Refresh Token. |
| `POST` | `/auth/refresh` | Público (cookie) | Renueva Access Token si inactividad <= 60 min. |
| `POST` | `/auth/logout` | Autenticado | Revoca Refresh Token y registra evento `LOGOUT`. |
| `GET` | `/auth/me` | Autenticado | Devuelve perfil y permisos del usuario actual. |
| `PATCH` | `/usuarios/:id/desbloquear` | `ADMINISTRADOR` | Resetea `intentos_fallidos = 0` y `bloqueado_hasta = NULL`. |

### 3.2. Flota Vehicular (HU-02)
| Método | Ruta | Roles | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/vehiculos` | `ADMIN`, `COORDINADOR`, `OPERADOR` | Lista flota activa (`eliminado_en IS NULL`), filtrable por `?estado=OPERATIVO`. |
| `POST` | `/vehiculos` | `ADMIN`, `COORDINADOR` | Alta de camión con dimensiones 3D (`largo_caja_cm`, `ancho_caja_cm`, `alto_caja_cm`), `tara_kg`, `carga_util_maxima_kg`, `peso_maximo_eje_kg`. Devuelve `409` si patente existe. |
| `PUT` | `/vehiculos/:id` | `ADMIN`, `COORDINADOR` | Actualiza vehículo. Bloquea cambio de dimensiones/volumen si tiene `hojas_ruta` activas (`409`). |
| `PATCH` | `/vehiculos/:id/estado` | `ADMIN`, `COORDINADOR` | Cambia entre `OPERATIVO` y `EN_TALLER`. |
| `DELETE` | `/vehiculos/:id` | `ADMIN`, `COORDINADOR` | Soft delete (`eliminado_en = NOW()`). Bloqueado si tiene rutas futuras (`409`). |

### 3.3. Pedidos B2G e Instituciones (HU-03)
| Método | Ruta | Roles | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/pedidos/sincronizar` | `ADMIN`, `COORDINADOR` | Consulta API Ministerio (timeout 5s) y ejecuta `UPSERT` por `id_ministerio_externo`. Si falla (C-02), retorna `200` con `modo_offline: true` y `ultima_sincronizacion`. |
| `GET` | `/pedidos` | `ADMIN`, `COORDINADOR`, `OPERADOR` | Lista pedidos filtrables por `?estado=PENDIENTE&urgencia=ALTA`. |
| `GET` | `/instituciones` | `ADMIN`, `COORDINADOR` | Lista escuelas con indicador `geolocalizacion_verificada`. |
| `PATCH` | `/instituciones/:id/ubicacion` | `ADMIN`, `COORDINADOR` | Corrige manualmente `lat`, `lng` y establece `geolocalizacion_verificada = TRUE` (C-04). |

### 3.4. Captura Dimensional por Visión Artificial (HU-04)
| Método | Ruta | Roles | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/bultos/capturar-cv` | `ADMIN`, `OPERADOR` | Recibe `multipart/form-data` (`articulo_id`, `imagen_cenital`, `imagen_lateral`, `aruco_size_cm`). Invoca a Python FastAPI con timeout 3s (RNF-01). |
| `POST` | `/bultos/dimensiones` | `ADMIN`, `OPERADOR` | Persiste dimensiones aprobadas (o manuales con `captura_manual: true` en C-01) + `peso_unitario_kg`, marcando `es_vigente = TRUE` y archivando previas. |
| `GET` | `/articulos` | `ADMIN`, `COORDINADOR`, `OPERADOR` | Lista catálogo de artículos junto a su última dimensión vigente. |

### 3.5. Cubicaje 3D y Ruteo CVRP/TSP (HU-05 y HU-06)
| Método | Ruta | Roles | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/planificacion/cubicaje` | `ADMIN`, `COORDINADOR` | Valida pre-check de peso/volumen (alerta si >90%, C-03) y ejecuta 3D Bin Packing para 1 vehículo + N pedidos. Retorna `aprobado`, `plan_estiba` (coordenadas 3D) y sugerencias si hay desborde. |
| `POST` | `/planificacion/ruteo` | `ADMIN`, `COORDINADOR` | Ejecuta CVRP (flota automática) o TSP (1 vehículo) aislando escuelas con `geolocalizacion_verificada = FALSE` (C-04). Crea `hojas_ruta` + `itinerario_paradas` en transacción ACID. |
| `GET` | `/hojas-ruta` | `ADMIN`, `COORDINADOR`, `CHOFER` | Lista hojas de ruta (el chofer solo ve las asignadas a su `chofer_id`). |
| `GET` | `/hojas-ruta/:id` | `ADMIN`, `COORDINADOR`, `CHOFER` | Detalle completo de ruta, geometría del trazado, paradas y `plan_estiba_json`. |

### 3.6. Remitos, Despacho y Confirmación QR (HU-07 y HU-08)
| Método | Ruta | Roles | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/hojas-ruta/:id/despachar` | `ADMIN`, `COORDINADOR` | Transacción atómica independiente (C-05): cambia hoja a `EN_TRANSITO` y pedidos asociados a `EN_TRANSITO`. |
| `GET` | `/hojas-ruta/:id/remito` | `ADMIN`, `COORDINADOR`, `CHOFER` | Genera y descarga PDF oficial con PDFKit + QR. Si el renderizador falla (C-05), devuelve `text/csv` con cabecera `X-Fallback-Format: CSV`. |
| `GET` | `/entregas/qr/:codigoQrParada` | `ADMIN`, `COORDINADOR`, `CHOFER` | Obtiene datos de la parada a entregar a partir del QR escaneado. |
| `POST` | `/entregas/qr/:codigoQrParada/confirmar` | `ADMIN`, `COORDINADOR`, `CHOFER` | Registra `fecha_hora_entrega = NOW()`, `nombre_receptor`, `dni_receptor`, `firma_recibo = TRUE` y marca el pedido como `ENTREGADO`. Si todas las paradas están entregadas, finaliza la `hoja_ruta`. |

### 3.7. Auditoría
| Método | Ruta | Roles | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/auditoria` | `ADMINISTRADOR` | Consulta paginada por fecha, usuario, operación o recurso. |

---

## 4. Contratos Internos — `optimizer-cv-service` (Python + FastAPI)

Red interna Docker (`http://optimizer-cv:8000`). No expuesto directamente a internet.

### 4.1. `POST /api/v1/vision/measure`
**Entrada (`multipart/form-data`):**
* `imagen_cenital`: archivo JPEG/PNG (vista superior con marcador ArUco).
* `imagen_lateral`: archivo JPEG/PNG (vista lateral con marcador ArUco; opcional si el usuario carga altura manual).
* `aruco_marker_cm`: float (por defecto `5.0` cm, diccionario `DICT_4X4_50`).

**Salida (`200 OK`):**
```json
{
  "ok": true,
  "dimensiones_cm": {
    "ancho_cm": 42.3,
    "profundidad_cm": 31.8,
    "alto_cm": 24.5
  },
  "calibracion": {
    "aruco_detectado_cenital": true,
    "aruco_detectado_lateral": true,
    "px_por_cm_cenital": 14.82,
    "px_por_cm_lateral": 15.10,
    "confianza_contorno": 0.96,
    "error_estimado_pct": 1.8
  },
  "tiempo_procesamiento_ms": 215,
  "imagen_evidencia_base64": "data:image/jpeg;base64,..."
}
```
*Si falla detección de ArUco o contorno cerrado:* devuelve `422 Unprocessable Entity` con `codigo: "MEDICION_NO_CONFIABLE"` para activar Contingencia `C-01`.

### 4.2. `POST /api/v1/binpacking/solve`
**Entrada (`application/json`):**
```json
{
  "vehiculo": {
    "id": 1,
    "largo_caja_cm": 420,
    "ancho_caja_cm": 210,
    "alto_caja_cm": 200,
    "carga_util_maxima_kg": 3500
  },
  "items": [
    {
      "pedido_id": 101,
      "articulo_id": "KIT-PRIM-01",
      "orden_visita": 1,
      "ancho_cm": 42.3,
      "profundidad_cm": 31.8,
      "alto_cm": 24.5,
      "peso_kg": 8.5,
      "cantidad": 20
    }
  ],
  "respetar_orden_lifo": true
}
```
**Salida (`200 OK`):**
```json
{
  "aprobado": true,
  "peso_total_kg": 170.0,
  "volumen_ocupado_m3": 0.659,
  "porcentaje_ocupacion_volumen": 3.74,
  "porcentaje_ocupacion_peso": 4.86,
  "bultos_ubicados": [
    {
      "pedido_id": 101,
      "articulo_id": "KIT-PRIM-01",
      "indice": 1,
      "x": 0, "y": 0, "z": 0,
      "dx": 42.3, "dy": 31.8, "dz": 24.5,
      "rotacion": "XYZ"
    }
  ],
  "bultos_rechazados": [],
  "sugerencia": null,
  "tiempo_procesamiento_ms": 48
}
```

### 4.3. `POST /api/v1/routing/cvrp`
**Entrada (`application/json`):**
```json
{
  "deposito": { "lat": -31.5375, "lng": -68.5364 },
  "vehiculos": [
    { "id": 1, "carga_util_maxima_kg": 3500, "volumen_max_m3": 17.64 }
  ],
  "nodos": [
    {
      "pedido_id": 101,
      "institucion_id": 12,
      "lat": -31.5642,
      "lng": -68.5231,
      "peso_kg": 170.0,
      "volumen_m3": 0.659,
      "urgencia": "ALTA"
    }
  ],
  "usar_osrm": true
}
```
**Salida (`200 OK`):**
```json
{
  "fuente_matriz": "OSRM",
  "rutas": [
    {
      "vehiculo_id": 1,
      "distancia_total_km": 28.4,
      "tiempo_estimado_mins": 42,
      "paradas": [
        { "orden_visita": 1, "pedido_id": 101, "km_parcial": 6.2, "tiempo_parcial_min": 11 }
      ],
      "geometria_geojson": { "type": "LineString", "coordinates": [] }
    }
  ],
  "pedidos_no_asignados": [],
  "tiempo_procesamiento_ms": 135
}
```
