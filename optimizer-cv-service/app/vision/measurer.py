import base64
import time
from typing import Optional, Tuple

import cv2
import numpy as np


class VisionMeasurementError(Exception):
    """Error controlado cuando la imagen no cumple los criterios de calidad (Contingencia C-01)."""

    def __init__(self, mensaje: str, codigo: str = "MEDICION_NO_CONFIABLE"):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.codigo = codigo


def _decode_image(image_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise VisionMeasurementError("No se pudo decodificar la imagen enviada.")
    return img


def _detect_aruco_scale(
    img: np.ndarray, aruco_marker_cm: float
) -> Tuple[float, np.ndarray, bool]:
    """
    Detecta un marcador ArUco (DICT_4X4_50) en la imagen para calcular la escala
    real pixeles/cm sin depender de calibraciones focales rígidas.
    """
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    parameters = cv2.aruco.DetectorParameters()
    detector = cv2.aruco.ArucoDetector(aruco_dict, parameters)
    corners, ids, _ = detector.detectMarkers(gray)

    if ids is None or len(corners) == 0:
        return 0.0, np.array([]), False

    # Tomamos el primer marcador detectado y promediamos sus 4 lados en píxeles
    pts = corners[0][0]
    side_lengths = [
        np.linalg.norm(pts[0] - pts[1]),
        np.linalg.norm(pts[1] - pts[2]),
        np.linalg.norm(pts[2] - pts[3]),
        np.linalg.norm(pts[3] - pts[0]),
    ]
    avg_side_px = float(np.mean(side_lengths))
    px_per_cm = avg_side_px / aruco_marker_cm
    return px_per_cm, pts, True


def _measure_single_view(
    img: np.ndarray,
    aruco_marker_cm: float,
    vista_label: str,
) -> Tuple[float, float, float, float, bool, np.ndarray]:
    """
    Mide un objeto rectangular en una vista 2D usando ArUco + Filtro Gaussiano + Canny.
    Devuelve: (dim_mayor_cm, dim_menor_cm, px_por_cm, confianza, aruco_ok, imagen_anotada)
    """
    px_per_cm, aruco_pts, aruco_ok = _detect_aruco_scale(img, aruco_marker_cm)
    if not aruco_ok or px_per_cm <= 0:
        raise VisionMeasurementError(
            f"No se detectó el marcador ArUco de referencia en la vista {vista_label}. "
            "Verifique iluminación o active el ingreso manual (Contingencia C-01)."
        )

    annotated = img.copy()

    # Ocultamos el marcador ArUco en una copia de trabajo para no confundirlo con la caja
    work = img.copy()
    x_min = max(0, int(np.min(aruco_pts[:, 0])) - 12)
    y_min = max(0, int(np.min(aruco_pts[:, 1])) - 12)
    x_max = min(img.shape[1], int(np.max(aruco_pts[:, 0])) + 12)
    y_max = min(img.shape[0], int(np.max(aruco_pts[:, 1])) + 12)

    # Rellenamos la zona del ArUco con el color mediano de los bordes de la imagen (fondo)
    border_pixels = np.concatenate([img[0, :], img[-1, :], img[:, 0], img[:, -1]], axis=0)
    bg_color = tuple(int(c) for c in np.median(border_pixels, axis=0))
    cv2.rectangle(work, (x_min, y_min), (x_max, y_max), bg_color, thickness=-1)

    # Pipeline clásico documentado en la tesis: Escala de grises -> Gaussiano -> Canny -> Contornos
    gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 40, 140)
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
    closed = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel, iterations=1)

    contours, _ = cv2.findContours(closed, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        raise VisionMeasurementError(
            f"No se detectaron bordes cerrados en la vista {vista_label}. "
            "Reubique el objeto hacia la zona iluminada o ingrese las dimensiones manualmente."
        )

    # Filtramos el contorno de mayor área que tenga forma razonablemente rectangular
    img_area = float(img.shape[0] * img.shape[1])
    best_contour = None
    best_area = 0.0
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if area > img_area * 0.015 and area < img_area * 0.90 and area > best_area:
            best_area = area
            best_contour = cnt

    if best_contour is None:
        raise VisionMeasurementError(
            f"No se pudo aislar un bulto rectangular confiable en la vista {vista_label}."
        )

    rect = cv2.minAreaRect(best_contour)
    (cx, cy), (w_px, h_px), _angle = rect
    box = cv2.boxPoints(rect).astype(np.int32)
    rect_area = float(w_px * h_px)

    if rect_area <= 0:
        raise VisionMeasurementError(f"Área nula detectada en la vista {vista_label}.")

    # Confianza geométrica: qué tan bien llena el contorno detectado su bounding box mínimo
    solidity = min(1.0, best_area / rect_area)
    if solidity < 0.70:
        raise VisionMeasurementError(
            f"Contorno irregular o difuso (solidez {solidity:.2f}) en vista {vista_label}. "
            "Ajuste el contraste o utilice ingreso manual."
        )

    dim1_cm = round(max(w_px, h_px) / px_per_cm, 2)
    dim2_cm = round(min(w_px, h_px) / px_per_cm, 2)

    # Dibujamos ArUco (azul) y Bounding Box verde intenso del bulto (HU-04 CA-2)
    cv2.polylines(annotated, [aruco_pts.astype(np.int32)], True, (255, 140, 0), 2)
    cv2.drawContours(annotated, [box], 0, (0, 230, 80), 3)
    cv2.putText(
        annotated,
        f"{vista_label}: {dim1_cm:.1f} x {dim2_cm:.1f} cm",
        (max(12, int(cx) - 110), max(28, int(cy))),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.65,
        (0, 230, 80),
        2,
        cv2.LINE_AA,
    )
    cv2.putText(
        annotated,
        f"ArUco {aruco_marker_cm:.1f}cm ({px_per_cm:.1f} px/cm)",
        (x_min, max(20, y_min - 8)),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.5,
        (255, 140, 0),
        1,
        cv2.LINE_AA,
    )

    return dim1_cm, dim2_cm, px_per_cm, solidity, aruco_ok, annotated


def measure_box_3d(
    cenital_bytes: bytes,
    lateral_bytes: Optional[bytes],
    aruco_marker_cm: float = 5.0,
    alto_manual_cm: Optional[float] = None,
) -> dict:
    """
    Procesa la vista cenital (ancho x profundidad) y la vista lateral (alto)
    para obtener las 3 dimensiones físicas reales del bulto en centímetros.
    """
    t0 = time.perf_counter()

    img_cenital = _decode_image(cenital_bytes)
    ancho_cm, profundidad_cm, px_cenital, conf_cenital, aruco_cenital, ann_cenital = (
        _measure_single_view(img_cenital, aruco_marker_cm, "CENITAL")
    )

    px_lateral: Optional[float] = None
    aruco_lateral = False
    conf_total = conf_cenital
    evidence_img = ann_cenital

    if lateral_bytes:
        img_lateral = _decode_image(lateral_bytes)
        lat_d1, lat_d2, px_lat, conf_lat, aruco_lat, ann_lateral = _measure_single_view(
            img_lateral, aruco_marker_cm, "LATERAL"
        )
        # De las 2 dimensiones de la vista lateral, una coincide con ancho o profundidad;
        # la otra corresponde al ALTO físico de la caja.
        diff_d1 = min(abs(lat_d1 - ancho_cm), abs(lat_d1 - profundidad_cm))
        diff_d2 = min(abs(lat_d2 - ancho_cm), abs(lat_d2 - profundidad_cm))
        alto_cm = lat_d2 if diff_d1 <= diff_d2 else lat_d1
        px_lateral = round(px_lat, 2)
        aruco_lateral = aruco_lat
        conf_total = round((conf_cenital + conf_lat) / 2.0, 3)

        # Combinamos ambas vistas lado a lado para guardar una sola imagen de evidencia pericial
        target_h = min(ann_cenital.shape[0], ann_lateral.shape[0], 480)
        c_res = cv2.resize(
            ann_cenital, (int(ann_cenital.shape[1] * target_h / ann_cenital.shape[0]), target_h)
        )
        l_res = cv2.resize(
            ann_lateral, (int(ann_lateral.shape[1] * target_h / ann_lateral.shape[0]), target_h)
        )
        evidence_img = np.hstack([c_res, l_res])
    elif alto_manual_cm is not None and alto_manual_cm > 0:
        alto_cm = round(float(alto_manual_cm), 2)
    else:
        raise VisionMeasurementError(
            "Se requiere una vista lateral con ArUco o ingresar la altura manual para obtener las 3 dimensiones."
        )

    # Estimación conservadora de incertidumbre a partir de solidez de contorno y resolución px/cm
    error_estimado_pct = round(max(0.4, (1.0 - conf_total) * 12.0 + (2.0 / max(px_cenital, 1.0))), 2)
    if error_estimado_pct >= 5.0:
        raise VisionMeasurementError(
            f"Margen de error estimado ({error_estimado_pct}%) supera el umbral QA del 5%."
        )

    ok_enc, buffer = cv2.imencode(".jpg", evidence_img, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
    if not ok_enc:
        raise VisionMeasurementError("No se pudo codificar la imagen de evidencia.")
    b64 = base64.b64encode(buffer.tobytes()).decode("ascii")

    elapsed_ms = int((time.perf_counter() - t0) * 1000)

    return {
        "ok": True,
        "dimensiones_cm": {
            "ancho_cm": round(ancho_cm, 2),
            "profundidad_cm": round(profundidad_cm, 2),
            "alto_cm": round(alto_cm, 2),
        },
        "calibracion": {
            "aruco_detectado_cenital": aruco_cenital,
            "aruco_detectado_lateral": aruco_lateral,
            "px_por_cm_cenital": round(px_cenital, 2),
            "px_por_cm_lateral": px_lateral,
            "confianza_contorno": round(conf_total, 3),
            "error_estimado_pct": error_estimado_pct,
        },
        "tiempo_procesamiento_ms": elapsed_ms,
        "imagen_evidencia_base64": f"data:image/jpeg;base64,{b64}",
    }


def _render_synthetic_view(
    obj_w_cm: float,
    obj_h_cm: float,
    aruco_marker_cm: float,
    px_per_cm: float = 8.0,
    angle_deg: float = 0.0,
) -> bytes:
    """
    Genera una fotografía sintética realista de una mesa azul mate con un marcador ArUco real
    y una caja de cartón con dimensiones físicas exactas (para pruebas automatizadas y demo en vivo).
    """
    aruco_px = int(round(aruco_marker_cm * px_per_cm))
    box_w_px = int(round(obj_w_cm * px_per_cm))
    box_h_px = int(round(obj_h_cm * px_per_cm))

    canvas_w = max(640, box_w_px + aruco_px + 220)
    canvas_h = max(480, box_h_px + 200)

    # Fondo azul pizarra mate (mesa de captura del depósito)
    img = np.full((canvas_h, canvas_w, 3), (72, 54, 42), dtype=np.uint8)

    # Dibujamos marcador ArUco real DICT_4X4_50 id=0 con borde blanco de margen
    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    marker = cv2.aruco.generateImageMarker(aruco_dict, 0, aruco_px)
    marker_bgr = cv2.cvtColor(marker, cv2.COLOR_GRAY2BGR)
    pad = 10
    mx, my = 36, 36
    cv2.rectangle(
        img,
        (mx - pad, my - pad),
        (mx + aruco_px + pad, my + aruco_px + pad),
        (248, 248, 248),
        -1,
    )
    img[my : my + aruco_px, mx : mx + aruco_px] = marker_bgr

    # Dibujamos la caja de cartón centrada en la zona derecha/central
    cx = (mx + aruco_px + 60 + canvas_w - 40) // 2
    cy = canvas_h // 2
    rect = ((float(cx), float(cy)), (float(box_w_px), float(box_h_px)), float(angle_deg))
    pts = cv2.boxPoints(rect).astype(np.int32)
    cv2.fillPoly(img, [pts], (125, 168, 210))  # tono cartón corrugado en BGR
    cv2.polylines(img, [pts], True, (80, 120, 165), 2)

    # Cinta adhesiva central para realismo visual (no afecta el contorno externo)
    mid_top = ((pts[0] + pts[1]) // 2).astype(int)
    mid_bot = ((pts[2] + pts[3]) // 2).astype(int)
    cv2.line(img, tuple(mid_top), tuple(mid_bot), (150, 190, 225), 4)

    _, buf = cv2.imencode(".png", img)
    return buf.tobytes()


def generate_synthetic_box_pair(
    ancho_cm: float,
    profundidad_cm: float,
    alto_cm: float,
    aruco_marker_cm: float = 5.0,
    angle_deg: float = 6.0,
) -> Tuple[bytes, bytes]:
    """Devuelve (cenital_png_bytes, lateral_png_bytes) con ArUco real."""
    cenital = _render_synthetic_view(ancho_cm, profundidad_cm, aruco_marker_cm, px_per_cm=8.0, angle_deg=angle_deg)
    lateral = _render_synthetic_view(ancho_cm, alto_cm, aruco_marker_cm, px_per_cm=8.0, angle_deg=0.0)
    return cenital, lateral


def generate_aruco_template_png(marker_id: int = 0, aruco_cm: float = 5.0) -> bytes:
    """
    Genera una lámina imprimible en alta resolución (300 DPI) con el marcador ArUco DICT_4X4_50
    y las instrucciones de calibración física para la estación de medición del depósito.
    """
    canvas = np.full((900, 760, 3), 255, dtype=np.uint8)
    cv2.rectangle(canvas, (24, 24), (736, 876), (15, 42, 74), 3)

    cv2.putText(
        canvas,
        "MINISTERIO DE EDUCACION - SAN JUAN",
        (105, 78),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.9,
        (15, 42, 74),
        2,
        cv2.LINE_AA,
    )
    cv2.putText(
        canvas,
        f"PATRON DE CALIBRACION ARUCO (DICT_4X4_50 | ID={marker_id} | {aruco_cm:.1f} x {aruco_cm:.1f} cm)",
        (55, 118),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.55,
        (51, 65, 85),
        1,
        cv2.LINE_AA,
    )

    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    marker_px = 460
    marker = cv2.aruco.generateImageMarker(aruco_dict, marker_id, marker_px)
    marker_bgr = cv2.cvtColor(marker, cv2.COLOR_GRAY2BGR)

    mx = (760 - marker_px) // 2
    my = 165
    canvas[my : my + marker_px, mx : mx + marker_px] = marker_bgr

    # Cotas visuales
    cv2.line(canvas, (mx, my + marker_px + 32), (mx + marker_px, my + marker_px + 32), (37, 99, 235), 2)
    cv2.putText(
        canvas,
        f"<----------- {aruco_cm:.1f} cm exactos al imprimir ----------->",
        (mx + 25, my + marker_px + 64),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.58,
        (37, 99, 235),
        2,
        cv2.LINE_AA,
    )
    cv2.putText(
        canvas,
        "Instrucciones: Imprimir a escala 100%, medir con regla el lado negro",
        (65, 755),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.55,
        (30, 41, 59),
        1,
        cv2.LINE_AA,
    )
    cv2.putText(
        canvas,
        "y pegar en la esquina de la mesa de captura sobre fondo mate contrastante.",
        (58, 785),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.55,
        (30, 41, 59),
        1,
        cv2.LINE_AA,
    )
    cv2.putText(
        canvas,
        "Sistema Inteligente de Optimizacion Logistica Escolar (HU-04)",
        (135, 838),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.52,
        (100, 116, 139),
        1,
        cv2.LINE_AA,
    )

    _, buf = cv2.imencode(".png", canvas)
    return buf.tobytes()
