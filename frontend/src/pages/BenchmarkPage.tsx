import { BarChart3, CheckCircle2, Download, FlaskConical, Fuel, Leaf, Play, TrendingDown } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';

interface RoutingBenchmarkRes {
  fuente_matriz: 'OSRM' | 'HAVERSINE';
  escenario: {
    cantidad_escuelas: number;
    cantidad_vehiculos_usados: number;
    viajes_mensuales_estimados: number;
    precio_combustible_ars: number;
    consumo_litros_100km: number;
    costo_vps_mensual_ars: number;
  };
  por_despacho: {
    km_manual: number;
    km_sistema: number;
    km_ahorrados: number;
    ahorro_pct: number;
  };
  proyeccion_mensual: {
    km_manual: number;
    km_sistema: number;
    km_ahorrados: number;
    litros_manual: number;
    litros_sistema: number;
    litros_ahorrados: number;
    costo_combustible_manual_ars: number;
    costo_combustible_sistema_ars: number;
    ahorro_bruto_ars: number;
    ahorro_neto_ars: number;
    cobertura_vps_x: number;
  };
  proyeccion_anual: {
    ahorro_neto_anual_ars: number;
    co2_evitado_anual_kg: number;
  };
  tiempo_procesamiento_ms: number;
}

interface VisionQaRes {
  total_casos: number;
  aprobados_qa: number;
  tasa_exito_pct: float;
  error_medio_global_pct: number;
  error_maximo_pct: number;
  latencia_media_ms: number;
  latencia_maxima_ms: number;
  cumple_rnf01_3s: boolean;
  cumple_rnf02_5pct: boolean;
  casos: Array<{
    caso_id: number;
    etiqueta: string;
    real_cm: { ancho_cm: number; profundidad_cm: number; alto_cm: number };
    medido_cm: { ancho_cm: number; profundidad_cm: number; alto_cm: number };
    error_ancho_pct: number;
    error_prof_pct: number;
    error_alto_pct: number;
    error_promedio_pct: number;
    tiempo_ms: number;
    cumple_qa: boolean;
  }>;
}

type float = number;

const ars = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

