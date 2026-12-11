from typing import List

from app.routing.solver import solve_cvrp
from app.schemas import (
    BenchmarkRoutingRequest,
    CvrpRequest,
    DimensionesCm,
    VisionQaBatteryResponse,
    VisionQaCaseResult,
)
from app.vision.measurer import generate_synthetic_box_pair, measure_box_3d

CO2_KG_PER_LITER_DIESEL = 2.68


def run_routing_benchmark(req: BenchmarkRoutingRequest) -> dict:
    """
    Ejecuta comparativa empírica y reproducible:
    Despacho Manual (orden de ingreso sin optimización) vs. Sistema Inteligente (CVRP OR-Tools).
    Calcula impacto presupuestario mensual y anual para el Ministerio de Educación de San Juan.
    """
    cvrp_res = solve_cvrp(
        CvrpRequest(
            deposito=req.deposito,
            vehiculos=req.vehiculos,
            nodos=req.nodos,
            usar_osrm=req.usar_osrm,
        )
    )

    km_manual_viaje = cvrp_res.distancia_manual_referencia_km
    km_sistema_viaje = cvrp_res.distancia_total_flota_km
    km_ahorrados_viaje = max(0.0, round(km_manual_viaje - km_sistema_viaje, 2))
    ahorro_pct = cvrp_res.ahorro_km_pct

    # Proyección mensual y anual (ej. 44 despachos mensuales = 2 salidas/día hábil)
    km_manual_mes = round(km_manual_viaje * req.viajes_mensuales_estimados, 1)
    km_sistema_mes = round(km_sistema_viaje * req.viajes_mensuales_estimados, 1)
    km_ahorrados_mes = round(km_ahorrados_viaje * req.viajes_mensuales_estimados, 1)

    litros_manual_mes = round((km_manual_mes / 100.0) * req.consumo_litros_100km, 1)
    litros_sistema_mes = round((km_sistema_mes / 100.0) * req.consumo_litros_100km, 1)
    litros_ahorrados_mes = round(litros_manual_mes - litros_sistema_mes, 1)

    costo_manual_mes = round(litros_manual_mes * req.precio_combustible_ars, 0)
    costo_sistema_mes = round(litros_sistema_mes * req.precio_combustible_ars, 0)
    ahorro_combustible_mes_ars = round(costo_manual_mes - costo_sistema_mes, 0)
    ahorro_neto_mensual_ars = round(ahorro_combustible_mes_ars - req.costo_vps_mensual_ars, 0)
    ahorro_anual_ars = round(ahorro_neto_mensual_ars * 12, 0)
    co2_evitado_anual_kg = round(litros_ahorrados_mes * 12 * CO2_KG_PER_LITER_DIESEL, 1)

    # ROI operativo sobre infraestructura VPS mensual
    roi_mensual_ratio = (
        round(ahorro_combustible_mes_ars / req.costo_vps_mensual_ars, 2)
        if req.costo_vps_mensual_ars > 0
        else 0.0
    )

    return {
        "fuente_matriz": cvrp_res.fuente_matriz,
        "escenario": {
            "cantidad_escuelas": len(req.nodos),
            "cantidad_vehiculos_usados": len(cvrp_res.rutas),
            "viajes_mensuales_estimados": req.viajes_mensuales_estimados,
            "precio_combustible_ars": req.precio_combustible_ars,
            "consumo_litros_100km": req.consumo_litros_100km,
            "costo_vps_mensual_ars": req.costo_vps_mensual_ars,
        },
        "por_despacho": {
            "km_manual": km_manual_viaje,
            "km_sistema": km_sistema_viaje,
            "km_ahorrados": km_ahorrados_viaje,
            "ahorro_pct": ahorro_pct,
        },
        "proyeccion_mensual": {
            "km_manual": km_manual_mes,
            "km_sistema": km_sistema_mes,
            "km_ahorrados": km_ahorrados_mes,
            "litros_manual": litros_manual_mes,
            "litros_sistema": litros_sistema_mes,
            "litros_ahorrados": litros_ahorrados_mes,
            "costo_combustible_manual_ars": costo_manual_mes,
            "costo_combustible_sistema_ars": costo_sistema_mes,
            "ahorro_bruto_ars": ahorro_combustible_mes_ars,
            "ahorro_neto_ars": ahorro_neto_mensual_ars,
            "cobertura_vps_x": roi_mensual_ratio,
        },
        "proyeccion_anual": {
            "ahorro_neto_anual_ars": ahorro_anual_ars,
            "co2_evitado_anual_kg": co2_evitado_anual_kg,
        },
        "geometria_manual_geojson": cvrp_res.geometria_manual_geojson,
        "rutas_optimizadas": cvrp_res.rutas,
        "tiempo_procesamiento_ms": cvrp_res.tiempo_procesamiento_ms,
    }


