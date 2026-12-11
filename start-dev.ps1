Write-Host "Iniciando Sistema Inteligente de Optimizacion Logistica Escolar (San Juan)..." -ForegroundColor Cyan

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# 1. Microservicio Python (OpenCV + 3D Bin Packing + OR-Tools CVRP)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\optimizer-cv-service'; `$env:PYTHONPATH='.'; .\.venv\Scripts\uvicorn app.main:app --host 0.0.0.0 --port 8000"

# 2. Backend Node.js + TypeScript (Clean Architecture)
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend-api'; npm run dev"

# 3. Frontend React + Vite + Three.js + Leaflet
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev"

Write-Host ""
Write-Host "Servicios lanzados:" -ForegroundColor Green
Write-Host "  - Frontend Web:     http://localhost:5173"
Write-Host "  - Backend API:      http://localhost:3001/api/v1/health"
Write-Host "  - Python Swagger:   http://localhost:8000/docs"
