import { CheckCircle2, Eye, FileDown, FileSpreadsheet, Send, Truck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest, downloadRemito } from '../api/client';
import { SanJuanRouteMap } from '../components/SanJuanRouteMap';
import { TruckCargo3DViewer } from '../components/TruckCargo3DViewer';
import { AuthUser, HojaRuta } from '../types';

export const HojasRutaPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const [hojas, setHojas] = useState<HojaRuta[]>([]);
  const [selected, setSelected] = useState<HojaRuta | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const list = await apiRequest<HojaRuta[]>('/hojas-ruta');
    setHojas(list);
    if (selected) {
      const updated = list.find((h) => h.id === selected.id) ?? null;
      setSelected(updated);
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
      setNotice(`Hoja de Ruta #${id} y sus pedidos pasaron atómicamente a estado EN_TRANSITO.`);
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
          ? `Contingencia C-05 activada: se descargó el remito de respaldo en formato CSV para Hoja #${id}.`
          : `Remito oficial PDF con códigos QR descargado para Hoja #${id}.`
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error descargando remito');
    }
  };

  const canDispatch = user.rol === 'ADMINISTRADOR' || user.rol === 'COORDINADOR';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Hojas de Ruta y Emisión de Remitos (HU-07)</h2>
        <p className="text-sm text-slate-500">
          Consolidación de despacho atómico, descarga de remito oficial PDF con QR serializado y respaldo automático CSV (Contingencia C-05).
        </p>
      </div>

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

      {hojas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          Todavía no hay hojas de ruta generadas. Creá una en el módulo <strong>Planificación 3D + CVRP</strong>.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Hoja / Serial QR</th>
                  <th className="px-4 py-3">Vehículo</th>
                  <th className="px-4 py-3">Recorrido / Carga</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {hojas.map((h) => (
                  <tr
                    key={h.id}
                    className={selected?.id === h.id ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'}
                  >
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">Hoja #{h.id}</div>
                      <div className="font-mono text-[11px] text-slate-500">{h.codigoQrSerial}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Truck className="h-3.5 w-3.5 text-slate-500" />
                        {h.vehiculo?.patente ?? h.vehiculoId}
                      </div>
                      <div className="text-slate-500">{h.choferNombre}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <strong>{h.paradas.length} paradas</strong> · {h.distanciaTotalKm} km ({h.tiempoEstimadoMins} min)
                      <div className="text-slate-400">
                        {h.pesoTotalKg} kg · {h.volumenOcupadoM3} m³ ({h.porcentajeOcupacion}% ocup.)
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          h.estado === 'FINALIZADA'
                            ? 'bg-emerald-100 text-emerald-800'
                            : h.estado === 'EN_TRANSITO'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {h.estado}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          onClick={() => setSelected(h)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" /> Ver
                        </button>
                        {canDispatch && h.estado === 'SIMULACION_APROBADA' && (
                          <button
                            onClick={() => handleDespachar(h.id)}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="h-3.5 w-3.5" /> Despachar
                          </button>
                        )}
                        <button
                          onClick={() => handleDownload(h.id, false)}
                          className="rounded-lg bg-[#0F2A4A] hover:bg-[#163B68] px-2.5 py-1.5 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileDown className="h-3.5 w-3.5" /> PDF + QR
                        </button>
                        <button
                          onClick={() => handleDownload(h.id, true)}
                          title="Simular falla del renderizador PDF (Contingencia C-05)"
                          className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" /> CSV (C-05)
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selected && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Itinerario Detallado — Hoja #{selected.id} ({selected.vehiculo?.patente})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {selected.paradas.map((p) => (
                    <div key={p.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#0F2A4A]">Parada #{p.ordenVisita}</span>
                        <span className={`font-semibold px-2 py-0.5 rounded-full text-[10px] ${
                          p.firmaRecibo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {p.firmaRecibo ? 'ENTREGADO' : 'PENDIENTE'}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-900">{p.pedido?.institucion?.nombre}</div>
                      <div className="text-slate-500">
                        CUE: {p.pedido?.institucion?.cue} · Tramo: {p.kmParcial} km ({p.tiempoParcialMin} min)
                      </div>
                      <div className="font-mono text-[11px] bg-slate-100 px-2 py-1 rounded text-slate-700">
                        QR: {p.codigoQrParada}
                      </div>
                      {p.firmaRecibo && (
                        <div className="text-emerald-700 font-medium">
                          Receptor: {p.nombreReceptor} (DNI {p.dniReceptor})
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <SanJuanRouteMap hojas={[selected]} height={360} />

              {selected.vehiculo && selected.planEstibaJson && selected.planEstibaJson.length > 0 && (
                <TruckCargo3DViewer
                  largoCm={selected.vehiculo.largoCajaCm}
                  anchoCm={selected.vehiculo.anchoCajaCm}
                  altoCm={selected.vehiculo.altoCajaCm}
                  bultos={selected.planEstibaJson}
                  titulo={`Estiba 3D LIFO — Hoja #${selected.id}`}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
