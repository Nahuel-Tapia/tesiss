import { AlertTriangle, CheckCircle2, MapPin, Plus, RefreshCw, WifiOff } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';
import { Articulo, Institucion, Pedido } from '../types';

export const PedidosPage: React.FC = () => {
  const [tab, setTab] = useState<'pedidos' | 'instituciones'>('pedidos');
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [instituciones, setInstituciones] = useState<Institucion[]>([]);
  const [articulos, setArticulos] = useState<Articulo[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [simularCaida, setSimularCaida] = useState(false);
  const [syncBanner, setSyncBanner] = useState<{ offline: boolean; text: string; ts: string | null } | null>(null);
  const [editingInst, setEditingInst] = useState<Institucion | null>(null);
  const [coordsForm, setCoordsForm] = useState({ lat: '-30.6335', lng: '-67.4682' });
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [newOrder, setNewOrder] = useState({
    institucionCue: '700073400',
    nivelUrgencia: 'ALTA' as Pedido['nivelUrgencia'],
    articuloId: 'KIT-PRIM-01',
    cantidad: 10,
  });

  const loadAll = async () => {
    const [p, i, a] = await Promise.all([
      apiRequest<Pedido[]>('/pedidos'),
      apiRequest<Institucion[]>('/instituciones'),
      apiRequest<Articulo[]>('/articulos'),
    ]);
    setPedidos(p);
    setInstituciones(i);
    setArticulos(a);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/pedidos', {
      method: 'POST',
      body: JSON.stringify({
        institucionCue: newOrder.institucionCue,
        nivelUrgencia: newOrder.nivelUrgencia,
        detalles: [{ articuloId: newOrder.articuloId, cantidad: newOrder.cantidad }],
      }),
    });
    setShowNewOrder(false);
    setSyncBanner({
      offline: false,
      text: `Nuevo pedido creado manualmente para CUE ${newOrder.institucionCue}.`,
      ts: new Date().toISOString(),
    });
    await loadAll();
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await apiRequest<{
        modoOffline: boolean;
        mensaje: string;
        ultimaSincronizacion: string | null;
      }>('/pedidos/sincronizar', {
        method: 'POST',
        body: JSON.stringify({ simularCaida }),
      });
      setSyncBanner({
        offline: res.modoOffline,
        text: res.mensaje,
        ts: res.ultimaSincronizacion,
      });
      await loadAll();
    } catch (e) {
      setSyncBanner({
        offline: true,
        text: e instanceof ApiError ? e.message : 'Error de sincronización B2G',
        ts: null,
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveCoords = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInst) return;
    await apiRequest(`/instituciones/${editingInst.id}/ubicacion`, {
      method: 'PATCH',
      body: JSON.stringify({ lat: Number(coordsForm.lat), lng: Number(coordsForm.lng) }),
    });
    setEditingInst(null);
    await loadAll();
  };

  const urgBadge = (u: Pedido['nivelUrgencia']) => {
    if (u === 'ALTA') return 'bg-red-50 text-red-700 border-red-200';
    if (u === 'MEDIA') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Sincronización B2G de Pedidos e Instituciones (HU-03)</h2>
          <p className="text-sm text-slate-500">
            UPSERT idempotente desde el sistema ministerial con contingencia offline (C-02) y validación geoespacial PostGIS (C-04).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={simularCaida}
              onChange={(e) => setSimularCaida(e.target.checked)}
              className="accent-amber-600"
            />
            Simular caída API Ministerio (C-02)
          </label>
          <button
            onClick={() => setShowNewOrder((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nuevo Pedido
          </button>
          <button
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163B68] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Sincronizar con Ministerio'}
          </button>
        </div>
      </div>

      {showNewOrder && (
        <form onSubmit={handleCreateOrder} className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Escuela Receptora</label>
            <select value={newOrder.institucionCue} onChange={(e) => setNewOrder({ ...newOrder, institucionCue: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              {instituciones.map((i) => (
                <option key={i.cue} value={i.cue}>{i.nombre} ({i.departamento})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Artículo</label>
            <select value={newOrder.articuloId} onChange={(e) => setNewOrder({ ...newOrder, articuloId: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
              {articulos.map((a) => (
                <option key={a.id} value={a.id}>{a.id} — {a.nombre}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cant.</label>
              <input type="number" min={1} max={200} value={newOrder.cantidad} onChange={(e) => setNewOrder({ ...newOrder, cantidad: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Urgencia</label>
              <select value={newOrder.nivelUrgencia} onChange={(e) => setNewOrder({ ...newOrder, nivelUrgencia: e.target.value as Pedido['nivelUrgencia'] })} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs">
                <option value="ALTA">ALTA</option>
                <option value="MEDIA">MEDIA</option>
                <option value="BAJA">BAJA</option>
              </select>
            </div>
          </div>
          <button type="submit" className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-semibold text-white cursor-pointer">
            Crear Pedido
          </button>
        </form>
      )}

      {syncBanner && (
        <div
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
            syncBanner.offline
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {syncBanner.offline ? (
            <WifiOff className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
          )}
          <div>
            <div className="font-semibold">{syncBanner.text}</div>
            {syncBanner.ts && (
              <div className="text-xs opacity-80 mt-0.5">
                Última sincronización registrada: {new Date(syncBanner.ts).toLocaleString('es-AR')}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('pedidos')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 cursor-pointer ${
            tab === 'pedidos' ? 'border-[#0F2A4A] text-[#0F2A4A]' : 'border-transparent text-slate-500'
          }`}
        >
          Pedidos Escolares ({pedidos.length})
        </button>
        <button
          onClick={() => setTab('instituciones')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 cursor-pointer ${
            tab === 'instituciones' ? 'border-[#0F2A4A] text-[#0F2A4A]' : 'border-transparent text-slate-500'
          }`}
        >
          Instituciones / PostGIS ({instituciones.length})
        </button>
      </div>

      {tab === 'pedidos' ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">ID Ministerial</th>
                <th className="px-4 py-3">CUE / Escuela Receptora</th>
                <th className="px-4 py-3">Artículos</th>
                <th className="px-4 py-3">Urgencia</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pedidos.map((p) => {
                const totalUnits = p.detalles.reduce((acc, d) => acc + d.cantidad, 0);
                const sinGeo = !p.institucion?.geolocalizacionVerificada;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      #{p.id} · {p.idMinisterioExterno}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {p.institucion?.nombre}
                        {sinGeo && (
                          <span title="Sin geolocalización verificada (C-04)" className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <AlertTriangle className="h-3 w-3" /> Sin Geo
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        CUE: {p.institucion?.cue} · {p.institucion?.departamento}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <strong>{totalUnits} bultos</strong>
                      <div className="text-slate-400">
                        {p.detalles.map((d) => `${d.cantidad}x ${d.articuloId}`).join(', ')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${urgBadge(p.nivelUrgencia)}`}>
                        {p.nivelUrgencia}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {p.estado}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          {editingInst && (
            <form onSubmit={handleSaveCoords} className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-end gap-4">
              <div className="flex-1 min-w-[200px]">
                <div className="text-xs font-bold text-amber-900">Corrección Manual de Coordenadas (C-04)</div>
                <div className="text-sm font-semibold text-slate-900">{editingInst.nombre} ({editingInst.departamento})</div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Latitud (WGS84)</label>
                <input required value={coordsForm.lat} onChange={(e) => setCoordsForm({ ...coordsForm, lat: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm w-36" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Longitud (WGS84)</label>
                <input required value={coordsForm.lng} onChange={(e) => setCoordsForm({ ...coordsForm, lng: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm w-36" />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white cursor-pointer">
                  Verificar Coordenadas
                </button>
                <button type="button" onClick={() => setEditingInst(null)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
                  Cancelar
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">CUE</th>
                  <th className="px-4 py-3">Institución / Departamento</th>
                  <th className="px-4 py-3">Coordenadas PostGIS</th>
                  <th className="px-4 py-3">Estado Geo</th>
                  <th className="px-4 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {instituciones.map((inst) => (
                  <tr key={inst.id}>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{inst.cue}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{inst.nombre}</div>
                      <div className="text-xs text-slate-500">{inst.domicilio} · {inst.departamento}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {inst.lat !== null && inst.lng !== null ? `${inst.lat.toFixed(4)}, ${inst.lng.toFixed(4)}` : 'SIN COORDENADAS'}
                    </td>
                    <td className="px-4 py-3">
                      {inst.geolocalizacionVerificada ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verificada
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          <AlertTriangle className="h-3.5 w-3.5" /> Pendiente (Aislada)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setEditingInst(inst);
                          setCoordsForm({
                            lat: String(inst.lat ?? -30.6335),
                            lng: String(inst.lng ?? -67.4682),
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 cursor-pointer"
                      >
                        <MapPin className="h-3.5 w-3.5" /> Editar Geo
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
