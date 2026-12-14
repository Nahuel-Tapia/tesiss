# Guía Completa para Exponer y Defender el Proyecto Final

> **Proyecto:** Sistema Inteligente de Optimización Logística y Captación de Dimensiones para la Distribución de Insumos Escolares (Ministerio de Educación de la Provincia de San Juan).  
> **Duración sugerida de la exposición:** 15 a 20 minutos (10 min de presentación conceptual + 7 min de demostración en vivo + preguntas del tribunal).

---

## 1. Checklist de Preparación (10 minutos antes de exponer)

- [ ] Cerrar aplicaciones innecesarias y notificaciones del sistema operativo.
- [ ] Ejecutar `.\start-dev.ps1` desde `c:\Users\Docente\Desktop\tesis` y verificar las 3 URLs:
  - Frontend: `http://localhost:5180/`
  - Backend Health: `http://localhost:3001/api/v1/health`
  - Python Swagger: `http://localhost:8001/docs`
- [ ] Tener abierto en el navegador:
  - **Pestaña 1:** `http://localhost:5180/` (en la pantalla de Login, listo para arrancar).
  - **Pestaña 2 (opcional):** `http://localhost:8001/docs` (por si el tribunal pide ver la API de microservicios).
- [ ] *(Opcional de alto impacto)* Imprimir la **Plantilla ArUco (5×5 cm)** desde *Medir Cajas (CV)* y tener una cajita pequeña en la mesa para mostrar físicamente cómo funciona la referencia métrica.
- [ ] Probar tener la misma URL abierta en tu celular (o usar `F12` → vista móvil `390×844` en Chrome) para mostrar la versión **Mobile Web App** del chofer.

---

## 2. Estructura Recomendada de Diapositivas (11 Slides — 10 min)

| Slide | Tema | Tiempo | Mensaje clave a transmitir |
| :---: | :--- | :---: | :--- |
| **1** | Portada | 30 s | Título, autor, tutores, Tecnicatura Universitaria en Desarrollo de Software (UCCuyo). |
| **2** | El Problema Real | 1 min | Hoy en el depósito del Ministerio de Educación de San Juan la asignación de camiones y rutas es manual/empírica → camiones con espacio ocioso, recorridos con cruces ineficientes, mayor gasto de gasoil y demoras en zonas alejadas. |
| **3** | Objetivos (General y Específicos) | 1 min | Automatizar medición 3D (`< 5%` error, `< 3s`), optimizar cubicaje 3D, minimizar distancias con CVRP y asegurar trazabilidad B2G con QR y auditoría. |
| **4** | Las 3 Disciplinas Integradas | 1.5 min | **1) Visión Artificial** (OpenCV + ArUco 2 vistas cenital/lateral para resolver el problema físico de la 3ª dimensión sin sensores LIDAR). **2) 3D Bin Packing** (heurística FFD + Extreme Points + 6 rotaciones + LIFO + balance de ejes). **3) CVRP/TSP** (Google OR-Tools + PostGIS + OSRM/Haversine). |
| **5** | Arquitectura Limpia y Microservicios | 1.5 min | Mostrar **Figura 3 (Clean Architecture)** + separación estratégica: **Node.js/TS** para API/Auth/RBAC/PDF y **Python FastAPI** para cómputo matemático/CV (no bloquea el Event Loop). Destacar el Principio de Inversión de Dependencias (DIP): corre igual con **PostgreSQL 16 + PostGIS** o adaptador local sin tocar la lógica de negocio. |
| **6** | Modelo de Datos y Seguridad OWASP | 1 min | Mostrar el **DER corregido** (`vehiculos` con `largo/ancho/alto`, `bultos_dimensiones` con `captura_manual`, `depositos`, `auditoria_eventos`, PostGIS `geography(Point,4326)`). Seguridad: Bcrypt, JWT 15m + Refresh sliding 60m, RBAC 4 roles, consultas parametrizadas. |
| **7** | Gestión de Contingencias (C-01 a C-06) | 1 min | Un sistema estatal no puede frenar la salida de camiones: mostrar la tabla de las 6 contingencias (Manual CV, Offline B2G, Desborde 3D, Haversine local, Fallback CSV y Desbloqueo Admin). |
| **8** | **DEMOSTRACIÓN EN VIVO** | **7 min** | *(Seguir el guion de la Sección 3 de esta guía).* |
| **9** | Validación Empírica y Pruebas QA | 1 min | Resultados medidos: **10/10 cajas aprobadas** en OpenCV (`3.71%` error medio `< 5%`, `~15 ms` `< 3s`) + **10 tests automatizados** (`7 pytest` + `3 vitest`) en verde. |
| **10** | Factibilidad Económica (ROI Real) | 1 min | Sobre 8 escuelas reales de San Juan: **157.62 km → 119.28 km (-24.3%)**, ahorro de **AR\$ 330.210/mes** en combustible, cubriendo **4.4×** el costo del VPS (AR\$ 75.000/mes) y evitando **7.866 kg de CO₂/año**. |
| **11** | Conclusiones y Evolución Futura | 30 s | Viabilidad técnica/económica demostrada con software libre, código abierto y soberanía de datos provincial. Futuro: integración con API real ministerial, balanza USB y app móvil offline con sincronización diferida. |

