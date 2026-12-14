import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  Compass,
  Route as RouteIcon,
  Truck,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';
import { SanJuanRouteMap } from '../components/SanJuanRouteMap';
import { TruckCargo3DViewer } from '../components/TruckCargo3DViewer';
import { AlertBanner, EmptyState, PageHeader, StatusBadge } from '../components/ui/Primitives';
import { BinPackingResult, HojaRuta, Pedido, Vehiculo } from '../types';

interface PlanResult {
  fuenteMatriz: 'OSRM' | 'HAVERSINE';
  distanciaTotalFlotaKm: number;
  distanciaManualReferenciaKm?: number;
  ahorroKmPct?: number;
  geometriaManualGeoJson?: { type: 'LineString'; coordinates: number[][] } | null;
  tiempoProcesamientoMs: number;
  hojasRuta: HojaRuta[];
  pedidosAislados: Array<{
    pedidoId: number;
    institucionId: number;
    institucionNombre: string;
    cue: string;
    motivo: string;
  }>;
  pedidosNoAsignados: number[];
}

export const PlanificacionPage: React.FC = () => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [selectedPedidos, setSelectedPedidos] = useState<number[]>([]);
  const [modo, setModo] = useState<'SINGLE' | 'CVRP'>('SINGLE');
  const [selectedVehiculoId, setSelectedVehiculoId] = useState<number>(1);
  const [usarOsrm, setUsarOsrm] = useState<boolean>(true);

  const [bpRes, setBpRes] = useState<{ vehiculo: Vehiculo; resultado: BinPackingResult } | null>(null);
  const [planRes, setPlanRes] = useState<PlanResult | null>(null);
  const [activeHojaIdx, setActiveHojaIdx] = useState(0);

  const [loadingBp, setLoadingBp] = useState(false);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const [p, v] = await Promise.all([
      apiRequest<Pedido[]>('/pedidos'),
      apiRequest<Vehiculo[]>('/vehiculos?estado=OPERATIVO'),
    ]);
    const disponibles = p.filter((x) => x.estado === 'PENDIENTE' || x.estado === 'CUBICAJE_APROBADO');
    setPedidos(disponibles);
    setVehiculos(v);
    if (v.length > 0 && !v.some((item) => item.id === selectedVehiculoId)) {
      setSelectedVehiculoId(v[0].id);
    }
    if (selectedPedidos.length === 0 && disponibles.length > 0) {
      setSelectedPedidos(disponibles.slice(0, 4).map((x) => x.id));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resumenSeleccion = useMemo(() => {
    let bultos = 0;
    let pesoKg = 0;
    let volM3 = 0;
    for (const p of pedidos) {
      if (!selectedPedidos.includes(p.id)) continue;
      for (const d of p.detalles) {
        bultos += d.cantidad;
        if (d.dimensionVigente) {
          pesoKg += d.cantidad * d.dimensionVigente.pesoUnitarioKg;
          volM3 += (d.cantidad * d.dimensionVigente.volumenCm3) / 1_000_000;
        }
      }
    }
    return { bultos, pesoKg: Number(pesoKg.toFixed(1)), volM3: Number(volM3.toFixed(2)) };
  }, [pedidos, selectedPedidos]);

  const togglePedido = (id: number) => {
    setBpRes(null);
    setSelectedPedidos((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runCubicaje = async () => {
    if (selectedPedidos.length === 0) return;
    setError(null);
    setLoadingBp(true);
    try {
      const res = await apiRequest<{ vehiculo: Vehiculo; resultado: BinPackingResult }>('/planificacion/cubicaje', {
        method: 'POST',
        body: JSON.stringify({
          vehiculoId: selectedVehiculoId,
          pedidoIds: selectedPedidos,
          respetarOrdenLifo: true,
        }),
      });
      setBpRes(res);
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error ejecutando simulación 3D Bin Packing');
    } finally {
      setLoadingBp(false);
    }
  };

  const runRuteo = async () => {
    if (selectedPedidos.length === 0) return;
    setError(null);
    setLoadingRoute(true);
    try {
      const res = await apiRequest<PlanResult>('/planificacion/ruteo', {
        method: 'POST',
        body: JSON.stringify({
          pedidoIds: selectedPedidos,
          vehiculoIds: modo === 'SINGLE' ? [selectedVehiculoId] : undefined,
          usarOsrm,
        }),
      });
      setPlanRes(res);
      setActiveHojaIdx(0);
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error ejecutando motor de ruteo CVRP');
    } finally {
      setLoadingRoute(false);
    }
  };

  const activeHoja = planRes?.hojasRuta[activeHojaIdx] ?? null;

  return (
    <div className="space-y-5 pb-20 lg:pb-4">
      <PageHeader
        title="Armar Viaje: Carga 3D y Ruta"
        subtitle="Elegí las escuelas, verificá cómo entran los bultos en el camión y generá el recorrido óptimo."
        actions={
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setModo('SINGLE');
                setStep(1);
              }}
              className={`flex-1 sm:flex-none px-3 py-2 rounded-lg transition cursor-pointer ${
                modo === 'SINGLE' ? 'bg-[#0B2545] text-white' : 'text-slate-600'
              }`}
            >
              1 Vehículo
            </button>
            <button
              type="button"
              onClick={() => {
                setModo('CVRP');
                setBpRes(null);
                setStep(1);
              }}
              className={`flex-1 sm:flex-none px-3 py-2 rounded-lg transition cursor-pointer ${
                modo === 'CVRP' ? 'bg-[#0B2545] text-white' : 'text-slate-600'
              }`}
            >
              Flota Auto (CVRP)
            </button>
          </div>
        }
      />

      {/* Stepper Visual Guiado */}
      <div className="rounded-2xl border border-slate-200 bg-white p-2 sm:p-3">
        <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
          {[
            { n: 1 as const, label: '1. Pedidos', done: selectedPedidos.length > 0 && step > 1, enabled: true },
            { n: 2 as const, label: '2. Carga 3D', done: Boolean(bpRes?.resultado.aprobado) && step > 2, enabled: modo === 'SINGLE' && Boolean(bpRes) },
            { n: 3 as const, label: '3. Ruta Mapa', done: Boolean(planRes), enabled: Boolean(planRes) },
          ].map((s) => {
            const active = step === s.n;
            return (
              <button
                key={s.n}
                type="button"
                disabled={!s.enabled}
                onClick={() => s.enabled && setStep(s.n)}
                className={`h-10 rounded-xl px-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#0B2545] text-white'
                    : s.done
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-50 text-slate-600'
                }`}
              >
                {s.done && !active && <Check className="h-3.5 w-3.5" />}
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && <AlertBanner variant="error" onClose={() => setError(null)}>{error}</AlertBanner>}

      {/* ==================== PASO 1: SELECCIÓN DE PEDIDOS Y VEHÍCULO ==================== */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {/* Barra de selección rápida */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedPedidos(pedidos.filter((p) => p.nivelUrgencia === 'ALTA').map((p) => p.id))}
                  className="rounded-full bg-white border border-slate-200 hover:border-red-300 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Solo urgentes
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPedidos(pedidos.map((p) => p.id))}
                  className="rounded-full bg-white border border-slate-200 hover:border-blue-300 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Seleccionar todos ({pedidos.length})
                </button>
                {selectedPedidos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedPedidos([])}
                    className="rounded-full px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
              </div>
              <span className="text-xs font-bold text-blue-700">
                {selectedPedidos.length} elegidos
              </span>
            </div>

            {pedidos.length === 0 ? (
              <EmptyState
                icon={<Box className="h-6 w-6" />}
                title="No hay pedidos pendientes"
                description="Todos los pedidos actuales ya están en tránsito o entregados. Sincronizá nuevos pedidos desde el menú Pedidos."
              />
            ) : (
              <div className="space-y-2.5">
                {pedidos.map((p) => {
                  const checked = selectedPedidos.includes(p.id);
                  const bultos = p.detalles.reduce((s, d) => s + d.cantidad, 0);
                  const peso = p.detalles.reduce(
                    (s, d) => s + d.cantidad * (d.dimensionVigente?.pesoUnitarioKg ?? 0),
                    0
                  );
                  const sinGeo = !p.institucion?.geolocalizacionVerificada;
                  return (
                    <label
                      key={p.id}
                      className={`flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4 cursor-pointer transition active:scale-[0.99] ${
                        checked
                          ? 'border-blue-600 bg-blue-50/50 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePedido(p.id)}
                        className="mt-1 h-4 w-4 rounded accent-[#0B2545]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-bold text-slate-900 leading-snug">
                            {p.institucion?.nombre}
                          </div>
                          <StatusBadge tone={p.nivelUrgencia === 'ALTA' ? 'red' : p.nivelUrgencia === 'MEDIA' ? 'amber' : 'slate'}>
                            {p.nivelUrgencia}
                          </StatusBadge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                          <span>{p.institucion?.departamento}</span>
                          <span>·</span>
                          <span className="font-semibold text-slate-700">{bultos} bultos</span>
                          <span>·</span>
                          <span className="font-mono">{peso.toFixed(0)} kg</span>
                          {sinGeo && (
                            <StatusBadge tone="amber">
                              <AlertTriangle className="h-3 w-3" /> Sin Geo (C-04)
                            </StatusBadge>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel de configuración del viaje */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 lg:sticky lg:top-6">
              <h2 className="text-sm font-extrabold text-slate-900">Resumen del lote</h2>

              <div className="grid grid-cols-3 gap-2 text-center rounded-xl bg-slate-50 p-3 border border-slate-100">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Bultos</div>
                  <div className="text-lg font-extrabold text-slate-900">{resumenSeleccion.bultos}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Peso</div>
                  <div className="text-lg font-extrabold text-slate-900">{resumenSeleccion.pesoKg} kg</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Volumen</div>
                  <div className="text-lg font-extrabold text-slate-900">{resumenSeleccion.volM3} m³</div>
                </div>
              </div>

              {modo === 'SINGLE' ? (
                <div>
                  <label htmlFor="vehiculo-select" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Vehículo operativo
                  </label>
                  <select
                    id="vehiculo-select"
                    value={selectedVehiculoId}
                    onChange={(e) => {
                      setSelectedVehiculoId(Number(e.target.value));
                      setBpRes(null);
                    }}
                    className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium focus:border-blue-600 focus:outline-none"
                  >
                    {vehiculos.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.patente} — {v.marcaModelo} ({v.capacidadVolumetricaM3.toFixed(1)} m³ · {v.cargaUtilMaximaKg} kg)
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900 flex items-start gap-2.5">
                  <Truck className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
                  <span>
                    El motor <strong>CVRP</strong> repartirá automáticamente las escuelas entre tus{' '}
                    <strong>{vehiculos.length} vehículos operativos</strong> optimizando combustible y espacio 3D.
                  </span>
                </div>
              )}

              <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={usarOsrm}
                  onChange={(e) => setUsarOsrm(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0B2545]"
                />
                <span>Calcular por calles reales (OSRM / OpenStreetMap)</span>
              </label>

              <div className="hidden lg:block pt-1">
                {modo === 'SINGLE' ? (
                  <button
                    onClick={runCubicaje}
                    disabled={loadingBp || selectedPedidos.length === 0}
                    className="w-full h-12 rounded-xl bg-[#0B2545] hover:bg-[#133C6D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Box className="h-4 w-4" />
                    {loadingBp ? 'Simulando carga 3D...' : 'Simular Cubicaje 3D'}
                    {!loadingBp && <ArrowRight className="h-4 w-4" />}
                  </button>
                ) : (
                  <button
                    onClick={runRuteo}
                    disabled={loadingRoute || selectedPedidos.length === 0}
                    className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Compass className="h-4 w-4" />
                    {loadingRoute ? 'Calculando rutas CVRP...' : 'Optimizar Flota y Trazar Rutas'}
                    {!loadingRoute && <ArrowRight className="h-4 w-4" />}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Mobile Action Bar sobre la barra inferior */}
          <div className="lg:hidden fixed bottom-[68px] inset-x-0 z-30 px-3 pb-2 pointer-events-none">
            <div className="pointer-events-auto max-w-lg mx-auto rounded-2xl bg-[#0B2545] text-white px-4 py-3 shadow-xl flex items-center justify-between gap-3">
              <div className="text-xs">
                <div className="font-extrabold">{selectedPedidos.length} pedidos · {resumenSeleccion.bultos} bultos</div>
                <div className="text-sky-300 font-mono text-[11px]">{resumenSeleccion.pesoKg} kg · {resumenSeleccion.volM3} m³</div>
              </div>
              {modo === 'SINGLE' ? (
                <button
                  onClick={runCubicaje}
                  disabled={loadingBp || selectedPedidos.length === 0}
                  className="h-10 px-4 rounded-xl bg-white text-[#0B2545] font-extrabold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  {loadingBp ? 'Calculando...' : 'Simular 3D'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  onClick={runRuteo}
                  disabled={loadingRoute || selectedPedidos.length === 0}
                  className="h-10 px-4 rounded-xl bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  {loadingRoute ? 'Optimizando...' : 'Optimizar'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== PASO 2: RESULTADO DE CARGA 3D ==================== */}
      {step === 2 && bpRes && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" /> Cambiar pedidos o vehículo
            </button>
            {bpRes.resultado.aprobado && (
              <button
                onClick={runRuteo}
                disabled={loadingRoute}
                className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Compass className="h-4 w-4" />
                {loadingRoute ? 'Calculando ruta óptima...' : 'Avanzar al Ruteo Óptimo'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>

          <div
            className={`rounded-2xl border p-4 sm:p-5 ${
              bpRes.resultado.aprobado
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-red-300 bg-red-50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                {bpRes.resultado.aprobado ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <span className="text-emerald-950">Carga aprobada: entra perfecto en {bpRes.vehiculo.patente}</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-5 w-5 text-red-600" />
                    <span className="text-red-900">Desborde de capacidad (Contingencia C-03)</span>
                  </>
                )}
              </div>
              <span className="text-xs font-mono font-semibold text-slate-600">
                {bpRes.resultado.bultos_ubicados.length}/{bpRes.resultado.total_bultos} bultos · {bpRes.resultado.tiempo_procesamiento_ms} ms
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-white/80 rounded-xl p-3 border border-black/5">
                <div className="flex justify-between font-bold text-slate-700 mb-1.5">
                  <span>Peso ({bpRes.resultado.peso_total_kg} / {bpRes.resultado.peso_maximo_kg} kg)</span>
                  <span>{bpRes.resultado.porcentaje_ocupacion_peso}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${bpRes.resultado.porcentaje_ocupacion_peso > 100 ? 'bg-red-600' : bpRes.resultado.porcentaje_ocupacion_peso >= 90 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                    style={{ width: `${Math.min(100, bpRes.resultado.porcentaje_ocupacion_peso)}%` }}
                  />
                </div>
              </div>
              <div className="bg-white/80 rounded-xl p-3 border border-black/5">
                <div className="flex justify-between font-bold text-slate-700 mb-1.5">
                  <span>Volumen ({bpRes.resultado.volumen_ocupado_m3} / {bpRes.resultado.volumen_maximo_m3} m³)</span>
                  <span>{bpRes.resultado.porcentaje_ocupacion_volumen}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${bpRes.resultado.porcentaje_ocupacion_volumen > 100 ? 'bg-red-600' : bpRes.resultado.porcentaje_ocupacion_volumen >= 90 ? 'bg-amber-500' : 'bg-blue-600'}`}
                    style={{ width: `${Math.min(100, bpRes.resultado.porcentaje_ocupacion_volumen)}%` }}
                  />
                </div>
              </div>
            </div>

            {bpRes.resultado.sugerencia && (
              <div className="mt-3 rounded-xl bg-white p-3 border border-red-200 text-xs font-medium text-red-800">
                {bpRes.resultado.sugerencia}
              </div>
            )}
          </div>

          <TruckCargo3DViewer
            largoCm={bpRes.vehiculo.largoCajaCm}
            anchoCm={bpRes.vehiculo.anchoCajaCm}
            altoCm={bpRes.vehiculo.altoCajaCm}
            bultos={bpRes.resultado.bultos_ubicados}
            distribucionEjes={bpRes.resultado.distribucion_ejes}
            pesoMaxEjeKg={bpRes.vehiculo.pesoMaximoEjeKg}
            titulo={`Simulación 3D — ${bpRes.vehiculo.patente}`}
          />
        </div>
      )}

      {/* ==================== PASO 3: RUTA ÓPTIMA EN MAPA + PLAN LIFO ==================== */}
      {step === 3 && planRes && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" /> Armar otro viaje
            </button>
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge tone="slate">Matriz: {planRes.fuenteMatriz}</StatusBadge>
              <StatusBadge tone="emerald">
                <RouteIcon className="h-3 w-3" /> {planRes.distanciaTotalFlotaKm} km
              </StatusBadge>
              {planRes.ahorroKmPct !== undefined && planRes.ahorroKmPct > 0 && (
                <StatusBadge tone="blue">
                  Ahorro -{planRes.ahorroKmPct}% vs Manual
                </StatusBadge>
              )}
            </div>
          </div>

          {planRes.pedidosAislados.length > 0 && (
            <AlertBanner variant="warning" title="Escuelas excluidas preventivamente (Contingencia C-04)">
              {planRes.pedidosAislados.map((a) => (
                <div key={a.pedidoId}>
                  • <strong>{a.institucionNombre}</strong> (CUE {a.cue}): sin coordenadas verificadas.
                </div>
              ))}
            </AlertBanner>
          )}

          <SanJuanRouteMap
            hojas={planRes.hojasRuta}
            manualGeoJson={planRes.geometriaManualGeoJson}
            manualKm={planRes.distanciaManualReferenciaKm}
            height={380}
          />

          {planRes.hojasRuta.length > 1 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {planRes.hojasRuta.map((h, i) => (
                <button
                  key={h.id}
                  onClick={() => setActiveHojaIdx(i)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer ${
                    activeHojaIdx === i
                      ? 'bg-[#0B2545] text-white border-[#0B2545]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Hoja #{h.id} · {h.vehiculo?.patente} ({h.paradas.length} escuelas)
                </button>
              ))}
            </div>
          )}

          {activeHoja && activeHoja.vehiculo && activeHoja.planEstibaJson && (
            <TruckCargo3DViewer
              largoCm={activeHoja.vehiculo.largoCajaCm}
              anchoCm={activeHoja.vehiculo.anchoCajaCm}
              altoCm={activeHoja.vehiculo.altoCajaCm}
              bultos={activeHoja.planEstibaJson}
              titulo={`Plan de Estiba LIFO — Hoja #${activeHoja.id} (${activeHoja.vehiculo.patente})`}
            />
          )}
        </div>
      )}
    </div>
  );
};
