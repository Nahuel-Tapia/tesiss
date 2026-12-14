import { Pencil, Plus, Trash2, Truck, Wrench } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';
import {
  AlertBanner,
  Badge,
  BottomSheet,
  Card,
  PageHeader,
  SkeletonRows,
} from '../components/ui/Primitives';
import { Vehiculo } from '../types';

export const FlotaPage: React.FC = () => {
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [form, setForm] = useState({
    patente: '',
    marcaModelo: '',
    taraKg: 2800,
    cargaUtilMaximaKg: 3500,
    pesoMaximoEjeKg: 4000,
    cantidadEjes: 2,
    largoCajaCm: 480,
    anchoCajaCm: 210,
    altoCajaCm: 205,
  });

  const load = async () => {
    setLoading(true);
    try {
      setVehiculos(await apiRequest<Vehiculo[]>('/vehiculos'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error cargando flota');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const volPreview = ((form.largoCajaCm * form.anchoCajaCm * form.altoCajaCm) / 1_000_000).toFixed(2);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (editingId !== null) {
        await apiRequest(`/vehiculos/${editingId}`, { method: 'PUT', body: JSON.stringify(form) });
      } else {
        await apiRequest('/vehiculos', { method: 'POST', body: JSON.stringify(form) });
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ ...form, patente: '', marcaModelo: '' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el vehículo');
    }
  };

  const openCreate = () => {
    setError(null);
    setEditingId(null);
    setForm({
      patente: '',
      marcaModelo: '',
      taraKg: 2800,
      cargaUtilMaximaKg: 3500,
      pesoMaximoEjeKg: 4000,
      cantidadEjes: 2,
      largoCajaCm: 480,
      anchoCajaCm: 210,
      altoCajaCm: 205,
    });
    setShowForm(true);
  };

  const openEdit = (v: Vehiculo) => {
    setError(null);
    setEditingId(v.id);
    setForm({
      patente: v.patente,
      marcaModelo: v.marcaModelo,
      taraKg: v.taraKg,
      cargaUtilMaximaKg: v.cargaUtilMaximaKg,
      pesoMaximoEjeKg: v.pesoMaximoEjeKg,
      cantidadEjes: v.cantidadEjes,
      largoCajaCm: v.largoCajaCm,
      anchoCajaCm: v.anchoCajaCm,
      altoCajaCm: v.altoCajaCm,
    });
    setShowForm(true);
  };

  const toggleEstado = async (v: Vehiculo) => {
    setError(null);
    const nuevo = v.estado === 'OPERATIVO' ? 'EN_TALLER' : 'OPERATIVO';
    try {
      await apiRequest(`/vehiculos/${v.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: nuevo }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error cambiando estado');
    }
  };

  const handleDelete = async (v: Vehiculo) => {
    if (!confirm(`¿Dar de baja lógica el vehículo ${v.patente}?`)) return;
    setError(null);
    try {
      await apiRequest(`/vehiculos/${v.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo eliminar');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="Flota Vehicular"
        subtitle="Dimensiones interiores 3D de caja y capacidad útil de cada unidad para cubicaje y ruteo."
        actions={
          <button
            onClick={openCreate}
            className="h-10 px-4 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nueva Unidad
          </button>
        }
      />

      {error && (
        <AlertBanner tone="danger" onClose={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <SkeletonRows count={4} />
      ) : (
        <>
          {/* Tarjetas Mobile (< md) */}
          <div className="md:hidden space-y-2.5">
            {vehiculos.map((v) => (
              <Card key={v.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-brand-50 text-brand-900 flex items-center justify-center shrink-0">
                      <Truck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{v.patente}</div>
                      <div className="text-xs text-slate-500 truncate">{v.marcaModelo}</div>
                    </div>
                  </div>
                  <Badge tone={v.estado === 'OPERATIVO' ? 'success' : 'warning'}>
                    {v.estado === 'OPERATIVO' ? 'Operativo' : 'En Taller'}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Caja 3D</div>
                    <div className="font-mono font-semibold text-slate-800">
                      {v.largoCajaCm}×{v.anchoCajaCm}×{v.altoCajaCm} cm
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">Volumen / Útil</div>
                    <div className="font-semibold text-slate-800 tabular-nums">
                      {v.capacidadVolumetricaM3.toFixed(2)} m³ · {v.cargaUtilMaximaKg} kg
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => openEdit(v)}
                    className="flex-1 h-10 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </button>
                  <button
                    onClick={() => toggleEstado(v)}
                    className="flex-1 h-10 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Wrench className="h-3.5 w-3.5" /> {v.estado === 'OPERATIVO' ? 'A Taller' : 'Habilitar'}
                  </button>
                  <button
                    onClick={() => handleDelete(v)}
                    aria-label="Eliminar vehículo"
                    className="h-10 w-10 rounded-xl border border-rose-200 text-rose-600 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>

          {/* Tabla Desktop (>= md) */}
          <Card className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Patente / Unidad</th>
                  <th className="px-4 py-3">Caja Interior 3D</th>
                  <th className="px-4 py-3">Volumen</th>
                  <th className="px-4 py-3">Carga Útil / Tara</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehiculos.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-lg bg-brand-50 text-brand-900 flex items-center justify-center">
                          <Truck className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{v.patente}</div>
                          <div className="text-xs text-slate-500">{v.marcaModelo}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {v.largoCajaCm} × {v.anchoCajaCm} × {v.altoCajaCm} cm
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 tabular-nums">
                      {v.capacidadVolumetricaM3.toFixed(2)} m³
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 tabular-nums">
                      <div><strong>{v.cargaUtilMaximaKg} kg</strong> útil</div>
                      <div className="text-slate-400">Tara: {v.taraKg} kg · Eje: {v.pesoMaximoEjeKg} kg</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={v.estado === 'OPERATIVO' ? 'success' : 'warning'}>
                        {v.estado === 'OPERATIVO' ? 'Operativo' : 'En Taller'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openEdit(v)}
                          aria-label="Editar"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => toggleEstado(v)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          {v.estado === 'OPERATIVO' ? 'A Taller' : 'Habilitar'}
                        </button>
                        <button
                          onClick={() => handleDelete(v)}
                          aria-label="Eliminar"
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      {/* BottomSheet Alta / Edición */}
      <BottomSheet
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId !== null ? `Editar ${form.patente}` : 'Registrar Nueva Unidad'}
        subtitle={`Volumen calculado automáticamente: ${volPreview} m³`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Patente *</label>
              <input
                required
                value={form.patente}
                onChange={(e) => setForm({ ...form, patente: e.target.value.toUpperCase() })}
                placeholder="AG945SJ"
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Marca y Modelo *</label>
              <input
                required
                value={form.marcaModelo}
                onChange={(e) => setForm({ ...form, marcaModelo: e.target.value })}
                placeholder="Iveco Daily 70C17"
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Largo (cm)</label>
              <input type="number" required min={100} value={form.largoCajaCm} onChange={(e) => setForm({ ...form, largoCajaCm: Number(e.target.value) })} className="w-full h-10 rounded-xl border border-slate-300 px-2.5 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Ancho (cm)</label>
              <input type="number" required min={100} value={form.anchoCajaCm} onChange={(e) => setForm({ ...form, anchoCajaCm: Number(e.target.value) })} className="w-full h-10 rounded-xl border border-slate-300 px-2.5 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Alto (cm)</label>
              <input type="number" required min={100} value={form.altoCajaCm} onChange={(e) => setForm({ ...form, altoCajaCm: Number(e.target.value) })} className="w-full h-10 rounded-xl border border-slate-300 px-2.5 text-sm font-mono" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Tara (kg)</label>
              <input type="number" required min={500} value={form.taraKg} onChange={(e) => setForm({ ...form, taraKg: Number(e.target.value) })} className="w-full h-10 rounded-xl border border-slate-300 px-2.5 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Útil (kg)</label>
              <input type="number" required min={100} value={form.cargaUtilMaximaKg} onChange={(e) => setForm({ ...form, cargaUtilMaximaKg: Number(e.target.value) })} className="w-full h-10 rounded-xl border border-slate-300 px-2.5 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Eje (kg)</label>
              <input type="number" required min={500} value={form.pesoMaximoEjeKg} onChange={(e) => setForm({ ...form, pesoMaximoEjeKg: Number(e.target.value) })} className="w-full h-10 rounded-xl border border-slate-300 px-2.5 text-sm font-mono" />
            </div>
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
          >
            {editingId !== null ? 'Guardar Cambios' : 'Registrar Unidad'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
