# Manual de Usuario — Sistema Inteligente de Optimización Logística Escolar (San Juan)

> **Ámbito:** Depósito Central del Ministerio de Educación de la Provincia de San Juan.  
> **Dispositivos compatibles:** Computadoras de escritorio (Chrome, Edge, Firefox) y teléfonos móviles/tablets (Web App instalable tipo PWA).

---

## 1. Acceso al Sistema y Perfiles de Usuario

### 1.1. Ingreso desde PC o Celular
1. Abrí el navegador web e ingresá la dirección institucional del sistema (en entorno local: `http://localhost:5180/` o desde el celular en la misma red Wi-Fi: `http://<IP-LOCAL>:5180/`).
2. **Instalación en celular (opcional, estilo App):**
   * **Android (Chrome):** tocá el menú `⋮` → **Agregar a la pantalla principal**.
   * **iPhone (Safari):** tocá el botón **Compartir** → **Agregar a inicio**.
3. Ingresá tu **Correo electrónico institucional** y **Contraseña**, y presioná **Entrar al sistema**.
4. Por seguridad (OWASP / HU-01), la sesión se cierra automáticamente tras **60 minutos de inactividad**. Si se acumulan **5 intentos fallidos**, la cuenta se bloquea temporalmente y requiere desbloqueo de un Administrador.

### 1.2. Perfiles y Permisos (RBAC)
El sistema adapta automáticamente la pantalla de inicio y el menú según tu rol:

| Perfil | Pantalla inicial | Qué puede hacer |
| :--- | :--- | :--- |
| **Operador de Depósito** | *Medir Cajas (CV)* | Medir dimensiones de bultos con cámara (OpenCV + ArUco), cargar medidas manuales (C-01) y consultar el catálogo. |
| **Coordinador Logístico** | *Inicio* | Gestionar flota 3D, sincronizar pedidos B2G, corregir ubicaciones de escuelas, armar viajes 3D + CVRP, despachar y emitir remitos PDF/CSV, ver analítica ROI/QA. |
| **Chofer Oficial** | *Hojas de Ruta* | Consultar sus hojas de ruta asignadas, descargar el remito y confirmar entregas en cada escuela escaneando el QR (HU-08). |
| **Administrador** | *Inicio* | Acceso total a todos los módulos, consulta completa de auditoría y desbloqueo de cuentas bloqueadas (C-06). |

> **Credenciales de demostración (Clave única: `Tesis2026!`):**
> * Coordinador: `coordinador@educacion.sanjuan.gob.ar`
> * Operador: `operador@educacion.sanjuan.gob.ar`
> * Chofer: `chofer@educacion.sanjuan.gob.ar`
> * Administrador: `admin@educacion.sanjuan.gob.ar`

---

## 2. Navegación (Desktop y Mobile)

* **En computadora:** usá el menú lateral izquierdo agrupado en *Operación diaria*, *Depósito y flota* y *Control y resultados*.
* **En celular:** usá la **barra inferior fija** (*Inicio*, *Pedidos*, *Armar 3D*, *Rutas*) y el botón **Más** (o el ícono de menú superior derecho) para abrir el resto de las secciones y cerrar sesión.

---

## 3. Guía Paso a Paso por Módulo

### 3.1. Inicio (Panel de Control)
Muestra en un vistazo:
* **4 indicadores clave:** Flota operativa, Pedidos pendientes (y cuántos son de urgencia Alta), Rutas planificadas (y kilómetros totales) y Ocupación 3D promedio.
* **Flujo rápido de trabajo (1 → 4):** accesos directos ordenados para completar la jornada logística sin perderse.
* **Listas rápidas:** próximos pedidos prioritarios y últimas hojas de ruta generadas.

---

### 3.2. Medir Cajas con Cámara — Visión Artificial (Operador / Admin)
Ubicación: **Medir Cajas (CV)**

