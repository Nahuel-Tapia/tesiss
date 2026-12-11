# Guía de Correcciones para el Documento de Tesis

Este archivo contiene los bloques listos para corregir e incorporar en el documento Word/PDF antes de la entrega final.

---

## 1. Objetivos Específicos (Agregar como sección `1.2.1` en Pág. 6)

En las Conclusiones (pág. 94) se afirma haber cumplido los objetivos específicos, pero no figuraban en la Introducción. Propuesta alineada al proyecto:

1. **Automatizar la captura dimensional de bultos** mediante un módulo de Visión Artificial (OpenCV con calibración ArUco en vistas ortogonales), alcanzando un margen de error inferior al 5% y tiempos de respuesta menores a 3 segundos (RNF-01), con contingencia manual auditable.
2. **Optimizar el aprovechamiento volumétrico y de carga útil** de la flota vehicular mediante un algoritmo heurístico de *3D Bin Packing* (First Fit Decreasing con rotaciones ortogonales y orden de descarga LIFO), visualizando el plano de estiba en 3D.
3. **Minimizar distancias y tiempos de distribución** a escuelas de la Provincia de San Juan mediante la resolución del Problema de Ruteo de Vehículos Capacitado (CVRP/TSP) apoyado en PostGIS, OSRM y respaldo local por fórmula de Haversine.
4. **Garantizar la trazabilidad y seguridad gubernamental** a través de Clean Architecture, control de acceso basado en roles (RBAC), auditoría transversal de eventos y confirmación digital de entregas mediante códigos QR.
5. **Validar experimentalmente el MVP** comparando tiempos de medición, precisión métrica y kilometraje proyectado frente al proceso manual vigente.

---

## 2. Tabla de Requerimientos Funcionales y No Funcionales (Agregar en Capítulo 5)

| Código | Categoría | Descripción |
| :--- | :--- | :--- |
| **RF-01** | Seguridad | Autenticación institucional con bcrypt, JWT + Refresh Token con expiración tras 60 min de inactividad y autorización RBAC (4 roles). |
| **RF-02** | Flota | ABM de vehículos incluyendo patente única, tara, carga útil máxima, peso por eje, cantidad de ejes y dimensiones interiores 3D (`largo`, `ancho`, `alto`). |
| **RF-03** | Integración B2G | Sincronización de pedidos pendientes aprobados vía API externa mediante operaciones `UPSERT` idempotentes y operación en modo offline ante caídas. |
| **RF-04** | Visión Artificial | Captura automatizada de dimensiones 3D con calibración ArUco y fallback a carga manual auditada (`captura_manual = TRUE`). |
| **RF-05** | Cubicaje 3D | Simulación *3D Bin Packing* validando carga útil y geometría interna del camión, generando coordenadas 3D de estiba con prioridad LIFO. |
| **RF-06** | Ruteo CVRP/TSP | Cálculo de rutas óptimas desde el depósito central hacia escuelas verificadas, con visualización cartográfica interactiva y respaldo Haversine. |
| **RF-07** | Despacho | Emisión de remito oficial en PDF con QR serializado (y respaldo automático en CSV) desacoplado transaccionalmente del cambio de estado. |
| **RF-08** | Trazabilidad | Confirmación de recepción escolar mediante escaneo de QR por parada, registrando receptor, fecha/hora y cierre de entrega. |
| **RNF-01** | Rendimiento | El procesamiento de captura dimensional CV y respuesta de cubicaje para lotes estándar (<= 30 pedidos) debe completarse en `< 3 segundos`. |
| **RNF-02** | Precisión CV | El error relativo de medición dimensional automatizada respecto a medición física con instrumento patrón debe ser `< 5%`. |
| **RNF-03** | Disponibilidad | Tolerancia a fallas externas (API B2G, OSRM, cámara, renderizador PDF) mediante los 6 planes de contingencia (`C-01` a `C-06`). |
| **RNF-04** | Seguridad | Mitigación de vulnerabilidades OWASP Top 10 (2021), comunicaciones cifradas TLS/HTTPS, consultas parametrizadas y auditoría persistente. |
| **RNF-05** | Mantenibilidad | Separación estricta en 4 capas según Clean Architecture y contenedorización reproducible vía Docker Compose. |

---

## 3. Nueva Historia de Usuario Faltante: `HU-08`

