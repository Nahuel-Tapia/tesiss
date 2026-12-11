import { Pencil, Plus, Trash2, Truck, Wrench } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../api/client';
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
        await apiRequest(`/vehiculos/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        await apiRequest('/vehiculos', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ ...form, patente: '', marcaModelo: '' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar el vehículo');
    }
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Gestión Integral de Flota Vehicular (HU-02)</h2>
          <p className="text-sm text-slate-500">
            Registro de unidades con dimensiones interiores 3D (L×A×H) y límites legales de carga útil para Bin Packing y CVRP.
          </p>
        </div>
        <button
          onClick={() => {
            setEditingId(null);
            setShowForm((s) => !s);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2A4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163B68] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Cerrar Formulario' : 'Registrar Vehículo'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {editingId !== null ? `Modificar Unidad #${editingId} (${form.patente})` : 'Alta de Nueva Unidad de Transporte'}
            </h3>
            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
              Volumen calculado: {volPreview} m³
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Patente (Única) *</label>
              <input
                required
                value={form.patente}
                onChange={(e) => setForm({ ...form, patente: e.target.value.toUpperCase() })}
                placeholder="Ej. AG945SJ"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Marca y Modelo *</label>
              <input
                required
                value={form.marcaModelo}
                onChange={(e) => setForm({ ...form, marcaModelo: e.target.value })}
                placeholder="Ej. Iveco Daily 70C17 Furgón"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tara (Peso vacío kg) *</label>
              <input type="number" required min={500} value={form.taraKg} onChange={(e) => setForm({ ...form, taraKg: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Carga Útil Máxima (kg) *</label>
              <input type="number" required min={100} value={form.cargaUtilMaximaKg} onChange={(e) => setForm({ ...form, cargaUtilMaximaKg: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Peso Máx. por Eje (kg) *</label>
              <input type="number" required min={500} value={form.pesoMaximoEjeKg} onChange={(e) => setForm({ ...form, pesoMaximoEjeKg: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Largo Interior Caja (cm) *</label>
              <input type="number" required min={100} value={form.largoCajaCm} onChange={(e) => setForm({ ...form, largoCajaCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ancho Interior Caja (cm) *</label>
              <input type="number" required min={100} value={form.anchoCajaCm} onChange={(e) => setForm({ ...form, anchoCajaCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Alto Interior Caja (cm) *</label>
              <input type="number" required min={100} value={form.altoCajaCm} onChange={(e) => setForm({ ...form, altoCajaCm: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">
              Cancelar
            </button>
            <button type="submit" className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-5 py-2 text-sm font-semibold text-white cursor-pointer">
              Guardar Unidad
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Patente / Unidad</th>
              <th className="px-4 py-3">Dimensiones 3D Caja</th>
              <th className="px-4 py-3">Volumen Útil</th>
              <th className="px-4 py-3">Carga Útil / Tara</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Cargando flota...</td></tr>
            ) : vehiculos.map((v) => (
              <tr key={v.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700">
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
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {v.capacidadVolumetricaM3.toFixed(2)} m³
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">
                  <div><strong>{v.cargaUtilMaximaKg} kg</strong> útil</div>
                  <div className="text-slate-400">Tara: {v.taraKg} kg · Eje: {v.pesoMaximoEjeKg} kg</div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    v.estado === 'OPERATIVO'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}>
                    {v.estado === 'OPERATIVO' ? 'Operativo' : 'En Taller'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      onClick={() => openEdit(v)}
                      title="Editar dimensiones / capacidades"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => toggleEstado(v)}
                      title="Alternar Operativo / En Taller"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      {v.estado === 'OPERATIVO' ? 'A Taller' : 'Habilitar'}
                    </button>
                    <button
                      onClick={() => handleDelete(v)}
                      title="Baja lógica"
                      className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
