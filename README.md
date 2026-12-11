# Sistema Inteligente de Optimización Logística Escolar — San Juan

Proyecto Final de Tecnicatura Universitaria en Desarrollo de Software (Universidad Católica de Cuyo).

## Arquitectura del Monorepo

* **`database/`**: Esquema SQL corregido de **PostgreSQL 16 + PostGIS** ([init.sql](database/init.sql)) y datos semilla reales de San Juan ([seed.sql](database/seed.sql)).
* **`optimizer-cv-service/`**: Microservicio **Python 3.12 + FastAPI** con:
  * **Visión Artificial 3D (`OpenCV + ArUco + Canny`)** — calibración automática `px/cm`, 2 vistas ortogonales, evidencia anotada, QA `< 5%` y `< 3s` (HU-04 / C-01).
  * **3D Bin Packing (`First Fit Decreasing + Extreme Points + LIFO`)** — 6 rotaciones ortogonales, soporte físico, límite de carga útil y coordenadas 3D para estiba (HU-05 / C-03).
  * **Ruteo CVRP/TSP (`Google OR-Tools + OSRM + fallback Haversine`)** — flota heterogénea, urgencias y contingencia offline cartográfica (HU-06 / C-04).
* **`backend-api/`**: Servidor **Node.js + TypeScript + Express** bajo **Clean Architecture** estricta (4 capas):
  * Adaptador de persistencia intercambiable (`DB_DRIVER=postgres` para PostgreSQL+PostGIS o `DB_DRIVER=local` para ejecución inmediata sin Docker).
  * Auth JWT (15m) + Refresh Token con ventana deslizante de 60m + Bcrypt + RBAC 4 roles + Auditoría transversal + Remito PDFKit con QR (y respaldo CSV C-05).
* **`frontend/`**: Aplicación **React + Vite + TypeScript + Tailwind CSS**:
  * **Visor 3D interactivo de estiba en caja de camión (`Three.js`)** con simulador paso a paso LIFO.
  * **Mapa interactivo de San Juan (`Leaflet + OpenStreetMap`)** con pines numerados y trazado vial.
  * Paneles completos para **HU-01 a HU-08** y pruebas en vivo de las 6 contingencias (**C-01 a C-06**).
* **`docs/`**: Documentación técnica corregida, diagramas Mermaid y checklist editorial para la tesis.

## Ejecución Rápida en Local (Windows sin Docker)

Ejecutar desde PowerShell en la raíz del proyecto:

```powershell
.\start-dev.ps1
```

Esto inicia los 3 servicios en paralelo:
* **Frontend:** http://localhost:5173
* **Backend API:** http://localhost:3001/api/v1/health
* **Microservicio Python (Swagger):** http://localhost:8000/docs

## Ejecución con Docker Compose (PostgreSQL 16 + PostGIS)

```bash
docker compose up --build
```

## Credenciales de Demostración (Clave: `Tesis2026!`)

| Rol | Correo | Acceso principal |
| :--- | :--- | :--- |
| **Coordinador Logístico** | `coordinador@educacion.sanjuan.gob.ar` | Flota 3D, Pedidos B2G, Cubicaje 3D, CVRP, Remitos PDF |
| **Operador de Depósito** | `operador@educacion.sanjuan.gob.ar` | Estación de Visión Artificial (OpenCV + ArUco) |
| **Administrador** | `admin@educacion.sanjuan.gob.ar` | Acceso total, Auditoría y Desbloqueo de cuentas |
| **Chofer Oficial** | `chofer@educacion.sanjuan.gob.ar` | Hojas de ruta asignadas y Confirmación QR (HU-08) |

## Pruebas Automatizadas

```powershell
# Microservicio Python (OpenCV+ArUco, 3D Bin Packing, OR-Tools CVRP)
cd optimizer-cv-service; $env:PYTHONPATH="."; .\.venv\Scripts\pytest -v

# Backend Clean Architecture (HU-01..HU-08 + Contingencias)
cd backend-api; npm test
```
