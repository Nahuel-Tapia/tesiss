import { Box, FileDown, FileSpreadsheet, FileText, Map as MapIcon, Send, Truck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest, downloadRemito } from '../api/client';
import { SanJuanRouteMap } from '../components/SanJuanRouteMap';
import { TruckCargo3DViewer } from '../components/TruckCargo3DViewer';
import { AlertBanner, EmptyState, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { AuthUser, HojaRuta } from '../types';

export const HojasRutaPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const [hojas, setHojas] = useState<HojaRuta[]>([]);
  const [selected, setSelected] = useState<HojaRuta | null>(null);
  const [detailTab, setDetailTab] = useState<'paradas' | 'mapa' | '3d'>('paradas');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const list = await apiRequest<HojaRuta[]>('/hojas-ruta');
    setHojas(list);
    if (selected) {
      setSelected(list.find((h) => h.id === selected.id) ?? list[0] ?? null);
    } else if (list.length > 0) {
      setSelected(list[0]);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDespachar = async (id: number) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/hojas-ruta/${id}/despachar`, { method: 'POST' });
      setNotice(`Hoja #${id} y todos sus pedidos pasaron a estado EN TRÁNSITO.`);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo despachar');
    }
  };

  const handleDownload = async (id: number, fallbackCsv = false) => {
    setError(null);
    try {
      const res = await downloadRemito(id, fallbackCsv);
      setNotice(
        res.format === 'CSV'
          ? `Contingencia C-05: se descargó el remito de respaldo en CSV para Hoja #${id}.`
          : `Remito oficial PDF con códigos QR descargado para Hoja #${id}.`
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error descargando remito');
    }
  };

  const canDispatch = user.rol === 'ADMINISTRADOR' || user.rol === 'COORDINADOR';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hojas de Ruta y Remitos"
        subtitle="Despachá los camiones, descargá el remito oficial PDF con QR o activá el respaldo CSV (C-05)."
      />

      {notice && <AlertBanner variant="success" onClose={() => setNotice(null)}>{notice}</AlertBanner>}
      {error && <AlertBanner variant="error" onClose={() => setError(null)}>{error}</AlertBanner>}

      {hojas.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="Todavía no hay hojas de ruta"
          description="Armá tu primer viaje desde la sección Armar Viaje 3D para generar hojas de ruta y remitos oficiales."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Lista de hojas (tarjetas limpias en mobile y desktop) */}
          <div className="lg:col-span-5 space-y-3">
            {hojas.map((h) => {
              const entregadas = h.paradas.filter((p) => p.firmaRecibo).length;
              const pct = h.paradas.length > 0 ? Math.round((entregadas / h.paradas.length) * 100) : 0;
              const active = selected?.id === h.id;
              return (
                <div
                  key={h.id}
                  onClick={() => setSelected(h)}
                  className={`rounded-2xl border bg-white p-4 space-y-3 transition cursor-pointer ${
                    active ? 'border-blue-600 ring-2 ring-blue-100' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-slate-100 text-[#0B2545] flex items-center justify-center shrink-0">
                        <Truck className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-slate-900">
                          Hoja #{h.id} · {h.vehiculo?.patente ?? h.vehiculoId}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">{h.codigoQrSerial}</div>
                      </div>
                    </div>
                    <StatusBadge tone={h.estado === 'FINALIZADA' ? 'emerald' : h.estado === 'EN_TRANSITO' ? 'blue' : 'amber'}>
                      {h.estado.replace('_', ' ')}
                    </StatusBadge>
                  </div>

                  {/* Progreso de entregas */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                      <span>{entregadas} de {h.paradas.length} escuelas entregadas</span>
                      <span>{h.distanciaTotalKm} km · {h.porcentajeOcupacion}% 3D</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                    {canDispatch && h.estado === 'SIMULACION_APROBADA' && (
                      <button
                        onClick={() => handleDespachar(h.id)}
                        className="flex-1 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" /> Despachar
                      </button>
                    )}
                    <button
                      onClick={() => handleDownload(h.id, false)}
                      className="flex-1 h-9 px-3 rounded-xl bg-[#0B2545] hover:bg-[#133C6D] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FileDown className="h-3.5 w-3.5" /> PDF + QR
                    </button>
                    <button
                      onClick={() => handleDownload(h.id, true)}
                      title="Respaldo CSV (Contingencia C-05)"
                      className="h-9 px-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detalle con tabs limpios (Paradas | Mapa | Camión 3D) -> perfecto en mobile! */}
          {selected && (
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-1.5 grid grid-cols-3 gap-1">
                <button
                  onClick={() => setDetailTab('paradas')}
                  className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    detailTab === 'paradas' ? 'bg-[#0B2545] text-white' : 'text-slate-600'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" /> Paradas ({selected.paradas.length})
                </button>
                <button
                  onClick={() => setDetailTab('mapa')}
                  className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    detailTab === 'mapa' ? 'bg-[#0B2545] text-white' : 'text-slate-600'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" /> Mapa
                </button>
                <button
                  onClick={() => setDetailTab('3d')}
                  className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    detailTab === '3d' ? 'bg-[#0B2545] text-white' : 'text-slate-600'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" /> Camión 3D
                </button>
              </div>

              {detailTab === 'paradas' && (
                <div className="space-y-2.5">
                  {selected.paradas.map((p) => (
                    <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="h-7 w-7 rounded-full bg-[#0B2545] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                            {p.ordenVisita}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 leading-snug">
                              {p.pedido?.institucion?.nombre}
                            </div>
                            <div className="text-xs text-slate-500">
                              {p.pedido?.institucion?.departamento} · Tramo {p.kmParcial} km ({p.tiempoParcialMin} min)
                            </div>
                          </div>
                        </div>
                        <StatusBadge tone={p.firmaRecibo ? 'emerald' : 'slate'}>
                          {p.firmaRecibo ? 'Entregado' : 'Pendiente'}
                        </StatusBadge>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
                        <span className="font-mono font-semibold text-slate-700">{p.codigoQrParada}</span>
                        {p.firmaRecibo && (
                          <span className="font-bold text-emerald-700">
                            Recibió: {p.nombreReceptor} (DNI {p.dniReceptor})
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {detailTab === 'mapa' && <SanJuanRouteMap hojas={[selected]} height={380} />}

              {detailTab === '3d' && selected.vehiculo && selected.planEstibaJson && (
                <TruckCargo3DViewer
                  largoCm={selected.vehiculo.largoCajaCm}
                  anchoCm={selected.vehiculo.anchoCajaCm}
                  altoCm={selected.vehiculo.altoCajaCm}
                  bultos={selected.planEstibaJson}
                  titulo={`Carga LIFO — Hoja #${selected.id} (${selected.vehiculo.patente})`}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