def run_vision_qa_battery() -> VisionQaBatteryResponse:
    """
    Batería automatizada de 10 pruebas de precisión del motor OpenCV + ArUco + Canny
    con cajas de distintos tamaños y ángulos para validar empíricamente RNF-01 (<3s) y RNF-02 (<5%).
    """
    test_cases = [
        (1, "Caja Tizas y Marcadores", 24.0, 18.0, 14.0, 0.0),
        (2, "Estuche Netbooks (x5)", 55.0, 40.0, 26.0, 5.0),
        (3, "Resmas Papel A4 (x10)", 44.0, 32.0, 28.0, 12.0),
        (4, "Kit Escolar Primaria (x20)", 52.0, 38.0, 30.0, 8.0),
        (5, "Pack Limpieza Escolar", 45.0, 35.0, 32.0, -7.0),
        (6, "Bulto Guardapolvos (x25)", 60.0, 42.0, 35.0, 15.0),
        (7, "Módulo Alimentario Seco", 50.0, 40.0, 34.0, 3.0),
        (8, "Caja Mapas y Láminas", 70.0, 25.0, 18.0, 10.0),
        (9, "Kit Laboratorio Ciencias", 48.0, 36.0, 24.0, -11.0),
        (10, "Bulto Libros de Texto", 40.0, 30.0, 22.0, 4.0),
    ]

    results: List[VisionQaCaseResult] = []
    for cid, label, w, d, h, ang in test_cases:
        cen, lat = generate_synthetic_box_pair(w, d, h, aruco_marker_cm=5.0, angle_deg=ang)
        m = measure_box_3d(cen, lat, aruco_marker_cm=5.0)
        dm = m["dimensiones_cm"]
        err_w = round(abs(dm["ancho_cm"] - w) / w * 100.0, 2)
        err_d = round(abs(dm["profundidad_cm"] - d) / d * 100.0, 2)
        err_h = round(abs(dm["alto_cm"] - h) / h * 100.0, 2)
        err_avg = round((err_w + err_d + err_h) / 3.0, 2)
        ms = int(m["tiempo_procesamiento_ms"])
        passed = err_w < 5.0 and err_d < 5.0 and err_h < 5.0 and ms < 3000

        results.append(
            VisionQaCaseResult(
                caso_id=cid,
                etiqueta=label,
                real_cm=DimensionesCm(ancho_cm=w, profundidad_cm=d, alto_cm=h),
                medido_cm=DimensionesCm(
                    ancho_cm=dm["ancho_cm"],
                    profundidad_cm=dm["profundidad_cm"],
                    alto_cm=dm["alto_cm"],
                ),
                error_ancho_pct=err_w,
                error_prof_pct=err_d,
                error_alto_pct=err_h,
                error_promedio_pct=err_avg,
                tiempo_ms=ms,
                cumple_qa=passed,
            )
        )

    aprobados = sum(1 for r in results if r.cumple_qa)
    err_global = round(sum(r.error_promedio_pct for r in results) / len(results), 2)
    err_max = round(max(max(r.error_ancho_pct, r.error_prof_pct, r.error_alto_pct) for r in results), 2)
    lat_media = round(sum(r.tiempo_ms for r in results) / len(results), 1)
    lat_max = max(r.tiempo_ms for r in results)

    return VisionQaBatteryResponse(
        total_casos=len(results),
        aprobados_qa=aprobados,
        tasa_exito_pct=round((aprobados / len(results)) * 100.0, 1),
        error_medio_global_pct=err_global,
        error_maximo_pct=err_max,
        latencia_media_ms=lat_media,
        latencia_maxima_ms=lat_max,
        cumple_rnf01_3s=lat_max < 3000,
        cumple_rnf02_5pct=err_max < 5.0,
        casos=results,
    )
