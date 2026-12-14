import { Camera, Download, Edit3, Ruler, Save, Sparkles, Upload } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { ApiError, apiRequest, downloadArucoTemplate } from '../api/client';
import { AlertBanner, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { Articulo, VisionMeasureResult } from '../types';

type CaptureTab = 'demo' | 'camera' | 'manual';

export const CapturaCVPage: React.FC = () => {
  const [mode, setMode] = useState<CaptureTab>('demo');
  const [articulos, setArticulos] = useState<Articulo[]>([]);
  const [selectedArt, setSelectedArt] = useState<string>('KIT-PRIM-01');
  const [arucoCm, setArucoCm] = useState(5.0);
  const [cenitalFile, setCenitalFile] = useState<File | null>(null);
  const [lateralFile, setLateralFile] = useState<File | null>(null);

  const [synth, setSynth] = useState({ anchoCm: 48, profundidadCm: 36, altoCm: 28 });
  const [visionRes, setVisionRes] = useState<VisionMeasureResult | null>(null);
  const [dimsForm, setDimsForm] = useState({ anchoCm: 48, profundidadCm: 36, altoCm: 28, pesoUnitarioKg: 12.5 });
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [camActive, setCamActive] = useState(false);

  const loadArticulos = async () => {
    setArticulos(await apiRequest<Articulo[]>('/articulos'));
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
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCamActive(true);
    } catch {
      setNotice({
        type: 'warning',
        text: 'No se pudo acceder a la cámara. Podés subir fotos o usar la Demo ArUco.',
      });
    }
  };

  const captureFromWebcam = (target: 'cenital' | 'lateral') => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `${target}.jpg`, { type: 'image/jpeg' });
        if (target === 'cenital') setCenitalFile(file);
        else setLateralFile(file);
        setNotice({ type: 'success', text: `Foto ${target} lista para medir.` });
      },
      'image/jpeg',
      0.92
    );
  };

  const runRealCV = async () => {
    if (!cenitalFile) {
      setNotice({ type: 'warning', text: 'Tomá o subí al menos la foto cenital con el marcador ArUco.' });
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

      const res = await apiRequest<VisionMeasureResult>('/bultos/capturar-cv', { method: 'POST', body: fd });
      setVisionRes(res);
      setDimsForm({
        ...dimsForm,
        anchoCm: res.dimensiones_cm.ancho_cm,
        profundidadCm: res.dimensiones_cm.profundidad_cm,
        altoCm: res.dimensiones_cm.alto_cm,
      });
      setNotice({
        type: 'success',
        text: `Medición 3D lista en ${res.tiempo_procesamiento_ms} ms (error QA ${res.calibracion.error_estimado_pct}%).`,
      });
    } catch (e) {
      setMode('manual');
      setNotice({
        type: 'error',
        text: `${e instanceof ApiError ? e.message : 'Falla en cámara'} — Se activó el ingreso manual auditado (C-01).`,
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
      setDimsForm({
        ...dimsForm,
        anchoCm: res.dimensiones_cm.ancho_cm,
        profundidadCm: res.dimensiones_cm.profundidad_cm,
        altoCm: res.dimensiones_cm.alto_cm,
      });
      setNotice({
        type: 'success',
        text: `OpenCV + ArUco midió la caja en ${res.tiempo_procesamiento_ms} ms (error estimado ${res.calibracion.error_estimado_pct}%).`,
      });
    } catch (e) {
      setMode('manual');
      setNotice({ type: 'error', text: e instanceof ApiError ? e.message : 'Error contactando motor OpenCV' });
    } finally {
      setLoading(false);
    }
  };

  const saveDimensions = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const isManual = mode === 'manual';
      await apiRequest('/bultos/dimensiones', {
        method: 'POST',
        body: JSON.stringify({
          articuloId: selectedArt,
          anchoCm: dimsForm.anchoCm,
          profundidadCm: dimsForm.profundidadCm,
          altoCm: dimsForm.altoCm,
          pesoUnitarioKg: dimsForm.pesoUnitarioKg,
          errorToleranciaPct: isManual ? null : visionRes?.calibracion.error_estimado_pct ?? 1.2,
          capturaManual: isManual,
          imagenEvidenciaUrl: visionRes ? 'evidencia://opencv-aruco' : null,
        }),
      });
      setNotice({
        type: 'success',
        text: `Dimensiones guardadas para ${selectedArt} (${isManual ? 'Carga Manual C-01' : 'Visión CV'}).`,
      });
      await loadArticulos();
    } catch (e) {
      setNotice({ type: 'error', text: e instanceof ApiError ? e.message : 'Error guardando dimensiones' });
    } finally {
      setLoading(false);
    }
  };

  const volLitros = ((dimsForm.anchoCm * dimsForm.profundidadCm * dimsForm.altoCm) / 1000).toFixed(1);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Medir Cajas con Cámara (CV)"
        subtitle="Capturá ancho, profundidad y alto automáticamente con OpenCV + marcador ArUco o cargá manualmente."
        actions={
          <button
            type="button"
            onClick={() => downloadArucoTemplate(arucoCm).catch((e) => setNotice({ type: 'error', text: e.message }))}
            className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-4 w-4 text-[#0B2545]" />
            Patrón ArUco ({arucoCm} cm)
          </button>
        }
      />

      {notice && (
        <AlertBanner variant={notice.type} onClose={() => setNotice(null)}>
          {notice.text}
        </AlertBanner>
      )}

      {/* Selector segmentado de modo (elimina sobrecarga visual) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-1.5 grid grid-cols-3 gap-1">
        {(
          [
            ['demo', 'Demo ArUco', Sparkles],
            ['camera', 'Cámara / Fotos', Camera],
            ['manual', 'Manual (C-01)', Edit3],
          ] as Array<[CaptureTab, string, React.FC<{ className?: string }>]>
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mode === id ? 'bg-[#0B2545] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Panel de captura según modo */}
        <div className="lg:col-span-7 space-y-4">
          {mode === 'demo' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">Prueba en vivo OpenCV + ArUco</h2>
                <StatusBadge tone="blue">Sin cámara física</StatusBadge>
              </div>
              <p className="text-xs text-slate-500">
                Ingresá medidas reales de una caja: el motor Python genera las 2 fotografías con marcador ArUco y ejecuta detección real de bordes Canny.
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  ['Ancho (cm)', 'anchoCm'],
                  ['Prof. (cm)', 'profundidadCm'],
                  ['Alto (cm)', 'altoCm'],
                ].map(([label, key]) => (
                  <div key={key}>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">{label}</label>
                    <input
                      type="number"
                      value={synth[key as keyof typeof synth]}
                      onChange={(e) => setSynth({ ...synth, [key]: Number(e.target.value) })}
                      className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-semibold"
                    />
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={runSyntheticArUcoTest}
                disabled={loading}
                className="w-full h-12 rounded-xl bg-[#0B2545] hover:bg-[#133C6D] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Ruler className="h-4 w-4" />
                {loading ? 'Midiendo con OpenCV...' : 'Medir Caja con OpenCV'}
              </button>
            </div>
          )}

          {mode === 'camera' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-900">Cámara o Fotografías Reales</h2>
                <button
                  type="button"
                  onClick={toggleCamera}
                  className="h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {camActive ? 'Apagar cámara' : 'Usar cámara'}
                </button>
              </div>

              {camActive && (
                <div className="space-y-2.5">
                  <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl bg-slate-950 max-h-64 object-cover" />
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => captureFromWebcam('cenital')} className="h-10 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                      1. Tomar Cenital
                    </button>
                    <button type="button" onClick={() => captureFromWebcam('lateral')} className="h-10 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer">
                      2. Tomar Lateral
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 text-xs cursor-pointer block">
                  <span className="font-bold text-slate-700 block mb-1">Foto 1 · Vista Cenital (ArUco)</span>
                  <span className="text-[11px] text-slate-500 block mb-2">{cenitalFile ? cenitalFile.name : 'Tocar para tomar o elegir foto'}</span>
                  <input type="file" accept="image/*" capture="environment" onChange={(e) => setCenitalFile(e.target.files?.[0] ?? null)} className="text-xs w-full" />
                </label>
                <label className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 text-xs cursor-pointer block">
                  <span className="font-bold text-slate-700 block mb-1">Foto 2 · Vista Lateral (Alto)</span>
                  <span className="text-[11px] text-slate-500 block mb-2">{lateralFile ? lateralFile.name : 'Opcional (o usar alto manual)'}</span>
                  <input type="file" accept="image/*" capture="environment" onChange={(e) => setLateralFile(e.target.files?.[0] ?? null)} className="text-xs w-full" />
                </label>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="text-xs font-semibold text-slate-600 flex items-center gap-2">
                  ArUco (cm):
                  <input type="number" step="0.5" value={arucoCm} onChange={(e) => setArucoCm(Number(e.target.value))} className="w-16 h-9 rounded-lg border border-slate-300 px-2 font-mono text-xs" />
                </label>
                <button
                  type="button"
                  onClick={runRealCV}
                  disabled={loading || !cenitalFile}
                  className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  Procesar Fotos
                </button>
              </div>
            </div>
          )}

          {mode === 'manual' && (
            <AlertBanner variant="warning" title="Contingencia C-01: Carga Manual Auditada">
              Si la cámara no responde o la iluminación impide detectar bordes, ingresá las medidas físicas en el formulario. Quedará registrado <code className="font-mono">captura_manual = TRUE</code>.
            </AlertBanner>
          )}

          {visionRes && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">Evidencia OpenCV (Contorno Verde + ArUco)</span>
                <StatusBadge tone="emerald">
                  {visionRes.tiempo_procesamiento_ms} ms · Err {visionRes.calibracion.error_estimado_pct}%
                </StatusBadge>
              </div>
              <img src={visionRes.imagen_evidencia_base64} alt="Evidencia OpenCV" className="w-full rounded-xl border border-slate-200" />
            </div>
          )}
        </div>

        {/* Panel de guardado y catálogo */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={saveDimensions} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">Guardar en catálogo</h2>
              <span className="font-mono text-xs font-bold text-slate-500">{volLitros} L</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Insumo escolar</label>
              <select
                value={selectedArt}
                onChange={(e) => setSelectedArt(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-medium bg-white"
              >
                {articulos.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id} — {a.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                ['Ancho (cm)', 'anchoCm'],
                ['Profundidad (cm)', 'profundidadCm'],
                ['Alto (cm)', 'altoCm'],
                ['Peso (kg)', 'pesoUnitarioKg'],
              ].map(([label, key]) => (
                <div key={key}>
                  <label className="block text-xs font-bold text-slate-600 mb-1">{label}</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={dimsForm[key as keyof typeof dimsForm]}
                    onChange={(e) => setDimsForm({ ...dimsForm, [key]: Number(e.target.value) })}
                    className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-semibold"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              Guardar medidas vigentes
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Catálogo medido ({articulos.length})
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {articulos.map((a) => (
                <div key={a.id} className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5 text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 truncate">{a.nombre}</div>
                    <div className="font-mono text-[10px] text-slate-500">{a.id}</div>
                  </div>
                  {a.dimensionVigente ? (
                    <div className="text-right font-mono text-[11px] shrink-0">
                      <div className="font-bold text-slate-800">
                        {a.dimensionVigente.anchoCm}×{a.dimensionVigente.profundidadCm}×{a.dimensionVigente.altoCm}
                      </div>
                      <div className="text-slate-500">{a.dimensionVigente.pesoUnitarioKg} kg</div>
                    </div>
                  ) : (
                    <StatusBadge tone="amber">Sin medir</StatusBadge>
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
