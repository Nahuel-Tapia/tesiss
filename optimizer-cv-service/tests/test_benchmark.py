from app.benchmark.engine import run_routing_benchmark, run_vision_qa_battery
from app.schemas import BenchmarkRoutingRequest, Coordenada, NodoDemandaInput, VehiculoRutaInput


def test_vision_qa_battery_10_boxes_meets_rnf01_and_rnf02():
    res = run_vision_qa_battery()
    assert res.total_casos == 10
    assert res.aprobados_qa == 10
    assert res.cumple_rnf01_3s is True
    assert res.cumple_rnf02_5pct is True
    assert res.error_maximo_pct < 5.0


def test_routing_benchmark_calculates_real_savings_and_roi():
    req = BenchmarkRoutingRequest(
        deposito=Coordenada(lat=-31.5375, lng=-68.5364),
        vehiculos=[VehiculoRutaInput(id=1, carga_util_maxima_kg=3500, volumen_max_m3=18.0)],
        nodos=[
            NodoDemandaInput(pedido_id=1, institucion_id=1, lat=-31.5352, lng=-68.5295, peso_kg=150, volumen_m3=1.0, urgencia="ALTA"),
            NodoDemandaInput(pedido_id=2, institucion_id=2, lat=-31.5718, lng=-68.5322, peso_kg=160, volumen_m3=1.1, urgencia="ALTA"),
            NodoDemandaInput(pedido_id=3, institucion_id=3, lat=-31.5310, lng=-68.5914, peso_kg=140, volumen_m3=0.9, urgencia="MEDIA"),
            NodoDemandaInput(pedido_id=4, institucion_id=4, lat=-31.4985, lng=-68.5448, peso_kg=180, volumen_m3=1.2, urgencia="ALTA"),
            NodoDemandaInput(pedido_id=5, institucion_id=5, lat=-31.6512, lng=-68.5765, peso_kg=200, volumen_m3=1.3, urgencia="BAJA"),
            NodoDemandaInput(pedido_id=6, institucion_id=6, lat=-31.4388, lng=-68.5262, peso_kg=120, volumen_m3=0.8, urgencia="MEDIA"),
        ],
        usar_osrm=False,
    )
    res = run_routing_benchmark(req)
    assert res["por_despacho"]["km_manual"] >= res["por_despacho"]["km_sistema"]
    assert res["por_despacho"]["ahorro_pct"] > 0
    assert res["proyeccion_anual"]["co2_evitado_anual_kg"] > 0
