from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.benchmark.engine import run_routing_benchmark, run_vision_qa_battery
from app.binpacking.solver import solve_bin_packing_3d
from app.routing.solver import solve_cvrp
from app.schemas import (
    BenchmarkRoutingRequest,
    BinPackingRequest,
    BinPackingResponse,
    CvrpRequest,
    CvrpResponse,
    SyntheticTestRequest,
    VisionMeasureResponse,
    VisionQaBatteryResponse,
)
from app.vision.measurer import (
    VisionMeasurementError,
    generate_aruco_template_png,
    generate_synthetic_box_pair,
    measure_box_3d,
)

app = FastAPI(
    title="Servicio de Visión Artificial y Optimización Logística (San Juan)",
    version="2.0.0",
    description="Microservicio Python: OpenCV+ArUco (HU-04), 3D Bin Packing (HU-05) y CVRP/TSP OR-Tools (HU-06).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "service": "optimizer-cv-service", "version": "2.0.0"}


@app.post("/api/v1/vision/measure", response_model=VisionMeasureResponse)
async def vision_measure(
    imagen_cenital: UploadFile = File(...),
    imagen_lateral: Optional[UploadFile] = File(default=None),
    aruco_marker_cm: float = Form(default=5.0),
    alto_manual_cm: Optional[float] = Form(default=None),
):
    cenital_bytes = await imagen_cenital.read()
    lateral_bytes = await imagen_lateral.read() if imagen_lateral is not None else None
    try:
        return measure_box_3d(
            cenital_bytes=cenital_bytes,
            lateral_bytes=lateral_bytes,
            aruco_marker_cm=aruco_marker_cm,
            alto_manual_cm=alto_manual_cm,
        )
    except VisionMeasurementError as exc:
        raise HTTPException(
            status_code=422,
            detail={"codigo": exc.codigo, "mensaje": exc.mensaje},
        ) from exc


@app.post("/api/v1/vision/synthetic-test", response_model=VisionMeasureResponse)
def vision_synthetic_test(req: SyntheticTestRequest):
    """
    Genera un par de fotografías calibradas con marcador ArUco real y ejecuta el pipeline completo
    de OpenCV (Gaussiano + Canny + Contornos) para demostración y validación de QA (< 5% error).
    """
    cenital_bytes, lateral_bytes = generate_synthetic_box_pair(
        ancho_cm=req.ancho_cm,
        profundidad_cm=req.profundidad_cm,
        alto_cm=req.alto_cm,
        aruco_marker_cm=req.aruco_marker_cm,
    )
    try:
        return measure_box_3d(
            cenital_bytes=cenital_bytes,
            lateral_bytes=lateral_bytes,
            aruco_marker_cm=req.aruco_marker_cm,
        )
    except VisionMeasurementError as exc:
        raise HTTPException(
            status_code=422,
            detail={"codigo": exc.codigo, "mensaje": exc.mensaje},
        ) from exc


@app.post("/api/v1/binpacking/solve", response_model=BinPackingResponse)
def binpacking_solve(req: BinPackingRequest):
    return solve_bin_packing_3d(req)


@app.post("/api/v1/routing/cvrp", response_model=CvrpResponse)
def routing_cvrp(req: CvrpRequest):
    return solve_cvrp(req)


@app.get("/api/v1/vision/aruco-template")
def vision_aruco_template(marker_id: int = 0, aruco_cm: float = 5.0):
    png_bytes = generate_aruco_template_png(marker_id=marker_id, aruco_cm=aruco_cm)
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Content-Disposition": f'attachment; filename="plantilla-aruco-{aruco_cm:.0f}cm.png"'},
    )


@app.post("/api/v1/benchmark/routing")
def benchmark_routing(req: BenchmarkRoutingRequest):
    return run_routing_benchmark(req)


@app.post("/api/v1/benchmark/vision-qa", response_model=VisionQaBatteryResponse)
def benchmark_vision_qa():
    return run_vision_qa_battery()