1. **Preparar el patrón físico (una sola vez):** presioná **Patrón ArUco (5 cm)** para descargar la lámina imprimible. Imprimila al 100%, pegala en una esquina de la mesa de medición sobre un fondo mate contrastante (ej. azul oscuro o gris) y verificá que haya luz uniforme sin sombras duras.
2. **Elegir modo de captura** en la barra superior:
   * **Cámara / Fotos (Operación real):**
     1. Presioná **Usar cámara** (en celular activa la cámara trasera) o tocá los recuadros **Foto 1 · Vista Cenital** y **Foto 2 · Vista Lateral** para capturar las dos vistas con el marcador ArUco visible.
     2. Presioná **Procesar Fotos**. En menos de 3 segundos aparecerá la **evidencia anotada con contorno verde** y las medidas exactas en centímetros (`Ancho`, `Profundidad`, `Alto`).
   * **Demo ArUco (Pruebas/Capacitación):** ingresá dimensiones de prueba y presioná **Medir Caja con OpenCV** para validar el motor sin cámara física.
   * **Manual (Contingencia C-01):** si falla la cámara o la luz impide un margen de error `< 5%`, el sistema bloquea el guardado automático y habilita este modo. Ingresá las medidas con cinta métrica; el registro se auditará con la marca `captura_manual = TRUE`.
3. **Guardar en catálogo:** seleccioná el **Insumo escolar**, ingresá el **Peso (kg)** y tocá **Guardar medidas vigentes**. Las mediciones previas se conservan en el historial para auditoría.

---

### 3.3. Flota Vehicular 3D (Coordinador / Admin)
Ubicación: **Flota Vehicular**

1. **Alta de unidad:** tocá **Nuevo vehículo**. Completá:
   * Patente (única), Marca y Modelo.
   * **Dimensiones interiores de la caja** (`Largo`, `Ancho`, `Alto` en cm) — el sistema calcula automáticamente el volumen útil en `m³`.
   * **Carga útil máxima (kg)**, **Tara vacío (kg)** y **Peso máximo por eje (kg)**.
2. **Editar o cambiar estado:**
   * Tocá **Editar** para actualizar datos (si el vehículo tiene hojas de ruta activas, el sistema bloquea cambios de dimensiones para resguardar la integridad).
   * Tocá **Enviar a taller / Habilitar** para excluir o incluir la unidad en los cálculos de ruteo.
   * El ícono de papelera realiza una **baja lógica** (conservando el historial de viajes) siempre que no existan rutas pendientes.

---

### 3.4. Pedidos Escolares e Instituciones B2G (Coordinador / Admin)
Ubicación: **Pedidos Escolares**

1. **Sincronizar con el Ministerio:** tocá **Sincronizar B2G**. El sistema importa únicamente pedidos aprobados pendientes mediante `UPSERT` (sin duplicar registros).
   * *Contingencia C-02 (caída ministerial):* si el servidor externo no responde en 5 segundos, aparece un aviso amarillo de **Modo Offline** y podés continuar trabajando con la última sincronización guardada.
2. **Buscar y filtrar:** usá la barra de búsqueda (por escuela, CUE o departamento) o los chips de urgencia (`Todas`, `ALTA`, `MEDIA`, `BAJA`). También podés cargar un pedido de prueba con el botón **Nuevo**.
3. **Corregir ubicaciones (PostGIS / C-04):** pasá a la pestaña **Escuelas / Geo**. Si una institución figura como **Aislada (C-04)** (sin coordenadas verificadas), tocá **Ubicar**, ingresá Latitud/Longitud y guardá para habilitarla en futuros ruteos.

---

### 3.5. Armar Viaje: Carga 3D y Ruta Óptima (Coordinador / Admin)
Ubicación: **Armar Viaje 3D**

El módulo guía el proceso en **3 pasos simples**:

* **Elegí el modo arriba:**
  * **1 Vehículo:** elegís manualmente un camión, simulás su carga 3D y luego trazás su ruta óptima (TSP).
  * **Flota Auto (CVRP):** el sistema reparte automáticamente los pedidos entre todos los camiones operativos disponibles optimizando kilómetros y capacidad.

1. **Paso 1 — Pedidos:** marcá las escuelas a despachar (o usá *Solo urgentes* / *Seleccionar todos*). Verificá el peso/volumen acumulado y tocá **Simular 3D** (o **Optimizar** en modo CVRP).
2. **Paso 2 — Carga 3D (modo 1 Vehículo):**
   * Revisá las barras de ocupación de **Peso** y **Volumen** (si hay sobrecarga, Contingencia `C-03` bloquea el avance y sugiere qué pedidos de menor urgencia desmarcar).
   * Interactuá con el **Simulador 3D del camión**:
     * Arrastrá para rotar y hacé zoom.
     * Usá los botones de vista (`3D Iso`, `Lateral`, `Cenital`, `Puerta`).
     * Tocá **Play (▶)** para ver paso a paso cómo cargar los bultos en **orden LIFO** (los de la última escuela van al fondo de la cabina, los de la primera junto a la puerta).
     * Tocá cualquier etiqueta de **Pedido** para resaltarlo dentro del camión y revisá el balance de peso entre **Eje Delantero** y **Eje Trasero** + Centro de Gravedad (esfera amarilla).
   * Si el cubicaje fue aprobado, tocá **Avanzar al Ruteo Óptimo**.
