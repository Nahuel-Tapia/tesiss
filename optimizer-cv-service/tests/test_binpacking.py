from app.binpacking.solver import solve_bin_packing_3d
from app.schemas import BinPackingRequest, ItemBinInput, VehiculoBinInput


def test_binpacking_fits_without_overlap_and_lifo():
    req = BinPackingRequest(
        vehiculo=VehiculoBinInput(
            id=1, largo_caja_cm=400, ancho_caja_cm=200, alto_caja_cm=200, carga_util_maxima_kg=1500
        ),
        items=[
            ItemBinInput(
                pedido_id=1, articulo_id="KIT-1", orden_visita=1, urgencia="ALTA",
                ancho_cm=50, profundidad_cm=40, alto_cm=30, peso_kg=10, cantidad=5
            ),
            ItemBinInput(
                pedido_id=2, articulo_id="KIT-2", orden_visita=2, urgencia="MEDIA",
                ancho_cm=50, profundidad_cm=40, alto_cm=30, peso_kg=12, cantidad=5
            ),
        ],
        respetar_orden_lifo=True,
    )
    res = solve_bin_packing_3d(req)
    assert res.aprobado is True
    assert len(res.bultos_ubicados) == 10
    assert len(res.bultos_rechazados) == 0
    assert res.tiempo_procesamiento_ms < 3000

    # Verificar LIFO: la parada 2 debe colocarse primero cerca del fondo (x promedio menor que parada 1)
    avg_x_p2 = sum(b.x for b in res.bultos_ubicados if b.pedido_id == 2) / 5
    avg_x_p1 = sum(b.x for b in res.bultos_ubicados if b.pedido_id == 1) / 5
    assert avg_x_p2 <= avg_x_p1

    # Verificar no-solapamiento estricto entre todos los pares de cajas
    boxes = res.bultos_ubicados
    for i in range(len(boxes)):
        a = boxes[i]
        assert a.x + a.dx <= 400.01
        assert a.y + a.dy <= 200.01
        assert a.z + a.dz <= 200.01
        for j in range(i + 1, len(boxes)):
            b = boxes[j]
            overlap = (
                a.x < b.x + b.dx - 1e-4
                and a.x + a.dx > b.x + 1e-4
                and a.y < b.y + b.dy - 1e-4
                and a.y + a.dy > b.y + 1e-4
                and a.z < b.z + b.dz - 1e-4
                and a.z + a.dz > b.z + 1e-4
            )
            assert not overlap


def test_binpacking_rejects_overweight_with_suggestion():
    req = BinPackingRequest(
        vehiculo=VehiculoBinInput(
            id=1, largo_caja_cm=300, ancho_caja_cm=180, alto_caja_cm=180, carga_util_maxima_kg=100
        ),
        items=[
            ItemBinInput(
                pedido_id=10, articulo_id="PAPEL", orden_visita=1, urgencia="BAJA",
                ancho_cm=40, profundidad_cm=30, alto_cm=25, peso_kg=25, cantidad=6
            )
        ],
    )
    res = solve_bin_packing_3d(req)
    assert res.aprobado is False
    assert res.excedente_peso_pct == 50.0
    assert res.sugerencia is not None
    assert 10 in res.pedidos_sugeridos_desmarcar
