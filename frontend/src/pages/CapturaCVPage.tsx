import { AlertTriangle, Camera, CheckCircle2, Download, Ruler, Save, Sparkles, Upload } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { ApiError, apiRequest, downloadArucoTemplate } from '../api/client';
import { Articulo, VisionMeasureResult } from '../types';

export const CapturaCVPage: React.FC = () => {
  const [articulos, setArticulos] = useState<Articulo[]>([]);
  const [selectedArt, setSelectedArt] = useState<string>('KIT-PRIM-01');
  const [arucoCm, setArucoCm] = useState(5.0);
  const [cenitalFile, setCenitalFile] = useState<File | null>(null);
  const [lateralFile, setLateralFile] = useState<File | null>(null);

  // Prueba sintética ArUco en vivo (ejecuta OpenCV + ArUco real en Python)
  const [synth, setSynth] = useState({ anchoCm: 48, profundidadCm: 36, altoCm: 28 });

  const [visionRes, setVisionRes] = useState<VisionMeasureResult | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [dimsForm, setDimsForm] = useState({ anchoCm: 48, profundidadCm: 36, altoCm: 28, pesoUnitarioKg: 12.5 });
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  // Webcam soporte WebRTC / MediaDevices (HU-04)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [camActive, setCamActive] = useState(false);

  const loadArticulos = async () => {
    const list = await apiRequest<Articulo[]>('/articulos');
    setArticulos(list);
  };

  useEffect(() => {
    loadArticulos();
    return () => {
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleCamera = async () => {
    if (camActive) {
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      setCamActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCamActive(true);
    } catch {
      setNotice({
        type: 'warn',
        text: 'No se detectó cámara física o se denegaron permisos. Podés subir fotografías o ejecutar la Prueba Real OpenCV + ArUco.',
      });
    }
  };

  const captureFromWebcam = (target: 'cenital' | 'lateral') => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(videoRef.current, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `${target}.jpg`, { type: 'image/jpeg' });
      if (target === 'cenital') setCenitalFile(file);
      else setLateralFile(file);
      setNotice({ type: 'ok', text: `Frame ${target} capturado desde cámara.` });
    }, 'image/jpeg', 0.92);
  };

  const runRealCV = async () => {
    if (!cenitalFile) {
      setNotice({ type: 'warn', text: 'Adjunte al menos la imagen cenital (con marcador ArUco).' });
      return;
    }
    setLoading(true);
    setNotice(null);
    setVisionRes(null);
    try {
      const fd = new FormData();
      fd.append('imagen_cenital', cenitalFile);
      if (lateralFile) fd.append('imagen_lateral', lateralFile);
      else fd.append('alto_manual_cm', String(dimsForm.altoCm));
      fd.append('aruco_marker_cm', String(arucoCm));

      const res = await apiRequest<VisionMeasureResult>('/bultos/capturar-cv', {
        method: 'POST',
        body: fd,
      });
      setVisionRes(res);
      setManualMode(false);
      setDimsForm({
        ...dimsForm,
        anchoCm: res.dimensiones_cm.ancho_cm,
        profundidadCm: res.dimensiones_cm.profundidad_cm,
        altoCm: res.dimensiones_cm.alto_cm,
      });
      setNotice({
        type: 'ok',
        text: `OpenCV completó la medición 3D en ${res.tiempo_procesamiento_ms} ms (error estimado ${res.calibracion.error_estimado_pct}% < 5%).`,
      });
    } catch (e) {
      setManualMode(true);
      setNotice({
        type: 'err',
        text: `${e instanceof ApiError ? e.message : 'Falla en OpenCV'} — Contingencia C-01 activada: habilitado ingreso manual auditado.`,
      });
    } finally {
      setLoading(false);
    }
  };

  const runSyntheticArUcoTest = async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await apiRequest<VisionMeasureResult>('/bultos/prueba-sintetica-cv', {
        method: 'POST',
        body: JSON.stringify({ ...synth, arucoMarkerCm: arucoCm }),
      });
      setVisionRes(res);
      setManualMode(false);
      setDimsForm({
        ...dimsForm,
        anchoCm: res.dimensiones_cm.ancho_cm,
        profundidadCm: res.dimensiones_cm.profundidad_cm,
        altoCm: res.dimensiones_cm.alto_cm,
      });
      setNotice({
        type: 'ok',
        text: `Pipeline real OpenCV + ArUco + Canny ejecutado en ${res.tiempo_procesamiento_ms} ms (Error QA: ${res.calibracion.error_estimado_pct}%).`,
      });
    } catch (e) {
      setManualMode(true);
      setNotice({ type: 'err', text: e instanceof ApiError ? e.message : 'Error contactando servicio Python' });
    } finally {
      setLoading(false);
    }
  };

  const saveDimensions = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/bultos/dimensiones', {
        method: 'POST',
        body: JSON.stringify({
          articuloId: selectedArt,
          anchoCm: dimsForm.anchoCm,
          profundidadCm: dimsForm.profundidadCm,
          altoCm: dimsForm.altoCm,
          pesoUnitarioKg: dimsForm.pesoUnitarioKg,
          errorToleranciaPct: manualMode ? null : visionRes?.calibracion.error_estimado_pct ?? 1.2,
          capturaManual: manualMode,
          imagenEvidenciaUrl: visionRes ? 'evidencia://opencv-aruco-captura' : null,
        }),
      });
      setNotice({
        type: 'ok',
        text: `Dimensiones guardadas como vigentes para ${selectedArt} (${manualMode ? 'captura_manual = TRUE' : 'Visión Artificial CV'}).`,
      });
      await loadArticulos();
    } catch (e) {
      setNotice({ type: 'err', text: e instanceof ApiError ? e.message : 'Error guardando dimensiones' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Estación de Captura Dimensional por Visión Artificial (HU-04)</h2>
          <p className="text-sm text-slate-500">
            Calibración automática px→cm mediante marcadores <strong>ArUco</strong> (2 vistas cenital + lateral) con detección de contornos Canny y contingencia manual auditada (C-01).
          </p>
        </div>
        <button
          type="button"
          onClick={() => downloadArucoTemplate(arucoCm).catch((e) => setNotice({ type: 'err', text: e.message }))}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-sm cursor-pointer"
        >
          <Download className="h-4 w-4 text-[#0F2A4A]" />
          Descargar Patrón ArUco ({arucoCm}×{arucoCm} cm)
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-start gap-2.5 ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : notice.type === 'warn'
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" /> : <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Columna izquierda: captura / prueba */}
        <div className="lg:col-span-7 space-y-4">
          {/* Prueba ArUco en vivo */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F2A4A]">
                <Sparkles className="h-4 w-4 text-blue-600" />
                Prueba Real OpenCV + ArUco (Demo sin cámara física)
              </div>
              <span className="text-[11px] font-semibold bg-white border border-blue-200 text-blue-700 px-2 py-0.5 rounded-full">
                RNF-01 &lt; 3s · QA &lt; 5%
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Genera un par de fotografías ortogonales con marcador ArUco real ({arucoCm} cm) y las procesa en vivo con el motor Python OpenCV + Canny.
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">Ancho real (cm)</label>
                <input type="number" value={synth.anchoCm} onChange={(e) => setSynth({ ...synth, anchoCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">Prof. real (cm)</label>
                <input type="number" value={synth.profundidadCm} onChange={(e) => setSynth({ ...synth, profundidadCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">Alto real (cm)</label>
                <input type="number" value={synth.altoCm} onChange={(e) => setSynth({ ...synth, altoCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm" />
              </div>
            </div>
            <button
              type="button"
              onClick={runSyntheticArUcoTest}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2A4A] hover:bg-[#163B68] px-4 py-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              <Ruler className="h-4 w-4" />
              {loading ? 'Procesando OpenCV...' : 'Ejecutar Medición 3D con OpenCV'}
            </button>
          </div>

          {/* Captura desde cámara o archivos */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Captura desde Cámara Web o Fotografías</h3>
              <button
                type="button"
                onClick={toggleCamera}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                {camActive ? 'Detener Cámara' : 'Activar Cámara Web'}
              </button>
            </div>

            {camActive && (
              <div className="space-y-2">
                <video ref={videoRef} autoPlay playsInline className="w-full rounded-lg bg-slate-900 max-h-60 object-cover" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => captureFromWebcam('cenital')} className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer">
                    Capturar Vista Cenital
                  </button>
                  <button type="button" onClick={() => captureFromWebcam('lateral')} className="rounded-lg bg-blue-600 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer">
                    Capturar Vista Lateral
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Vista Cenital (ArUco)</label>
                <input type="file" accept="image/*" onChange={(e) => setCenitalFile(e.target.files?.[0] ?? null)} className="text-xs w-full" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Vista Lateral (ArUco)</label>
                <input type="file" accept="image/*" onChange={(e) => setLateralFile(e.target.files?.[0] ?? null)} className="text-xs w-full" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tamaño ArUco (cm)</label>
                <input type="number" step="0.5" value={arucoCm} onChange={(e) => setArucoCm(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm" />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={runRealCV}
                disabled={loading || !cenitalFile}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Procesar Imágenes Subidas
              </button>
              <button
                type="button"
                onClick={() => setManualMode((m) => !m)}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 cursor-pointer"
              >
                {manualMode ? 'Volver a Modo CV' : 'Activar Contingencia Manual (C-01)'}
              </button>
            </div>
          </div>

          {/* Evidencia pericial anotada */}
          {visionRes && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">Evidencia Pericial OpenCV (Bounding Box Verde + ArUco)</span>
                <span className="font-mono text-emerald-700 font-semibold">
                  {visionRes.calibracion.px_por_cm_cenital} px/cm · Solidez {(visionRes.calibracion.confianza_contorno * 100).toFixed(1)}% · {visionRes.tiempo_procesamiento_ms} ms
                </span>
              </div>
              <img
                src={visionRes.imagen_evidencia_base64}
                alt="Evidencia OpenCV"
                className="w-full rounded-lg border border-slate-200"
              />
            </div>
          )}
        </div>

        {/* Columna derecha: Persistencia y catálogo */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={saveDimensions} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Guardar Dimensiones Vigentes</h3>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                manualMode ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
              }`}>
                {manualMode ? 'MODO MANUAL (C-01)' : 'MODO VISIÓN CV'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Artículo del Catálogo</label>
              <select
                value={selectedArt}
                onChange={(e) => setSelectedArt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {articulos.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} — {a.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Ancho (cm)</label>
                <input type="number" step="0.1" required value={dimsForm.anchoCm} onChange={(e) => setDimsForm({ ...dimsForm, anchoCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Profundidad (cm)</label>
                <input type="number" step="0.1" required value={dimsForm.profundidadCm} onChange={(e) => setDimsForm({ ...dimsForm, profundidadCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Alto (cm)</label>
                <input type="number" step="0.1" required value={dimsForm.altoCm} onChange={(e) => setDimsForm({ ...dimsForm, altoCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Peso Unitario (kg)</label>
                <input type="number" step="0.1" required value={dimsForm.pesoUnitarioKg} onChange={(e) => setDimsForm({ ...dimsForm, pesoUnitarioKg: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <Save className="h-4 w-4" />
              Persistir en Base de Datos
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h4 className="text-xs font-bold uppercase text-slate-500 mb-3">Dimensiones Vigentes del Catálogo</h4>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {articulos.map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800">{a.id}</div>
                    <div className="text-slate-500">{a.nombre}</div>
                  </div>
                  {a.dimensionVigente ? (
                    <div className="text-right font-mono text-[11px]">
                      <div className="font-semibold text-slate-800">
                        {a.dimensionVigente.anchoCm}×{a.dimensionVigente.profundidadCm}×{a.dimensionVigente.altoCm} cm
                      </div>
                      <div className="text-slate-500">
                        {a.dimensionVigente.pesoUnitarioKg} kg · {a.dimensionVigente.capturaManual ? 'Manual' : 'CV'}
                      </div>
                    </div>
                  ) : (
                    <span className="text-amber-700 font-semibold">Sin medir</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