---

## 3. Guion Cronometrado de Demostración en Vivo (7 minutos)

Seguí esta secuencia exacta; está diseñada para que **cada clic muestre valor real** y mantenga la atención del tribunal:

### Escena 1 — Seguridad y Acceso por Roles (30 segundos)
1. En `http://localhost:5180/`, mostrale al tribunal la pantalla de Login.
2. Explicá: *"El sistema implementa autenticación Bcrypt + JWT con expiración por inactividad de 60 minutos y 4 perfiles RBAC."*
3. Hacé clic en el acceso rápido **Admin** (ingresa en 1 toque) y mostrá el **Panel de Inicio** con el flujo guiado `1 → 4` y los KPIs reales.

### Escena 2 — Visión Artificial 3D con OpenCV + ArUco (1 minuto)
1. Entrá a **Medir Cajas (CV)** en el menú izquierdo.
2. Explicá: *"En lugar de depender de sensores LIDAR costosos, calibramos automáticamente píxeles a centímetros mediante un marcador ArUco impreso (mostrá el botón **Patrón ArUco**) y procesamos dos vistas ortogonales con filtro Gaussiano y Canny Edge Detector."*
3. En la pestaña **Demo ArUco**, presioná **Medir Caja con OpenCV**.
4. Señalá la **imagen de evidencia anotada con contorno verde**, el tiempo de procesamiento (`< 50 ms`, cumpliendo `RNF-01 < 3s`) y el margen de error (`< 5%`, cumpliendo `RNF-02`).
5. Tocá brevemente la pestaña **Manual (C-01)** para mostrar cómo el operario puede continuar ante fallas de cámara dejando trazabilidad `captura_manual = TRUE`.

### Escena 3 — Contingencia B2G y Geoposicionamiento (45 segundos)
1. Entrá a **Pedidos Escolares**.
2. Tildá **Simular caída Ministerio** y presioná **Sincronizar B2G**.
3. Mostrá el aviso amarillo de **Modo Offline (Contingencia C-02)** explicando que el depósito nunca se frena si cae el servidor central.
4. Pasá a la pestaña **Escuelas / Geo** y señalá la escuela *Valle Fértil Norte* marcada como **Aislada (C-04)** por falta de coordenadas.

### Escena 4 — El Corazón del Proyecto: Carga 3D LIFO + Ruteo CVRP (2 minutos 15 segundos)
1. Entrá a **Armar Viaje 3D**.
2. En **Paso 1 (Pedidos)**, dejá 4–5 pedidos seleccionados (incluido alguno con aviso `Sin Geo`) y presioná **Simular Cubicaje 3D**.
3. En **Paso 2 (Carga 3D)**:
   * Señalá el estado **Carga aprobada**, los porcentajes de peso y volumen, y el **balance físico entre Eje Delantero y Eje Trasero + Centro de Gravedad (esfera amarilla)**.
   * Rotá el **camión 3D con el mouse**, cambiá las vistas (`Lateral`, `Cenital`) y tocá **Play (▶)** para que el tribunal vea la animación de carga **LIFO** (última escuela al fondo, primera junto a la puerta).
   * Hacé clic en un chip de **Pedido** para resaltar dónde queda ubicada esa escuela dentro del camión.
