import { Camera, CheckCircle2, QrCode, Search, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';
import { HojaRuta, ItinerarioParada } from '../types';

export const EntregasQRPage: React.FC = () => {
  const [codigoQr, setCodigoQr] = useState('');
  const [paradaInfo, setParadaInfo] = useState<{ hojaRuta: HojaRuta; parada: ItinerarioParada } | null>(null);
  const [activas, setActivas] = useState<Array<{ qr: string; escuela: string; hojaId: number; entregada: boolean }>>([]);
  const [nombreReceptor, setNombreReceptor] = useState('');
  const [dniReceptor, setDniReceptor] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Escáner QR con cámara trasera del celular (Web BarcodeDetector + getUserMedia)
  const [scannerOpen, setScannerOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanIntervalRef = useRef<number | null>(null);

  const loadActivas = async () => {
    const hojas = await apiRequest<HojaRuta[]>('/hojas-ruta');
    const items: typeof activas = [];
    for (const h of hojas) {
      for (const p of h.paradas) {
        items.push({
          qr: p.codigoQrParada,
          escuela: p.pedido?.institucion?.nombre ?? `Pedido #${p.pedidoId}`,
          hojaId: h.id,
          entregada: p.firmaRecibo,
        });
      }
    }
    setActivas(items);
  };

  useEffect(() => {
    loadActivas();
    return () => stopScanner();
  }, []);

  const stopScanner = () => {
    if (scanIntervalRef.current) {
      window.clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    const stream = videoRef.current?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setScannerOpen(false);
  };

  const startScanner = async () => {
    setError(null);
    setNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      setScannerOpen(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 60);

      const BarcodeDetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
        };
      }).BarcodeDetector;

      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
        scanIntervalRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              const detected = codes[0].rawValue;
              stopScanner();
              buscarQr(detected);
            }
          } catch {
            // frame skip
          }
        }, 350);
      } else {
        setNotice('Cámara activa. Si su navegador no soporta decodificación QR automática, ingrese el código serial debajo.');
      }
    } catch {
      setError('No se pudo acceder a la cámara del dispositivo. Utilice el buscador manual o la lista de paradas activas.');
    }
  };

  const buscarQr = async (code = codigoQr) => {
    if (!code.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ hojaRuta: HojaRuta; parada: ItinerarioParada }>(
        `/entregas/qr/${encodeURIComponent(code.trim())}`
      );
      setParadaInfo(res);
      setCodigoQr(code.trim());
    } catch (e) {
      setParadaInfo(null);
      setError(e instanceof ApiError ? e.message : 'Código QR no encontrado');
    }
  };

  const confirmarEntrega = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paradaInfo) return;
    setError(null);
    try {
      const res = await apiRequest<{ hojaRuta: HojaRuta; parada: ItinerarioParada }>(
        `/entregas/qr/${encodeURIComponent(paradaInfo.parada.codigoQrParada)}/confirmar`,
        {
          method: 'POST',
          body: JSON.stringify({ nombreReceptor, dniReceptor, observaciones }),
        }
      );
      setParadaInfo(res);
      setNotice(
        `Entrega confirmada correctamente. Pedido #${res.parada.pedidoId} -> ENTREGADO (Hoja #${res.hojaRuta.id}: ${res.hojaRuta.estado}).`
      );
      setNombreReceptor('');
      setDniReceptor('');
      setObservaciones('');
      await loadActivas();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error confirmando entrega');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Confirmación Digital de Entrega por QR (HU-08)</h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Modo campo mobile: escaneá el QR del remito al llegar a la escuela y registrá la conformidad del director.
          </p>
        </div>
        <button
          type="button"
          onClick={scannerOpen ? stopScanner : startScanner}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-sm cursor-pointer ${
            scannerOpen ? 'bg-red-600 text-white' : 'bg-[#0F2A4A] text-white hover:bg-[#163B68]'
          }`}
        >
          {scannerOpen ? <X className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
          {scannerOpen ? 'Cerrar Escáner' : 'Escanear QR con Cámara'}
        </button>
      </div>

      {scannerOpen && (
        <div className="rounded-2xl border-2 border-blue-500 bg-slate-950 p-3 space-y-2">
          <div className="relative overflow-hidden rounded-xl">
            <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-72 object-cover" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-44 w-44 rounded-2xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]" />
            </div>
          </div>
          <p className="text-center text-xs text-slate-300">
            Apuntá la cámara trasera al código QR de la parada impreso en el remito PDF.
          </p>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
            <label className="block text-xs font-bold text-slate-700">
              Buscar por Código Serial de Parada
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <QrCode className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                <input
                  value={codigoQr}
                  onChange={(e) => setCodigoQr(e.target.value)}
                  placeholder="PAR-SJ-..."
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm font-mono"
                />
              </div>
              <button
                onClick={() => buscarQr()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2A4A] px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h4 className="text-xs font-bold uppercase text-slate-500 mb-3">
              Paradas Activas (Tocar para abrir)
            </h4>
            {activas.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                No hay paradas generadas aún.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {activas.map((item) => (
                  <button
                    key={item.qr}
                    onClick={() => buscarQr(item.qr)}
                    className="w-full text-left rounded-xl border border-slate-200 hover:bg-slate-50 active:bg-blue-50 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{item.escuela}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Hoja #{item.hojaId} · {item.qr}
                      </div>
                    </div>
                    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      item.entregada ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {item.entregada ? 'Entregada' : 'Pendiente'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          {paradaInfo ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-bold text-blue-700">
                    HOJA #{paradaInfo.hojaRuta.id} · PARADA #{paradaInfo.parada.ordenVisita}
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                    {paradaInfo.parada.pedido?.institucion?.nombre}
                  </h3>
                  <p className="text-xs text-slate-500">
                    CUE: {paradaInfo.parada.pedido?.institucion?.cue} · {paradaInfo.parada.pedido?.institucion?.domicilio} ({paradaInfo.parada.pedido?.institucion?.departamento})
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                  paradaInfo.parada.firmaRecibo ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {paradaInfo.parada.firmaRecibo ? 'CONFIRMADA' : 'PENDIENTE'}
                </span>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Detalle de Insumos a Entregar</h4>
                <div className="space-y-1.5">
                  {(paradaInfo.parada.pedido?.detalles ?? []).map((d) => (
                    <div key={d.id} className="flex justify-between text-xs bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100">
                      <span className="font-medium text-slate-800">{d.articuloNombre ?? d.articuloId}</span>
                      <span className="font-bold text-slate-900">{d.cantidad} bultos</span>
                    </div>
                  ))}
                </div>
              </div>

              {paradaInfo.parada.firmaRecibo ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 space-y-1">
                  <div className="font-bold">Acuse de Recibo Registrado</div>
                  <div>Autoridad Receptora: <strong>{paradaInfo.parada.nombreReceptor}</strong> (DNI {paradaInfo.parada.dniReceptor})</div>
                  <div>Fecha/Hora: {paradaInfo.parada.fechaHoraEntrega ? new Date(paradaInfo.parada.fechaHoraEntrega).toLocaleString('es-AR') : '-'}</div>
                </div>
              ) : (
                <form onSubmit={confirmarEntrega} className="space-y-3 border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-bold uppercase text-slate-600">Registrar Conformidad Escolar</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre Director / Receptor *</label>
                      <input required value={nombreReceptor} onChange={(e) => setNombreReceptor(e.target.value)} placeholder="Prof. María González" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">DNI Receptor *</label>
                      <input required inputMode="numeric" value={dniReceptor} onChange={(e) => setDniReceptor(e.target.value)} placeholder="28456123" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Observaciones (opcional)</label>
                    <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Recibido conforme en dirección" className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
                  </div>
                  <button type="submit" className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 py-3 text-sm font-bold text-white shadow-sm cursor-pointer">
                    Confirmar Entrega y Cerrar Parada
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Escaneá el QR con tu cámara o tocá una parada activa para registrar la recepción escolar.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
