import time
from dataclasses import dataclass
from typing import List, Tuple

from app.schemas import (
    BinPackingRequest,
    BinPackingResponse,
    BultoRechazado,
    BultoUbicado,
    DistribucionEjes,
)

EPS = 1e-6


@dataclass
class _PlacedBox:
    x: float
    y: float
    z: float
    dx: float
    dy: float
    dz: float


@dataclass
class _UnitItem:
    pedido_id: int
    articulo_id: str
    articulo_nombre: str
    orden_visita: int
    urgencia: str
    ancho_cm: float
    profundidad_cm: float
    alto_cm: float
    peso_kg: float
    indice: int

    @property
    def volumen_cm3(self) -> float:
        return self.ancho_cm * self.profundidad_cm * self.alto_cm


def _overlaps(a: _PlacedBox, b: _PlacedBox) -> bool:
    return (
        a.x < b.x + b.dx - EPS
        and a.x + a.dx > b.x + EPS
        and a.y < b.y + b.dy - EPS
        and a.y + a.dy > b.y + EPS
        and a.z < b.z + b.dz - EPS
        and a.z + a.dz > b.z + EPS
    )


def _has_support(candidate: _PlacedBox, placed: List[_PlacedBox]) -> bool:
    """Verifica que el bulto apoye en el piso (z=0) o al menos un 60% sobre cajas inferiores."""
    if candidate.z <= EPS:
        return True
    base_area = candidate.dx * candidate.dy
    supported_area = 0.0
    for box in placed:
        if abs((box.z + box.dz) - candidate.z) <= 0.5:
            ix = max(0.0, min(candidate.x + candidate.dx, box.x + box.dx) - max(candidate.x, box.x))
            iy = max(0.0, min(candidate.y + candidate.dy, box.y + box.dy) - max(candidate.y, box.y))
            supported_area += ix * iy
    return supported_area >= base_area * 0.60


def _rotations(w: float, d: float, h: float) -> List[Tuple[float, float, float, str]]:
    """Las 6 orientaciones ortogonales posibles (evitando duplicados en cubos/prismas simétricos)."""
    raw = [
        (w, d, h, "XYZ"),
        (d, w, h, "YXZ"),
        (w, h, d, "XZY"),
        (h, w, d, "ZXY"),
        (d, h, w, "YZX"),
        (h, d, w, "ZYX"),
    ]
    seen = set()
    result = []
    for dx, dy, dz, label in raw:
        key = (round(dx, 2), round(dy, 2), round(dz, 2))
        if key not in seen:
            seen.add(key)
            result.append((dx, dy, dz, label))
    return result


