import cv2
import numpy as np
import pytest

from app.vision.measurer import (
    VisionMeasurementError,
    generate_synthetic_box_pair,
    measure_box_3d,
)


def test_vision_3d_precision_and_rnf01():
    real_ancho, real_prof, real_alto = 45.0, 30.0, 22.0
    cenital, lateral = generate_synthetic_box_pair(real_ancho, real_prof, real_alto, aruco_marker_cm=5.0)
    res = measure_box_3d(cenital, lateral, aruco_marker_cm=5.0)

    assert res["ok"] is True
    assert res["tiempo_procesamiento_ms"] < 3000  # RNF-01
    assert res["calibracion"]["aruco_detectado_cenital"] is True
    assert res["calibracion"]["aruco_detectado_lateral"] is True
    assert res["calibracion"]["error_estimado_pct"] < 5.0  # RNF-02

    dims = res["dimensiones_cm"]
    err_w = abs(dims["ancho_cm"] - real_ancho) / real_ancho * 100
    err_d = abs(dims["profundidad_cm"] - real_prof) / real_prof * 100
    err_h = abs(dims["alto_cm"] - real_alto) / real_alto * 100
    assert err_w < 5.0
    assert err_d < 5.0
    assert err_h < 5.0


def test_vision_fails_cleanly_without_aruco_for_contingency_c01():
    blank = np.full((300, 400, 3), 120, dtype=np.uint8)
    _, buf = cv2.imencode(".png", blank)
    with pytest.raises(VisionMeasurementError) as exc:
        measure_box_3d(buf.tobytes(), None, aruco_marker_cm=5.0, alto_manual_cm=20.0)
    assert exc.value.codigo == "MEDICION_NO_CONFIABLE"
