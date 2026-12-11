import { ShieldAlert, Unlock } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { AuthUser, EventoAuditoria } from '../types';

interface AdminUserRow {
  id: string;
  email: string;
  nombreCompleto: string;
  rolNombre: string;
  activo: boolean;
  intentosFallidos: number;
  bloqueadoHasta: string | null;
  ultimoAccesoEn: string | null;
}

export const AuditoriaPage: React.FC<{ user: AuthUser }> = ({ user }) => {
  const [eventos, setEventos] = useState<EventoAuditoria[]>([]);
  const [usuarios, setUsuarios] = useState<AdminUserRow[]>([]);

  const load = async () => {
    const ev = await apiRequest<EventoAuditoria[]>('/auditoria?limit=100');
    setEventos(ev);
    if (user.rol === 'ADMINISTRADOR') {
      setUsuarios(await apiRequest<AdminUserRow[]>('/usuarios'));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const unlock = async (id: string) => {
    await apiRequest(`/usuarios/${id}/desbloquear`, { method: 'PATCH' });
    await load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Auditoría Transversal y Seguridad (OWASP / C-06)</h2>
        <p className="text-sm text-slate-500">
          Registro cronológico inmutable de eventos de seguridad y operaciones logísticas para rendición de cuentas.
        </p>
      </div>

      {user.rol === 'ADMINISTRADOR' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2 text-xs font-bold uppercase text-slate-600">
            <ShieldAlert className="h-4 w-4 text-[#0F2A4A]" />
            Gestión de Cuentas y Desbloqueo Preventivo (Contingencia C-06)
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2.5">Usuario</th>
                <th className="px-4 py-2.5">Rol</th>
                <th className="px-4 py-2.5">Intentos Fallidos</th>
                <th className="px-4 py-2.5">Estado Cuenta</th>
                <th className="px-4 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usuarios.map((u) => {
                const locked = u.bloqueadoHasta && new Date(u.bloqueadoHasta).getTime() > Date.now();
                return (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{u.nombreCompleto}</div>
                      <div className="text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{u.rolNombre}</td>
                    <td className="px-4 py-2.5 font-mono">{u.intentosFallidos}</td>
                    <td className="px-4 py-2.5">
                      {locked ? (
                        <span className="rounded-full bg-red-100 text-red-700 px-2 py-0.5 font-bold">BLOQUEADA</span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 font-bold">ACTIVA</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {(locked || u.intentosFallidos > 0) && (
                        <button
                          onClick={() => unlock(u.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-600 text-white px-2.5 py-1 font-semibold cursor-pointer"
                        >
                          <Unlock className="h-3.5 w-3.5" /> Desbloquear
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-600">
          Registro de Eventos Auditables ({eventos.length})
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-2.5">Fecha/Hora</th>
              <th className="px-4 py-2.5">Operación</th>
              <th className="px-4 py-2.5">Usuario</th>
              <th className="px-4 py-2.5">Recurso</th>
              <th className="px-4 py-2.5">Resultado</th>
              <th className="px-4 py-2.5">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {eventos.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-mono whitespace-nowrap text-slate-500">
                  {new Date(e.ejecutadoEn).toLocaleString('es-AR')}
                </td>
                <td className="px-4 py-2.5 font-bold text-slate-800">{e.tipoOperacion}</td>
                <td className="px-4 py-2.5 text-slate-600">{e.usuarioEmail ?? 'Sistema'}</td>
                <td className="px-4 py-2.5 font-mono text-slate-600">
                  {e.recursoAfectado}{e.recursoId ? `#${e.recursoId}` : ''}
                </td>
                <td className="px-4 py-2.5">
                  <span className={`rounded-full px-2 py-0.5 font-bold text-[10px] ${
                    e.resultado === 'EXITO'
                      ? 'bg-emerald-100 text-emerald-700'
                      : e.resultado === 'DENEGADO'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-red-100 text-red-700'
                  }`}>
                    {e.resultado}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-slate-600">{e.observaciones}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