def solve_bin_packing_3d(req: BinPackingRequest) -> BinPackingResponse:
    """
    Motor heurístico 3D Bin Packing: First Fit Decreasing (FFD) con Puntos Extremos,
    6 rotaciones ortogonales, verificación de soporte físico, control de carga útil (kg)
    y orden de estiba LIFO (última parada al fondo x=0, primera parada cerca de la puerta).
    """
    t0 = time.perf_counter()

    L = req.vehiculo.largo_caja_cm
    W = req.vehiculo.ancho_caja_cm
    H = req.vehiculo.alto_caja_cm
    max_kg = req.vehiculo.carga_util_maxima_kg
    max_vol_m3 = (L * W * H) / 1_000_000.0

    # Expandir cantidades unitarias y calcular totales brutos (validación preventiva C-03)
    units: List[_UnitItem] = []
    total_peso_bruto = 0.0
    total_vol_bruto_cm3 = 0.0
    pedido_urgencia = {}

    for item in req.items:
        pedido_urgencia[item.pedido_id] = item.urgencia
        nombre = item.articulo_nombre or item.articulo_id
        for idx in range(1, item.cantidad + 1):
            u = _UnitItem(
                pedido_id=item.pedido_id,
                articulo_id=item.articulo_id,
                articulo_nombre=nombre,
                orden_visita=item.orden_visita,
                urgencia=item.urgencia,
                ancho_cm=item.ancho_cm,
                profundidad_cm=item.profundidad_cm,
                alto_cm=item.alto_cm,
                peso_kg=item.peso_kg,
                indice=idx,
            )
            units.append(u)
            total_peso_bruto += item.peso_kg
            total_vol_bruto_cm3 += u.volumen_cm3

    total_vol_bruto_m3 = total_vol_bruto_cm3 / 1_000_000.0
    pct_peso_bruto = (total_peso_bruto / max_kg) * 100.0
    pct_vol_bruto = (total_vol_bruto_m3 / max_vol_m3) * 100.0
    alerta_preventiva_90 = pct_peso_bruto >= 90.0 or pct_vol_bruto >= 90.0

    # Ordenamiento FFD: si LIFO está activo, primero van los bultos de la última parada
    # (orden_visita descendente -> fondo del camión x=0), y dentro de cada parada por volumen descendente.
    if req.respetar_orden_lifo:
        units.sort(key=lambda u: (-u.orden_visita, -u.volumen_cm3, -u.peso_kg))
    else:
        units.sort(key=lambda u: (-u.volumen_cm3, -u.peso_kg))

    placed: List[_PlacedBox] = []
    ubicados: List[BultoUbicado] = []
    rechazados: List[BultoRechazado] = []
    peso_acumulado = 0.0
    vol_acumulado_cm3 = 0.0

    # Puntos extremos candidatos (x = largo desde el fondo hacia la puerta, y = ancho, z = altura)
    extreme_points: List[Tuple[float, float, float]] = [(0.0, 0.0, 0.0)]

    for u in units:
        if peso_acumulado + u.peso_kg > max_kg + EPS:
            rechazados.append(
                BultoRechazado(
                    pedido_id=u.pedido_id,
                    articulo_id=u.articulo_id,
                    articulo_nombre=u.articulo_nombre,
                    motivo="Excede la carga útil máxima del vehículo (kg).",
                )
            )
            continue

        # Priorizamos fondo del camión (x menor), luego piso (z menor), luego lateral (y menor)
        extreme_points.sort(key=lambda p: (round(p[0], 1), round(p[2], 1), round(p[1], 1)))

        best_choice = None
        for px, py, pz in extreme_points:
            for dx, dy, dz, rot_label in _rotations(u.ancho_cm, u.profundidad_cm, u.alto_cm):
                if px + dx > L + EPS or py + dy > W + EPS or pz + dz > H + EPS:
                    continue
                cand = _PlacedBox(px, py, pz, dx, dy, dz)
                if any(_overlaps(cand, b) for b in placed):
                    continue
                if not _has_support(cand, placed):
                    continue
                best_choice = (cand, rot_label)
                break
            if best_choice is not None:
                break

        if best_choice is None:
            rechazados.append(
                BultoRechazado(
                    pedido_id=u.pedido_id,
                    articulo_id=u.articulo_id,
                    articulo_nombre=u.articulo_nombre,
                    motivo="No existe espacio tridimensional disponible sin solapamiento.",
                )
            )
            continue

        box, rot_label = best_choice
        placed.append(box)
        peso_acumulado += u.peso_kg
        vol_acumulado_cm3 += u.volumen_cm3

        ubicados.append(
            BultoUbicado(
                pedido_id=u.pedido_id,
                articulo_id=u.articulo_id,
                articulo_nombre=u.articulo_nombre,
                orden_visita=u.orden_visita,
                indice=u.indice,
                x=round(box.x, 2),
                y=round(box.y, 2),
                z=round(box.z, 2),
                dx=round(box.dx, 2),
                dy=round(box.dy, 2),
                dz=round(box.dz, 2),
                peso_kg=round(u.peso_kg, 3),
                rotacion=rot_label,
            )
        )

        # Agregamos nuevos puntos extremos generados por la caja colocada
        new_pts = [
            (box.x + box.dx, box.y, box.z),
            (box.x, box.y + box.dy, box.z),
            (box.x, box.y, box.z + box.dz),
        ]
        for nx, ny, nz in new_pts:
            if nx < L - EPS and ny < W - EPS and nz < H - EPS:
                rounded = (round(nx, 2), round(ny, 2), round(nz, 2))
                if rounded not in extreme_points:
                    extreme_points.append(rounded)

        # Mantenemos acotada la lista de puntos extremos para asegurar RNF-01 (< 3s)
        if len(extreme_points) > 250:
            extreme_points = extreme_points[:250]

    aprobado = len(rechazados) == 0 and total_peso_bruto <= max_kg + EPS
    excedente_peso_pct = round(max(0.0, ((total_peso_bruto - max_kg) / max_kg) * 100.0), 2)
    excedente_vol_pct = round(max(0.0, ((total_vol_bruto_m3 - max_vol_m3) / max_vol_m3) * 100.0), 2)

    sugerencia = None
    pedidos_desmarcar: List[int] = []
    if not aprobado:
        # Sugerimos desmarcar pedidos de menor urgencia (Contingencia C-03)
        urg_rank = {"BAJA": 0, "MEDIA": 1, "ALTA": 2}
        pedidos_ordenados = sorted(pedido_urgencia.keys(), key=lambda pid: urg_rank[pedido_urgencia[pid]])
        pedidos_rechazados = sorted({r.pedido_id for r in rechazados}, key=lambda pid: urg_rank[pedido_urgencia[pid]])
        pedidos_desmarcar = pedidos_rechazados[:2] if pedidos_rechazados else pedidos_ordenados[:1]
        motivos = []
        if excedente_peso_pct > 0:
            motivos.append(f"sobrepeso del {excedente_peso_pct}%")
        if excedente_vol_pct > 0 or len(rechazados) > 0:
            motivos.append(f"{len(rechazados)} bulto(s) sin espacio geométrico")
        sugerencia = (
            f"Carga rechazada ({', '.join(motivos)}). Seleccione un vehículo de mayor capacidad "
            f"(>= {total_peso_bruto:.1f} kg y >= {total_vol_bruto_m3:.2f} m³) o desmarque los pedidos "
            f"de menor urgencia: {', '.join(f'#{p}' for p in pedidos_desmarcar)}."
        )

    vol_ubicado_m3 = vol_acumulado_cm3 / 1_000_000.0
    elapsed_ms = int((time.perf_counter() - t0) * 1000)

    # Cálculo físico de Centro de Gravedad (CoG) y reparto de carga entre Eje Delantero (x=0) y Trasero (x=L)
    distribucion_ejes = None
    if ubicados and peso_acumulado > 0:
        cog_x = sum((b.x + b.dx / 2.0) * b.peso_kg for b in ubicados) / peso_acumulado
        cog_y = sum((b.y + b.dy / 2.0) * b.peso_kg for b in ubicados) / peso_acumulado
        cog_z = sum((b.z + b.dz / 2.0) * b.peso_kg for b in ubicados) / peso_acumulado
        # Por equilibrio estático de momentos respecto al eje delantero (x=0):
        # F_trasero = W * (cog_x / L), F_delantero = W - F_trasero
        ratio_trasero = min(1.0, max(0.0, cog_x / L))
        peso_trasero = peso_acumulado * ratio_trasero
        peso_delantero = peso_acumulado - peso_trasero
        desbalance = abs(peso_delantero - peso_trasero) / peso_acumulado * 100.0
        distribucion_ejes = DistribucionEjes(
            cog_x_cm=round(cog_x, 1),
            cog_y_cm=round(cog_y, 1),
            cog_z_cm=round(cog_z, 1),
            peso_eje_delantero_kg=round(peso_delantero, 1),
            peso_eje_trasero_kg=round(peso_trasero, 1),
            desbalance_pct=round(desbalance, 1),
        )

    return BinPackingResponse(
        aprobado=aprobado,
        alerta_preventiva_90=alerta_preventiva_90,
        peso_total_kg=round(total_peso_bruto, 2),
        peso_maximo_kg=round(max_kg, 2),
        porcentaje_ocupacion_peso=round(min(999.9, pct_peso_bruto), 2),
        volumen_ocupado_m3=round(vol_ubicado_m3 if aprobado else total_vol_bruto_m3, 4),
        volumen_maximo_m3=round(max_vol_m3, 4),
        porcentaje_ocupacion_volumen=round(min(999.9, (vol_ubicado_m3 / max_vol_m3) * 100.0), 2),
        excedente_peso_pct=excedente_peso_pct,
        excedente_volumen_pct=excedente_vol_pct,
        total_bultos=len(units),
        distribucion_ejes=distribucion_ejes,
        bultos_ubicados=ubicados,
        bultos_rechazados=rechazados,
        sugerencia=sugerencia,
        pedidos_sugeridos_desmarcar=pedidos_desmarcar,
        tiempo_procesamiento_ms=elapsed_ms,
    )