| Campo | Contenido |
| :--- | :--- |
| **ID** | HU-08 |
| **Título** | Confirmación Digital de Entrega en Destino mediante Código QR |
| **Prioridad / Estimación** | Media / 5 puntos |
| **Actor / Rol** | Chofer Asignado / Coordinador Logístico |
| **Módulo** | Trazabilidad y Cierre de Entregas |
| **Descripción** | Como Chofer asignado a una hoja de ruta en tránsito, quiero escanear el código QR impreso en el remito correspondiente a la parada actual al arribar a la escuela, para registrar el nombre y DNI de la autoridad receptora y cerrar digitalmente la entrega en tiempo real. |
| **Precondiciones** | Hoja de ruta en estado `EN_TRANSITO`, sesión activa con rol `CHOFER` o `COORDINADOR`, y dispositivo móvil con cámara o ingreso manual del código serial. |
| **Criterios de Aceptación** | 1. Al escanear `codigo_qr_parada`, el sistema muestra los datos del establecimiento, CUE y detalle de artículos del pedido.<br>2. Al confirmar con nombre y DNI del receptor, se registra `fecha_hora_entrega = NOW()`, `firma_recibo = TRUE` y el pedido pasa a estado `ENTREGADO`.<br>3. Cuando todas las paradas de la hoja de ruta han sido entregadas, la hoja de ruta cambia automáticamente a `FINALIZADA`.<br>4. Cada confirmación genera un registro en `auditoria_eventos`. |
| **Excepciones** | - Si no hay conectividad móvil en zonas rurales de San Juan, el remito impreso conserva la columna de firma física y el Coordinador puede registrar el cierre manual al regreso del chofer en el depósito. |

---

## 4. Correcciones Editoriales Pendientes en el Documento Word/PDF

* [ ] **Eliminar páginas en blanco:** Págs. 2, 3, 5 y 37.
* [ ] **Actualizar el Índice (pág. 4):** Agregar números de página y alinear secciones reales (quitar o redactar *Agradecimientos*, *Índice de Figuras* y *Anexos*).
* [ ] **Renumerar subtítulo en pág. 47:** Cambiar `4.2 Estructura de Capas del Sistema` por `11.1 Estructura de Capas del Sistema`.
* [ ] **Reemplazar diagramas:**
  * Figura 1 (pág. 7) → versión con ArUco y 2 vistas (`docs/01-arquitectura-y-diagramas.md`).
  * Figura 2 (pág. 10) → gráfico con ejes etiquetados (AR\$ o km/mes) y tabla de supuestos de cálculo (ahorro conservador 15–25% según literatura VRP, consumo L/100 km, costo VPS + hardware de estación CV).
  * Figura 3 (pág. 12) → insertar diagrama de Clean Architecture (hoy en blanco).
  * DER (pág. 20) y Diagrama de Clases (pág. 38) → reemplazar por las versiones corregidas de `docs/01-arquitectura-y-diagramas.md`.
  * Flujo ASCII (pág. 55) → reemplazar por el diagrama de secuencia formal.
* [ ] **Unificar sección OWASP (págs. 58–75):** Eliminar la duplicación entre págs. 58–59 y 71–75, dejando únicamente las categorías de **OWASP Top 10 (2021)** y consolidando las dos tablas de amenazas repetidas (págs. 62 y 63).
* [ ] **Corregir redacción en HU-02 a HU-07 y Manual de Usuario:**
  * HU-02: especificar campos exactos incluyendo dimensiones 3D y aclarar que la unicidad de patente se valida en Backend (`409 Conflict`).
  * HU-07: corregir *"framework de preprocesamiento de textos backend"* → *"librería backend de generación documental (PDFKit)"* y *"archivo de texto enriquecido"* → *"archivo de texto plano tabular (CSV)"*.
  * Suavizar tono literario en HU-04 a HU-07 y completar el Manual de Usuario con capturas reales del MVP una vez desarrollado.
* [ ] **Corregir Bibliografía (págs. 96–98):**
  * Reemplazar `Oracle Corporation. (2025). JavaScript Documentation` por `Mozilla Developer Network (MDN). (2025). Documentación de JavaScript. https://developer.mozilla.org/es/docs/Web/JavaScript` y `ECMA International. (2024). ECMAScript Language Specification (ECMA-262)`.
  * Agregar referencias del Marco Teórico faltantes (`Canny, J. (1986)`, `Garrido-Jurado et al. (2014)` para ArUco, `Google OR-Tools`, `OSRM`) y ordenar alfabéticamente.