4. Presioná **Avanzar al Ruteo Óptimo**.
5. En **Paso 3 (Ruta Mapa)**:
   * Mostrá el mapa interactivo de San Juan con el **Depósito Central** y los pines numerados (`1, 2, 3...`).
   * **Momento clave:** activá/desactivá el tilde **Ver Ruta Manual** (línea roja punteada) para que vean visualmente cómo el algoritmo OR-Tools elimina los cruces ineficientes y reduce kilómetros.
   * Señalá el aviso amarillo si se aisló la escuela sin geolocalización (`C-04`).

### Escena 5 — Despacho, Remito PDF + QR y Respaldo CSV (45 segundos)
1. Entrá a **Hojas de Ruta**.
2. Tocá **Despachar** (cambio atómico a `EN TRÁNSITO`).
3. Tocá **PDF + QR** y abrí el PDF descargado: mostrá el membrete del Ministerio de Educación de San Juan, el QR maestro, el QR por escuela, los km parciales y la columna de firma y sello del director.
4. Mencioná el botón **CSV** al lado (Contingencia `C-05`: si falla el motor PDF, sale el camión igual con CSV).

### Escena 6 — Vista Mobile Web App y Entrega con QR (45 segundos)
1. Abrí las herramientas de desarrollo (`F12`) y activá la vista móvil (`390×844` — iPhone 14) *(o mostralo desde tu celular)*.
2. Señalá cómo la app se transforma en una **Web App móvil instalable (PWA)** con barra inferior nativa y tarjetas táctiles sin desborde.
3. Tocá **Más → Entregar con QR**, elegí la primera parada activa, mostrale el botón **Escanear QR con Cámara** y confirmá la entrega completando un nombre de director y DNI → mostrá cómo el pedido pasa a **ENTREGADO** y la barra de progreso se actualiza.

### Escena 7 — Cierre de Oro: Ahorro ROI Real y Batería QA (1 minuto)
1. Abrí **Ahorro ROI y QA**.
2. Mostrá los números reales sobre las 8 escuelas de San Juan (**-24.3% km**, **AR\$ 330.210/mes**, **4.4× cobertura del VPS**, **AR\$ 3.062.520/año** y **7.866 kg CO₂** evitados).
3. Presioná **Ejecutar Batería QA (10 Cajas)** y mostrá el resultado **10/10 APROBADO** en milisegundos, destacando el botón **CSV Tesis**.

---

## 4. Banco de Preguntas Difíciles del Tribunal (y cómo responderlas)

### 1. *"¿Cómo logran medir 3 dimensiones (Alto, Ancho, Profundidad) con una cámara web RGB común sin LIDAR?"*
> **Respuesta:** Con una sola toma cenital 2D es físicamente imposible medir la altura sin distorsión de perspectiva (*parallax*). Por eso diseñamos una estación de captura con **dos vistas ortogonales** (cenital para ancho × profundidad y lateral para alto) calibradas automáticamente en cada toma con un **marcador fiducial ArUco** (`DICT_4X4_50`) de tamaño físico conocido. Así mantenemos costo de hardware mínimo y error validado menor al 5%.

### 2. *"El 3D Bin Packing y el CVRP son problemas NP-Hard. ¿Por qué no usaron un método exacto y cómo garantizan tiempos menores a 3 segundos?"*
> **Respuesta:** Para problemas NP-Hard, los métodos exactos crecen exponencialmente y son inviables en operación diaria. En cubicaje implementamos la heurística **First Fit Decreasing (FFD) con Puntos Extremos**, evaluando las 6 rotaciones ortogonales, soporte gravitatorio de base y orden LIFO, resolviendo lotes de 50+ bultos en menos de 50 ms. En ruteo usamos **Google OR-Tools** con `PATH_CHEAPEST_ARC` + metaheurística `GUIDED_LOCAL_SEARCH` con cota de tiempo de 1.5 segundos, garantizando soluciones de muy alta calidad dentro del `RNF-01 (< 3s)`.

