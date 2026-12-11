import { AlertTriangle, Box, CheckCircle2, Compass, Layers, Route as RouteIcon } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';
import { SanJuanRouteMap } from '../components/SanJuanRouteMap';
import { TruckCargo3DViewer } from '../components/TruckCargo3DViewer';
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
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error ejecutando motor de ruteo CVRP');
    } finally {
      setLoadingRoute(false);
    }
  };

  const canAdvanceToRouting =
    selectedPedidos.length > 0 && (modo === 'CVRP' || (bpRes !== null && bpRes.resultado.aprobado));

  const activeHoja = planRes?.hojasRuta[activeHojaIdx] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Planificación: Cubicaje 3D y Ruteo CVRP/TSP (HU-05 / HU-06)</h2>
          <p className="text-sm text-slate-500">
            Validación geométrica tridimensional (First Fit Decreasing + LIFO) y optimización cartográfica con Google OR-Tools + OpenStreetMap/Haversine.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-semibold">
          <button
            onClick={() => { setModo('SINGLE'); setPlanRes(null); }}
            className={`px-3 py-1.5 rounded-md cursor-pointer ${
              modo === 'SINGLE' ? 'bg-[#0F2A4A] text-white' : 'text-slate-600'
            }`}
          >
            Modo Asistido (1 Vehículo)
          </button>
          <button
            onClick={() => { setModo('CVRP'); setBpRes(null); }}
            className={`px-3 py-1.5 rounded-md cursor-pointer ${
              modo === 'CVRP' ? 'bg-[#0F2A4A] text-white' : 'text-slate-600'
            }`}
          >
            Modo Flota Automática (CVRP)
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Selección de Pedidos */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">1. Seleccionar Lote de Pedidos</h3>
            <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">
              {selectedPedidos.length} seleccionados
            </span>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {pedidos.length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">
                No hay pedidos pendientes. Sincronice nuevos pedidos en el módulo B2G.
              </div>
            ) : (
              pedidos.map((p) => {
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
                    className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition ${
                      checked ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePedido(p.id)}
                      className="mt-1 accent-blue-700"
                    />
                    <div className="flex-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          #{p.id} · {p.institucion?.nombre}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            p.nivelUrgencia === 'ALTA'
                              ? 'bg-red-100 text-red-700'
                              : p.nivelUrgencia === 'MEDIA'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {p.nivelUrgencia}
                        </span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {p.institucion?.departamento} · {bultos} bultos · {peso.toFixed(1)} kg
                        {sinGeo && (
                          <span className="ml-2 text-amber-700 font-semibold">⚠ Sin Geo (se aislará C-04)</span>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            {modo === 'SINGLE' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  2. Vehículo Operativo Asignado
                </label>
                <select
                  value={selectedVehiculoId}
                  onChange={(e) => {
                    setSelectedVehiculoId(Number(e.target.value));
                    setBpRes(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {vehiculos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.patente} — {v.marcaModelo} ({v.capacidadVolumetricaM3.toFixed(1)} m³ / {v.cargaUtilMaximaKg} kg)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={usarOsrm}
                onChange={(e) => setUsarOsrm(e.target.checked)}
                className="accent-blue-700"
              />
              Usar red vial real OSRM (si se desmarca o cae, opera Haversine local C-04)
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              {modo === 'SINGLE' && (
                <button
                  onClick={runCubicaje}
                  disabled={loadingBp || selectedPedidos.length === 0}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Box className="h-4 w-4" />
                  {loadingBp ? 'Calculando 3D...' : 'Simular Cubicaje 3D'}
                </button>
              )}

              <button
                onClick={runRuteo}
                disabled={loadingRoute || !canAdvanceToRouting}
                title={!canAdvanceToRouting ? 'Primero apruebe el cubicaje 3D (HU-05)' : ''}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
              >
                <Compass className="h-4 w-4" />
                {loadingRoute
                  ? 'Optimizando Ruta...'
                  : modo === 'CVRP'
                  ? 'Optimizar Flota CVRP + 3D'
                  : 'Avanzar al Ruteo Óptimo'}
              </button>
            </div>
          </div>
        </div>

        {/* Panel derecho: Resultados Cubicaje 3D y Visor */}
        <div className="lg:col-span-7 space-y-4">
          {bpRes && (
            <div className="space-y-4">
              <div
                className={`rounded-xl border p-4 ${
                  bpRes.resultado.aprobado
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-red-300 bg-red-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    {bpRes.resultado.aprobado ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        <span className="text-emerald-900">Cubicaje Aprobado — Pendiente de Ruteo</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-5 w-5 text-red-600" />
                        <span className="text-red-900">Desborde Volumétrico o de Carga Útil (C-03)</span>
                      </>
                    )}
                  </div>
                  <span className="text-xs font-mono text-slate-600">
                    {bpRes.resultado.tiempo_procesamiento_ms} ms · {bpRes.resultado.bultos_ubicados.length}/{bpRes.resultado.total_bultos} bultos
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="flex justify-between font-semibold text-slate-700 mb-1">
                      <span>Peso ({bpRes.resultado.peso_total_kg} / {bpRes.resultado.peso_maximo_kg} kg)</span>
                      <span>{bpRes.resultado.porcentaje_ocupacion_peso}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full ${bpRes.resultado.porcentaje_ocupacion_peso > 100 ? 'bg-red-600' : bpRes.resultado.porcentaje_ocupacion_peso >= 90 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                        style={{ width: `${Math.min(100, bpRes.resultado.porcentaje_ocupacion_peso)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-semibold text-slate-700 mb-1">
                      <span>Volumen ({bpRes.resultado.volumen_ocupado_m3} / {bpRes.resultado.volumen_maximo_m3} m³)</span>
                      <span>{bpRes.resultado.porcentaje_ocupacion_volumen}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full ${bpRes.resultado.porcentaje_ocupacion_volumen > 100 ? 'bg-red-600' : bpRes.resultado.porcentaje_ocupacion_volumen >= 90 ? 'bg-amber-500' : 'bg-blue-600'}`}
                        style={{ width: `${Math.min(100, bpRes.resultado.porcentaje_ocupacion_volumen)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {bpRes.resultado.sugerencia && (
                  <p className="mt-3 text-xs font-medium text-red-800 bg-white/70 rounded-lg p-2.5 border border-red-200">
                    {bpRes.resultado.sugerencia}
                  </p>
                )}
              </div>

              <TruckCargo3DViewer
                largoCm={bpRes.vehiculo.largoCajaCm}
                anchoCm={bpRes.vehiculo.anchoCajaCm}
                altoCm={bpRes.vehiculo.altoCajaCm}
                bultos={bpRes.resultado.bultos_ubicados}
                distribucionEjes={bpRes.resultado.distribucion_ejes}
                pesoMaxEjeKg={bpRes.vehiculo.pesoMaximoEjeKg}
                titulo={`Estiba 3D — ${bpRes.vehiculo.patente} (${bpRes.vehiculo.marcaModelo})`}
              />
            </div>
          )}

          {!bpRes && !planRes && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500 space-y-2">
              <Layers className="h-10 w-10 mx-auto text-slate-300" />
              <div className="text-sm font-semibold text-slate-700">
                Seleccioná los pedidos y ejecutá el Cubicaje 3D o la Optimización CVRP
              </div>
              <p className="text-xs max-w-md mx-auto">
                Acá vas a ver el simulador 3D interactivo de carga dentro de la caja del camión y el mapa optimizado de escuelas de San Juan.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Resultado Ruteo CVRP / TSP */}
      {planRes && (
        <div className="space-y-5 border-t border-slate-200 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <RouteIcon className="h-5 w-5 text-emerald-600" />
              <h3 className="text-lg font-bold text-slate-900">
                Rutas Óptimas Generadas ({planRes.hojasRuta.length} vehículo{planRes.hojasRuta.length > 1 ? 's' : ''})
              </h3>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                Matriz: {planRes.fuenteMatriz}
              </span>
              <span className="rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1">
                Distancia CVRP: {planRes.distanciaTotalFlotaKm} km
              </span>
              {planRes.ahorroKmPct !== undefined && planRes.ahorroKmPct > 0 && (
                <span className="rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 px-3 py-1">
                  Ahorro vs. Manual: -{planRes.ahorroKmPct}% ({planRes.distanciaManualReferenciaKm} km)
                </span>
              )}
              <span className="rounded-full bg-blue-50 text-blue-800 px-3 py-1">
                Cómputo: {planRes.tiempoProcesamientoMs} ms
              </span>
            </div>
          </div>

          {planRes.pedidosAislados.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Nodos aislados preventivamente por Contingencia C-04 (sin geolocalización verificada):
              </div>
              {planRes.pedidosAislados.map((a) => (
                <div key={a.pedidoId}>
                  • Pedido #{a.pedidoId} — <strong>{a.institucionNombre}</strong> (CUE {a.cue}): corrija sus coordenadas en el módulo <em>Pedidos / Instituciones</em>.
                </div>
              ))}
            </div>
          )}

          <SanJuanRouteMap
            hojas={planRes.hojasRuta}
            manualGeoJson={planRes.geometriaManualGeoJson}
            manualKm={planRes.distanciaManualReferenciaKm}
            height={420}
          />

          {/* Selector de hoja de ruta generada para inspeccionar su estiba 3D LIFO y paradas */}
          {planRes.hojasRuta.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {planRes.hojasRuta.map((h, i) => (
                <button
                  key={h.id}
                  onClick={() => setActiveHojaIdx(i)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
                    activeHojaIdx === i
                      ? 'bg-[#0F2A4A] text-white border-[#0F2A4A]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Hoja #{h.id} · {h.vehiculo?.patente} ({h.paradas.length} escuelas · {h.distanciaTotalKm} km)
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
              titulo={`Plan de Estiba 3D LIFO — Hoja #${activeHoja.id} (${activeHoja.vehiculo.patente})`}
            />
          )}
        </div>
      )}
    </div>
  );
};