3. **Paso 3 — Ruta Mapa:**
   * Visualizá el recorrido óptimo sobre el mapa de San Juan con pines numerados (`1, 2, 3...`) desde el **Depósito Central**.
   * Activá el tilde **Ver Ruta Manual** para comparar la ruta optimizada frente a un despacho sin optimizar y ver el porcentaje de km ahorrados.
   * Si alguna escuela no tenía coordenadas verificadas, el sistema la aísla en un aviso amarillo (`C-04`) sin interrumpir el resto del viaje.

---

### 3.6. Hojas de Ruta y Emisión de Remitos (Coordinador / Chofer / Admin)
Ubicación: **Hojas de Ruta**

1. Seleccioná una hoja de ruta de la lista para ver su avance de entregas y las pestañas de detalle (**Paradas**, **Mapa**, **Camión 3D**).
2. **Despachar:** cuando el camión está listo para salir, tocá **Despachar**. La hoja y todos sus pedidos pasan atómicamente a **EN TRÁNSITO**.
3. **Descargar Remito PDF + QR:** tocá **PDF + QR** para bajar el documento oficial con membrete del Ministerio, QR maestro, QR individual por parada, kilometraje parcial y columna para firma y sello del director escolar.
   * *Contingencia C-05:* si el generador PDF fallara (o tocando el botón **CSV**), el sistema entrega un archivo CSV imprimible de respaldo para no demorar la salida.

---

### 3.7. Confirmación de Entrega en Escuela mediante QR (Chofer / Coordinador)
Ubicación: **Entregar con QR** *(diseñado especialmente para celular)*

1. Al llegar al establecimiento escolar, tocá **Escanear QR con Cámara** y apuntá la cámara trasera al código QR de la parada impreso en el remito *(alternativamente, ingresá el código `PAR-SJ-...` o tocalo en la lista de Paradas Activas)*.
2. Verificá la escuela y el listado de bultos a descargar.
3. Ingresá el **Nombre completo del Director/Receptor**, su **DNI** y observaciones opcionales, y presioná **Confirmar Entrega y Cerrar Parada**.
4. El pedido pasa a **ENTREGADO**. Cuando se confirma la última escuela, la hoja de ruta se cierra automáticamente como **FINALIZADA**.
   * *Sin señal en zona rural:* el director firma y sella en papel sobre el remito PDF y el Coordinador registra el cierre digital al regreso del chofer.

---

### 3.8. Ahorro ROI, Pruebas QA y Auditoría (Coordinador / Admin)
* **Ahorro ROI y QA:** ajustá parámetros reales (precio del gasoil, consumo L/100 km, despachos/mes, costo VPS) para recalcular el ahorro presupuestario y CO₂ evitado. También podés ejecutar la **Batería QA de 10 Cajas** y exportar los resultados en CSV.
* **Seguridad y Logs:** consultá el registro cronológico de accesos y operaciones logísticas. El **Administrador** puede desbloquear cuentas bloqueadas por intentos fallidos con el botón **Desbloquear**.

---

## 4. Guía Rápida de Contingencias Operativas

| Código | Situación | Qué hace el sistema y cómo actuar |
| :---: | :--- | :--- |
| **C-01** | Falla cámara / mala luz en CV | Bloquea guardado CV y habilita pestaña **Manual (C-01)** con auditoría `captura_manual = TRUE`. |
| **C-02** | Caída de API del Ministerio | Activa **Modo Offline** usando la última sincronización cacheada en base de datos. |
| **C-03** | Sobrecarga de peso o volumen 3D | Bloquea el paso a ruteo e indica qué pedidos de menor urgencia desmarcar o cambiar de camión. |
| **C-04** | Escuela sin coordenadas / caída OSRM | Aísla la escuela en aviso amarillo y calcula distancias locales con **Haversine** en PostGIS. |
| **C-05** | Error generando PDF del remito | Descarga respaldo automático en formato **CSV** sin revertir el despacho. |
| **C-06** | Cuenta bloqueada o sesión expirada | El Admin desbloquea desde **Seguridad y Logs**; ante expiración redirige al Login de forma segura. |
