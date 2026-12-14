import {
  BarChart3,
  CheckCircle2,
  Download,
  FlaskConical,
  Fuel,
  Leaf,
  Play,
  SlidersHorizontal,
  TrendingDown,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';
import { AlertBanner, Badge, Card, PageHeader, StatTile } from '../components/ui/Primitives';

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
  tasa_exito_pct: number;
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

  const [showParams, setShowParams] = useState(false);
  const [roi, setRoi] = useState<RoutingBenchmarkRes | null>(null);
  const [qa, setQa] = useState<VisionQaRes | null>(null);
  const [loadingRoi, setLoadingRoi] = useState(false);
  const [loadingQa, setLoadingQa] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runRoi = async (override = params) => {
    setLoadingRoi(true);
    setError(null);
    try {
      setRoi(
        await apiRequest<RoutingBenchmarkRes>('/benchmark/routing', {
          method: 'POST',
          body: JSON.stringify(override),
        })
      );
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
      setQa(await apiRequest<VisionQaRes>('/benchmark/vision-qa', { method: 'POST' }));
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
    <div className="space-y-5">
      <PageHeader
        title="Impacto Económico (ROI) y Pruebas QA"
        subtitle="Simulación real Manual vs. CVRP en escuelas de San Juan y validación de precisión OpenCV."
        actions={
          <button
            onClick={() => setShowParams((s) => !s)}
            className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showParams ? 'Ocultar Parámetros' : 'Ajustar Supuestos'}
          </button>
        }
      />

      {error && (
        <AlertBanner tone="danger" onClose={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      {/* SECCIÓN 1: ROI ECONÓMICO */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-brand-900" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Despacho Manual vs. CVRP OR-Tools
            </h2>
          </div>
          <button
            onClick={() => runRoi()}
            disabled={loadingRoi}
            className="h-9 px-3.5 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            {loadingRoi ? 'Calculando...' : 'Recalcular'}
          </button>
        </div>

        {showParams && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-600 mb-1">Gasoil (AR$/L)</label>
              <input type="number" value={params.precioCombustibleArs} onChange={(e) => setParams({ ...params, precioCombustibleArs: Number(e.target.value) })} className="w-full h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Consumo (L/100km)</label>
              <input type="number" step="0.5" value={params.consumoLitros100km} onChange={(e) => setParams({ ...params, consumoLitros100km: Number(e.target.value) })} className="w-full h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Despachos / Mes</label>
              <input type="number" value={params.viajesMensualesEstimados} onChange={(e) => setParams({ ...params, viajesMensualesEstimados: Number(e.target.value) })} className="w-full h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">VPS Mensual (AR$)</label>
              <input type="number" value={params.costoVpsMensualArs} onChange={(e) => setParams({ ...params, costoVpsMensualArs: Number(e.target.value) })} className="w-full h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono" />
            </div>
          </div>
        )}

        {roi && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatTile
                label="Ahorro km"
                value={`-${roi.por_despacho.ahorro_pct}%`}
                hint={`${roi.por_despacho.km_manual} → ${roi.por_despacho.km_sistema} km`}
                tone="emerald"
                icon={<TrendingDown className="h-4 w-4" />}
              />
              <StatTile
                label="Ahorro / Mes"
                value={ars(roi.proyeccion_mensual.ahorro_bruto_ars)}
                hint={`Cubre ${roi.proyeccion_mensual.cobertura_vps_x}× el VPS`}
                tone="sky"
                icon={<Fuel className="h-4 w-4" />}
              />
              <StatTile
                label="Neto Anual"
                value={ars(roi.proyeccion_anual.ahorro_neto_anual_ars)}
                hint={`${roi.escenario.cantidad_escuelas} escuelas verificadas`}
                tone="default"
              />
              <StatTile
                label="CO₂ Evitado"
                value={`${roi.proyeccion_anual.co2_evitado_anual_kg} kg`}
                hint="Reducción anual"
                tone="emerald"
                icon={<Leaf className="h-4 w-4" />}
              />
            </div>

            {/* Gráfico de barras comparativo */}
            <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Gasto Mensual de Combustible (Manual vs. Sistema)
              </div>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1 gap-2">
                    <span className="text-slate-700 truncate">Manual ({roi.proyeccion_mensual.km_manual} km)</span>
                    <span className="font-mono text-rose-700 shrink-0">
                      {ars(roi.proyeccion_mensual.costo_combustible_manual_ars)}
                    </span>
                  </div>
                  <div className="h-5 rounded-lg bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-lg transition-all duration-500"
                      style={{ width: `${(roi.proyeccion_mensual.costo_combustible_manual_ars / maxCost) * 100}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-bold mb-1 gap-2">
                    <span className="text-slate-700 truncate">Sistema CVRP ({roi.proyeccion_mensual.km_sistema} km)</span>
                    <span className="font-mono text-emerald-700 shrink-0">
                      {ars(roi.proyeccion_mensual.costo_combustible_sistema_ars)}
                    </span>
                  </div>
                  <div className="h-5 rounded-lg bg-slate-200 overflow-hidden">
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
      </Card>

      {/* SECCIÓN 2: BATERÍA QA DE VISIÓN ARTIFICIAL */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-brand-700" />
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Batería QA OpenCV + ArUco (10 Cajas)
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Comprueba en vivo error &lt; 5% (RNF-02) y latencia &lt; 3s (RNF-01).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={runQa}
              disabled={loadingQa}
              className="h-10 px-4 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              {loadingQa ? 'Ejecutando...' : 'Ejecutar 10 Pruebas'}
            </button>
            {qa && (
              <button
                onClick={exportQaCsv}
                className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> CSV Tesis
              </button>
            )}
          </div>
        </div>

        {qa && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <StatTile label="Aprobados" value={`${qa.aprobados_qa}/${qa.total_casos}`} hint={`${qa.tasa_exito_pct}% éxito`} tone="emerald" />
              <StatTile label="Error Medio" value={`${qa.error_medio_global_pct}%`} hint={`Máx ${qa.error_maximo_pct}%`} />
              <StatTile label="Latencia" value={`${qa.latencia_media_ms} ms`} hint={`Máx ${qa.latencia_maxima_ms} ms`} />
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 flex flex-col justify-center gap-1.5 font-bold text-emerald-800">
                <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> RNF-01 (&lt; 3s)</span>
                <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> RNF-02 (&lt; 5%)</span>
              </div>
            </div>

            {/* Cards Mobile (< md) */}
            <div className="md:hidden space-y-2">
              {qa.casos.map((c) => (
                <div key={c.caso_id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">#{c.caso_id} {c.etiqueta}</span>
                    <Badge tone={c.cumple_qa ? 'success' : 'danger'}>
                      {c.cumple_qa ? 'OK' : 'FALLA'}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-600">
                    <div>Real: {c.real_cm.ancho_cm}×{c.real_cm.profundidad_cm}×{c.real_cm.alto_cm}</div>
                    <div className="font-semibold text-slate-900">CV: {c.medido_cm.ancho_cm}×{c.medido_cm.profundidad_cm}×{c.medido_cm.alto_cm}</div>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span className="font-semibold text-emerald-700">Error: {c.error_promedio_pct}%</span>
                    <span className="font-mono">{c.tiempo_ms} ms</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Tabla Desktop (>= md) */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Insumo Escolar</th>
                    <th className="px-3 py-2">Real (cm)</th>
                    <th className="px-3 py-2">Medido OpenCV (cm)</th>
                    <th className="px-3 py-2">Error</th>
                    <th className="px-3 py-2">Tiempo</th>
                    <th className="px-3 py-2">QA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {qa.casos.map((c) => (
                    <tr key={c.caso_id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono text-slate-400">{c.caso_id}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{c.etiqueta}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">
                        {c.real_cm.ancho_cm}×{c.real_cm.profundidad_cm}×{c.real_cm.alto_cm}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                        {c.medido_cm.ancho_cm}×{c.medido_cm.profundidad_cm}×{c.medido_cm.alto_cm}
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-emerald-700">{c.error_promedio_pct}%</td>
                      <td className="px-3 py-2 font-mono text-slate-500">{c.tiempo_ms} ms</td>
                      <td className="px-3 py-2">
                        <Badge tone={c.cumple_qa ? 'success' : 'danger'}>
                          {c.cumple_qa ? 'Aprobado' : 'Rechazado'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