export const BenchmarkPage: React.FC = () => {
  const [params, setParams] = useState({
    precioCombustibleArs: 1350,
    consumoLitros100km: 14.5,
    viajesMensualesEstimados: 44,
    costoVpsMensualArs: 75000,
    usarOsrm: false,
  });

  const [roi, setRoi] = useState<RoutingBenchmarkRes | null>(null);
  const [qa, setQa] = useState<VisionQaRes | null>(null);
  const [loadingRoi, setLoadingRoi] = useState(false);
  const [loadingQa, setLoadingQa] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runRoi = async (override = params) => {
    setLoadingRoi(true);
    setError(null);
    try {
      const res = await apiRequest<RoutingBenchmarkRes>('/benchmark/routing', {
        method: 'POST',
        body: JSON.stringify(override),
      });
      setRoi(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error ejecutando benchmark económico');
    } finally {
      setLoadingRoi(false);
    }
  };

  const runQa = async () => {
    setLoadingQa(true);
    setError(null);
    try {
      const res = await apiRequest<VisionQaRes>('/benchmark/vision-qa', { method: 'POST' });
      setQa(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error ejecutando batería QA OpenCV');
    } finally {
      setLoadingQa(false);
    }
  };

  useEffect(() => {
    runRoi();
  }, []);

  const exportQaCsv = () => {
    if (!qa) return;
    const header = [
      'caso_id',
      'articulo',
      'real_ancho_cm',
      'real_prof_cm',
      'real_alto_cm',
      'medido_ancho_cm',
      'medido_prof_cm',
      'medido_alto_cm',
      'error_promedio_pct',
      'tiempo_ms',
      'cumple_qa',
    ].join(',');
    const rows = qa.casos.map((c) =>
      [
        c.caso_id,
        `"${c.etiqueta}"`,
        c.real_cm.ancho_cm,
        c.real_cm.profundidad_cm,
        c.real_cm.alto_cm,
        c.medido_cm.ancho_cm,
        c.medido_cm.profundidad_cm,
        c.medido_cm.alto_cm,
        c.error_promedio_pct,
        c.tiempo_ms,
        c.cumple_qa ? 'SI' : 'NO',
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'resultados-qa-vision-tesis-sanjuan.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const maxCost = roi
    ? Math.max(roi.proyeccion_mensual.costo_combustible_manual_ars, roi.proyeccion_mensual.costo_combustible_sistema_ars, 1)
    : 1;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Analítica de Impacto Económico (ROI) y Pruebas Empíricas QA
        </h2>
        <p className="text-sm text-slate-500">
          Resultados reproducibles en vivo para sustentar la Factibilidad Económica (Figura 2) y el Capítulo de Validación Experimental de la tesis.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {/* SECCIÓN 1: BENCHMARK ECONÓMICO MANUAL VS CVRP */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#0F2A4A]" />
            <h3 className="text-base font-bold text-slate-900">
              Comparativa Real: Despacho Manual vs. Motor CVRP OR-Tools (Escuelas de San Juan)
            </h3>
          </div>
          <button
            onClick={() => runRoi()}
            disabled={loadingRoi}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F2A4A] hover:bg-[#163B68] px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {loadingRoi ? 'Calculando...' : 'Recalcular Simulación'}
          </button>
        </div>

        {/* Parámetros auditables */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Gasoil San Juan (AR$ / L)</label>
            <input
              type="number"
              value={params.precioCombustibleArs}
              onChange={(e) => setParams({ ...params, precioCombustibleArs: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Consumo Flota (L / 100 km)</label>
            <input
              type="number"
              step="0.5"
              value={params.consumoLitros100km}
              onChange={(e) => setParams({ ...params, consumoLitros100km: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Despachos / Mes</label>
            <input
              type="number"
              value={params.viajesMensualesEstimados}
              onChange={(e) => setParams({ ...params, viajesMensualesEstimados: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Costo VPS Mensual (AR$)</label>
            <input
              type="number"
              value={params.costoVpsMensualArs}
              onChange={(e) => setParams({ ...params, costoVpsMensualArs: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono"
            />
          </div>
        </div>

        {roi && (
          <div className="space-y-5">
            {/* Tarjetas KPI */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <TrendingDown className="h-4 w-4" /> Reducción de Kilometraje
                </div>
                <div className="mt-1.5 text-2xl font-bold text-emerald-900">-{roi.por_despacho.ahorro_pct}%</div>
                <div className="text-xs text-emerald-700 mt-0.5">
                  {roi.por_despacho.km_manual} km → {roi.por_despacho.km_sistema} km por despacho
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                  <Fuel className="h-4 w-4" /> Ahorro Mensual Combustible
                </div>
                <div className="mt-1.5 text-2xl font-bold text-[#0F2A4A]">
                  {ars(roi.proyeccion_mensual.ahorro_bruto_ars)}
                </div>
                <div className="text-xs text-blue-700 mt-0.5">
                  {roi.proyeccion_mensual.litros_ahorrados} L ahorrados · Cubre {roi.proyeccion_mensual.cobertura_vps_x}× el VPS
                </div>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
                <div className="text-xs font-semibold text-indigo-800">Ahorro Neto Anual (Post-VPS)</div>
                <div className="mt-1.5 text-2xl font-bold text-indigo-900">
                  {ars(roi.proyeccion_anual.ahorro_neto_anual_ars)}
                </div>
                <div className="text-xs text-indigo-700 mt-0.5">
                  Sobre {roi.escenario.cantidad_escuelas} escuelas verificadas ({roi.fuente_matriz})
                </div>
              </div>

              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-800">
                  <Leaf className="h-4 w-4" /> Huella de Carbono Evitada
                </div>
                <div className="mt-1.5 text-2xl font-bold text-teal-900">
                  {roi.proyeccion_anual.co2_evitado_anual_kg} kg CO₂
                </div>
                <div className="text-xs text-teal-700 mt-0.5">Emisiones evitadas al año (2.68 kg/L)</div>
              </div>
            </div>

            {/* Gráfico de barras auditable (Reemplazo de Figura 2 de la tesis) */}
            <div className="rounded-xl border border-slate-200 p-5 bg-slate-50/50 space-y-3">
              <div className="text-xs font-bold uppercase text-slate-600">
                Costo Operativo Mensual de Combustible — Despacho Manual vs. Sistema Inteligente (AR$)
              </div>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700">
                      Metodología Manual Empírica ({roi.proyeccion_mensual.km_manual} km/mes · {roi.proyeccion_mensual.litros_manual} L)
                    </span>
                    <span className="font-mono text-red-700">
                      {ars(roi.proyeccion_mensual.costo_combustible_manual_ars)}
                    </span>
                  </div>
                  <div className="h-7 rounded-lg bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-red-500/85 rounded-lg transition-all duration-500"
                      style={{ width: `${(roi.proyeccion_mensual.costo_combustible_manual_ars / maxCost) * 100}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700">
                      Sistema Inteligente CVRP + 3D Bin Packing ({roi.proyeccion_mensual.km_sistema} km/mes · {roi.proyeccion_mensual.litros_sistema} L)
                    </span>
                    <span className="font-mono text-emerald-700">
                      {ars(roi.proyeccion_mensual.costo_combustible_sistema_ars)}
                    </span>
                  </div>
                  <div className="h-7 rounded-lg bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-lg transition-all duration-500"
                      style={{ width: `${(roi.proyeccion_mensual.costo_combustible_sistema_ars / maxCost) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* SECCIÓN 2: BATERÍA QA DE VISIÓN ARTIFICIAL (10 CAJAS REALES OPENCV + ARUCO) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">
                Batería Empírica de Calidad QA — Motor OpenCV + ArUco (10 Insumos Escolares)
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Valida automáticamente 10 cajas de distintos tamaños y ángulos contra RNF-01 (&lt; 3000 ms) y RNF-02 (error &lt; 5%).
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={runQa}
              disabled={loadingQa}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {loadingQa ? 'Ejecutando 10 pruebas OpenCV...' : 'Ejecutar Batería QA (10 Cajas)'}
            </button>
            {qa && (
              <button
                onClick={exportQaCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Exportar CSV Tesis
              </button>
            )}
          </div>
        </div>

        {qa && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <div className="text-emerald-700 font-semibold">Tasa de Aprobación QA</div>
                <div className="text-xl font-bold text-emerald-900 mt-0.5">
                  {qa.aprobados_qa}/{qa.total_casos} ({qa.tasa_exito_pct}%)
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-600 font-semibold">Error Relativo Medio / Máx</div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">
                  {qa.error_medio_global_pct}% <span className="text-xs font-normal text-slate-500">(máx {qa.error_maximo_pct}%)</span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="text-slate-600 font-semibold">Latencia Media / Máx</div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">
                  {qa.latencia_media_ms} ms <span className="text-xs font-normal text-slate-500">(máx {qa.latencia_maxima_ms} ms)</span>
                </div>
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 flex flex-col justify-center gap-1">
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> RNF-01 (&lt; 3s): {qa.cumple_rnf01_3s ? 'CUMPLE' : 'FALLA'}
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> RNF-02 (&lt; 5%): {qa.cumple_rnf02_5pct ? 'CUMPLE' : 'FALLA'}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Insumo Escolar</th>
                    <th className="px-3 py-2">Real (A×P×H cm)</th>
                    <th className="px-3 py-2">Medido OpenCV (cm)</th>
                    <th className="px-3 py-2">Error Medio</th>
                    <th className="px-3 py-2">Tiempo</th>
                    <th className="px-3 py-2">QA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {qa.casos.map((c) => (
                    <tr key={c.caso_id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono text-slate-500">{c.caso_id}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{c.etiqueta}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">
                        {c.real_cm.ancho_cm} × {c.real_cm.profundidad_cm} × {c.real_cm.alto_cm}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                        {c.medido_cm.ancho_cm} × {c.medido_cm.profundidad_cm} × {c.medido_cm.alto_cm}
                      </td>
                      <td className="px-3 py-2 font-mono text-emerald-700 font-semibold">{c.error_promedio_pct}%</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{c.tiempo_ms} ms</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 font-bold text-[10px] ${
                          c.cumple_qa ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                        }`}>
                          {c.cumple_qa ? 'APROBADO' : 'RECHAZADO'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
