from app.routing.solver import solve_cvrp
from app.schemas import Coordenada, CvrpRequest, NodoDemandaInput, VehiculoRutaInput


def test_cvrp_multi_vehicle_san_juan_haversine():
    req = CvrpRequest(
        deposito=Coordenada(lat=-31.5375, lng=-68.5364),
        vehiculos=[
            VehiculoRutaInput(id=1, patente="AF412SJ", carga_util_maxima_kg=500, volumen_max_m3=5.0),
            VehiculoRutaInput(id=2, patente="AG208MN", carga_util_maxima_kg=500, volumen_max_m3=5.0),
        ],
        nodos=[
            NodoDemandaInput(pedido_id=1, institucion_id=1, lat=-31.5352, lng=-68.5295, peso_kg=300, volumen_m3=2.0, urgencia="ALTA"),
            NodoDemandaInput(pedido_id=2, institucion_id=2, lat=-31.5718, lng=-68.5322, peso_kg=300, volumen_m3=2.0, urgencia="MEDIA"),
            NodoDemandaInput(pedido_id=3, institucion_id=3, lat=-31.5310, lng=-68.5914, peso_kg=180, volumen_m3=1.2, urgencia="ALTA"),
        ],
        usar_osrm=False,  # Prueba determinista del respaldo Haversine (Contingencia C-04)
    )
    res = solve_cvrp(req)
    assert res.fuente_matriz == "HAVERSINE"
    assert len(res.pedidos_no_asignados) == 0
    assert len(res.rutas) == 2  # Requiere dividir entre 2 vehículos por capacidad de 500kg
    assert res.distancia_total_flota_km > 0
    for ruta in res.rutas:
        assert ruta.peso_asignado_kg <= 500
        assert len(ruta.geometria_geojson.coordinates) >= 3