### 3. *"¿Por qué separaron el backend en Node.js y Python en lugar de usar un solo lenguaje?"*
> **Respuesta:** Node.js es ideal para concurrencia I/O (API REST, autenticación, RBAC, auditoría, generación de PDFs), pero su Event Loop monohilo se bloquearía ejecutando procesamiento de imágenes u optimización combinatoria. Aislando OpenCV, 3D Bin Packing y OR-Tools en un microservicio **Python/FastAPI**, aprovechamos el ecosistema líder en visión e investigación operativa, mantenemos la API siempre responsiva y podemos escalar cada servicio por separado en Docker.

### 4. *"¿Cómo controlan el peso máximo por eje que exige la normativa vial?"*
> **Respuesta:** Al conocer las coordenadas exactas `(x, y, z)` y masa de cada bulto colocado por el motor de 3D Bin Packing, calculamos el **Centro de Gravedad (CoG)** tridimensional de la carga total y aplicamos equilibrio estático de momentos a lo largo de la caja del camión para estimar el reparto de carga entre el **eje delantero** y el **eje trasero**, alertando visualmente si se excede `peso_maximo_eje_kg`.

### 5. *"¿De dónde surge exactamente el ahorro económico proyectado?"*
> **Respuesta:** No usamos un porcentaje arbitrario: el sistema incorpora un módulo de **Benchmark reproducible** que compara sobre las coordenadas reales de 8 establecimientos de distintos departamentos de San Juan (Gran San Juan, Pocito, Caucete y Albardón) la distancia de un despacho empírico sin optimización frente a la ruta CVRP calculada por OR-Tools. Eso arroja una reducción del **24,3%** en kilómetros (acorde al 15–25% reportado en literatura de VRP), que valorizado con consumo real de gasoil cubre más de **4 veces** el costo mensual de infraestructura VPS.

### 6. *"¿Qué pasa si se corta internet en el depósito o en una escuela rural alejada de San Juan (ej. Valle Fértil o Jáchal)?"*
> **Respuesta:** Cada dependencia externa tiene un plan de contingencia implementado en código: si cae la API del Ministerio opera el **modo offline cacheado (`C-02`)**; si cae OSRM/mapas el ruteador conmuta automáticamente a la fórmula **Haversine local (`C-04`)**; si una escuela no tiene señal para escanear el QR, el **remito PDF impreso** conserva la columna de firma y sello físico del director para que el Coordinador cierre la trazabilidad al regreso (`HU-08`).

### 7. *"¿Cómo garantizan la expiración de sesión por inactividad de 60 minutos si usan JWT?"*
> **Respuesta:** Un JWT puro es *stateless* y solo tiene expiración fija. Para cumplir el criterio de inactividad sin perder escalabilidad, combinamos un **Access Token JWT corto (15 min)** con un **Refresh Token opaco en cookie HttpOnly** almacenado con su timestamp `ultima_actividad` en `refresh_tokens`. Si transcurren más de 60 minutos sin actividad, el refresh se revoca y el usuario debe reautenticarse (`C-06`).

### 8. *"¿Por qué el sistema pudo correr hoy sin Docker y también está preparado para PostgreSQL + PostGIS?"*
> **Respuesta:** Es la demostración práctica de **Clean Architecture** y el **Principio de Inversión de Dependencias (DIP)**: las capas de Dominio y Casos de Uso dependen únicamente de interfaces abstractas (*Puertos*). Tenemos implementados dos adaptadores intercambiables por variable de entorno (`DB_DRIVER=postgres` con SQL parametrizado + PostGIS `geography(Point,4326)` y `DB_DRIVER=local` para pruebas rápidas), sin modificar una sola línea de la lógica de negocio.

---

## 5. Plan B si algo falla durante la exposición

* **Sin internet en el aula:** desmarcá *"Calcular por calles reales (OSRM)"* en **Armar Viaje 3D** → el motor usa **Haversine local** al instante (y convertís el imprevisto en una demostración real de la **Contingencia C-04**!).
* **Sin cámara web conectada:** usá la pestaña **Demo ArUco** y la **Batería QA (10 Cajas)**, que ejecutan el pipeline real de OpenCV + ArUco + Canny en vivo.
* **Proyector de baja resolución:** usá la vista móvil o reducí el zoom del navegador a `90%`; la interfaz responsive se adapta sin romper columnas.
