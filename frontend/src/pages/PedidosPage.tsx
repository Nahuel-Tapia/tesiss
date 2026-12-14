import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  WifiOff,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';
import {
  AlertBanner,
  Badge,
  BottomSheet,
  Card,
  EmptyState,
  PageHeader,
  SkeletonRows,
} from '../components/ui/Primitives';
import { Articulo, Institucion, Pedido } from '../types';

export const PedidosPage: React.FC = () => {
  const [tab, setTab] = useState<'pedidos' | 'instituciones'>('pedidos');
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [instituciones, setInstituciones] = useState<Institucion[]>([]);
  const [articulos, setArticulos] = useState<Articulo[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [simularCaida, setSimularCaida] = useState(false);
  const [syncBanner, setSyncBanner] = useState<{ offline: boolean; text: string; ts: string | null } | null>(null);

  // Filtros intuitivos
  const [search, setSearch] = useState('');
  const [filterChip, setFilterChip] = useState<'ALL' | 'PENDIENTE' | 'ALTA' | 'SINGEO'>('ALL');

  // BottomSheets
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
    setLoading(true);
    try {
      const [p, i, a] = await Promise.all([
        apiRequest<Pedido[]>('/pedidos'),
        apiRequest<Institucion[]>('/instituciones'),
        apiRequest<Articulo[]>('/articulos'),
      ]);
      setPedidos(p);
      setInstituciones(i);
      setArticulos(a);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredPedidos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pedidos.filter((p) => {
      if (filterChip === 'PENDIENTE' && p.estado !== 'PENDIENTE' && p.estado !== 'CUBICAJE_APROBADO') return false;
      if (filterChip === 'ALTA' && p.nivelUrgencia !== 'ALTA') return false;
      if (filterChip === 'SINGEO' && p.institucion?.geolocalizacionVerificada) return false;
      if (!q) return true;
      return (
        p.idMinisterioExterno.toLowerCase().includes(q) ||
        (p.institucion?.nombre ?? '').toLowerCase().includes(q) ||
        (p.institucion?.departamento ?? '').toLowerCase().includes(q) ||
        (p.institucion?.cue ?? '').includes(q)
      );
    });
  }, [pedidos, search, filterChip]);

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
      setSyncBanner({ offline: res.modoOffline, text: res.mensaje, ts: res.ultimaSincronizacion });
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
      text: `Pedido creado para CUE ${newOrder.institucionCue}.`,
      ts: new Date().toISOString(),
    });
    await loadAll();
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

  const urgTone = (u: Pedido['nivelUrgencia']) =>
    u === 'ALTA' ? 'danger' : u === 'MEDIA' ? 'warning' : 'neutral';

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="Pedidos y Escuelas"
        subtitle="Sincronizá pedidos del Ministerio, filtrá por urgencia y verificá la ubicación de cada establecimiento."
        actions={
          <>
            <button
              onClick={() => setShowNewOrder(true)}
              className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Nuevo Pedido
            </button>
            <button
              onClick={handleSync}
              disabled={syncing}
              className="h-10 px-3.5 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Sincronizando...' : 'Sincronizar B2G'}
            </button>
          </>
        }
      />

      {syncBanner && (
        <AlertBanner
          tone={syncBanner.offline ? 'warning' : 'success'}
          title={syncBanner.offline ? 'Modo desconectado (Contingencia C-02)' : 'Sincronización completada'}
          onClose={() => setSyncBanner(null)}
        >
          <div>{syncBanner.text}</div>
          {syncBanner.ts && (
            <div className="text-[11px] opacity-80 mt-0.5">
              Última actualización: {new Date(syncBanner.ts).toLocaleString('es-AR')}
            </div>
          )}
        </AlertBanner>
      )}

      {/* Pestañas + opción de contingencia */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold">
          <button
            onClick={() => setTab('pedidos')}
            className={`px-3.5 py-2 rounded-lg transition cursor-pointer ${
              tab === 'pedidos' ? 'bg-brand-900 text-white' : 'text-slate-600'
            }`}
          >
            Pedidos ({pedidos.length})
          </button>
          <button
            onClick={() => setTab('instituciones')}
            className={`px-3.5 py-2 rounded-lg transition cursor-pointer ${
              tab === 'instituciones' ? 'bg-brand-900 text-white' : 'text-slate-600'
            }`}
          >
            Escuelas ({instituciones.length})
          </button>
        </div>

        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={simularCaida}
            onChange={(e) => setSimularCaida(e.target.checked)}
            className="accent-amber-600"
          />
          <WifiOff className="h-3.5 w-3.5 text-amber-600" />
          Simular caída Ministerio
        </label>
      </div>

      {tab === 'pedidos' ? (
        <div className="space-y-3">
          {/* Buscador y chips de filtro */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por escuela, departamento o CUE..."
                className="w-full h-10 rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-xs sm:text-sm focus:border-brand-700 focus:outline-none"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  ['ALL', 'Todos'],
                  ['PENDIENTE', 'Pendientes'],
                  ['ALTA', 'Urgencia Alta'],
                  ['SINGEO', 'Sin Geo'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilterChip(key)}
                  className={`shrink-0 h-10 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    filterChip === key
                      ? 'bg-brand-900 text-white border-brand-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <SkeletonRows count={4} />
          ) : filteredPedidos.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="Sin pedidos con este filtro"
              description="Probá limpiar la búsqueda o sincronizar nuevos pedidos desde el Ministerio."
            />
          ) : (
            <>
              {/* Tarjetas Mobile (< md) */}
              <div className="md:hidden space-y-2.5">
                {filteredPedidos.map((p) => {
                  const totalUnits = p.detalles.reduce((acc, d) => acc + d.cantidad, 0);
                  const sinGeo = !p.institucion?.geolocalizacionVerificada;
                  return (
                    <Card key={p.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 leading-snug">
                            {p.institucion?.nombre}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {p.institucion?.departamento} · CUE {p.institucion?.cue}
                          </div>
                        </div>
                        <Badge tone={urgTone(p.nivelUrgencia)}>{p.nivelUrgencia}</Badge>
                      </div>

                      <div className="text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-2 border border-slate-100">
                        <strong className="text-slate-900">{totalUnits} bultos:</strong>{' '}
                        {p.detalles.map((d) => `${d.cantidad}× ${d.articuloId}`).join(', ')}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge tone="neutral">{p.estado}</Badge>
                          {sinGeo && (
                            <Badge tone="warning">
                              <AlertTriangle className="h-3 w-3" /> Sin Geo
                            </Badge>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-slate-400">#{p.id}</span>
                      </div>
                    </Card>
                  );
                })}
              </div>

              {/* Tabla Desktop (>= md) */}
              <Card className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Pedido</th>
                      <th className="px-4 py-3">Escuela / Departamento</th>
                      <th className="px-4 py-3">Artículos</th>
                      <th className="px-4 py-3">Urgencia</th>
                      <th className="px-4 py-3">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPedidos.map((p) => {
                      const totalUnits = p.detalles.reduce((acc, d) => acc + d.cantidad, 0);
                      const sinGeo = !p.institucion?.geolocalizacionVerificada;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                            #{p.id} · {p.idMinisterioExterno}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 flex items-center gap-2">
                              {p.institucion?.nombre}
                              {sinGeo && (
                                <Badge tone="warning">
                                  <AlertTriangle className="h-3 w-3" /> Sin Geo
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              CUE {p.institucion?.cue} · {p.institucion?.departamento}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            <strong>{totalUnits} bultos</strong>
                            <div className="text-slate-400">
                              {p.detalles.map((d) => `${d.cantidad}× ${d.articuloId}`).join(', ')}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={urgTone(p.nivelUrgencia)}>{p.nivelUrgencia}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone="neutral">{p.estado}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {instituciones.map((inst) => (
            <Card key={inst.id} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{inst.nombre}</span>
                  {inst.geolocalizacionVerificada ? (
                    <Badge tone="success">
                      <CheckCircle2 className="h-3 w-3" /> Verificada
                    </Badge>
                  ) : (
                    <Badge tone="warning">
                      <AlertTriangle className="h-3 w-3" /> Sin Geo
                    </Badge>
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  CUE {inst.cue} · {inst.departamento} · {inst.domicilio}
                </div>
                <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                  {inst.lat !== null && inst.lng !== null
                    ? `${inst.lat.toFixed(4)}, ${inst.lng.toFixed(4)}`
                    : 'Sin coordenadas cargadas'}
                </div>
              </div>
              <button
                onClick={() => {
                  setEditingInst(inst);
                  setCoordsForm({
                    lat: String(inst.lat ?? -30.6335),
                    lng: String(inst.lng ?? -67.4682),
                  });
                }}
                className="h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <MapPin className="h-3.5 w-3.5 text-brand-700" />
                {inst.geolocalizacionVerificada ? 'Editar Ubicación' : 'Corregir Coordenadas'}
              </button>
            </Card>
          ))}
        </div>
      )}

      {/* BottomSheet: Nuevo Pedido Manual */}
      <BottomSheet
        open={showNewOrder}
        onClose={() => setShowNewOrder(false)}
        title="Nuevo Pedido Escolar"
        subtitle="Creá un requerimiento inmediato para planificación"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Escuela receptora</label>
            <select
              value={newOrder.institucionCue}
              onChange={(e) => setNewOrder({ ...newOrder, institucionCue: e.target.value })}
              className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              {instituciones.map((i) => (
                <option key={i.cue} value={i.cue}>
                  {i.nombre} ({i.departamento})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Insumo escolar</label>
            <select
              value={newOrder.articuloId}
              onChange={(e) => setNewOrder({ ...newOrder, articuloId: e.target.value })}
              className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              {articulos.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Cantidad (bultos)</label>
              <input
                type="number"
                min={1}
                max={200}
                value={newOrder.cantidad}
                onChange={(e) => setNewOrder({ ...newOrder, cantidad: Number(e.target.value) })}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Urgencia</label>
              <select
                value={newOrder.nivelUrgencia}
                onChange={(e) => setNewOrder({ ...newOrder, nivelUrgencia: e.target.value as Pedido['nivelUrgencia'] })}
                className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="ALTA">ALTA</option>
                <option value="MEDIA">MEDIA</option>
                <option value="BAJA">BAJA</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-sm font-bold cursor-pointer"
          >
            Guardar Pedido
          </button>
        </form>
      </BottomSheet>

      {/* BottomSheet: Corregir Coordenadas */}
      <BottomSheet
        open={Boolean(editingInst)}
        onClose={() => setEditingInst(null)}
        title="Verificar Coordenadas PostGIS"
        subtitle={editingInst ? `${editingInst.nombre} (${editingInst.departamento})` : ''}
      >
        <form onSubmit={handleSaveCoords} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Latitud (WGS84)</label>
              <input
                required
                value={coordsForm.lat}
                onChange={(e) => setCoordsForm({ ...coordsForm, lat: e.target.value })}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Longitud (WGS84)</label>
              <input
                required
                value={coordsForm.lng}
                onChange={(e) => setCoordsForm({ ...coordsForm, lng: e.target.value })}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
          >
            Confirmar Ubicación Geográfica
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
