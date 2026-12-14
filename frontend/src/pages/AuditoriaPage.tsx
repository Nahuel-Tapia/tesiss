import { ShieldAlert, Unlock } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client';
import { Badge, Card, PageHeader, SkeletonRows } from '../components/ui/Primitives';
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
  const [filter, setFilter] = useState<'ALL' | 'EXITO' | 'ALERTAS'>('ALL');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const ev = await apiRequest<EventoAuditoria[]>('/auditoria?limit=100');
      setEventos(ev);
      if (user.rol === 'ADMINISTRADOR') {
        setUsuarios(await apiRequest<AdminUserRow[]>('/usuarios'));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const unlock = async (id: string) => {
    await apiRequest(`/usuarios/${id}/desbloquear`, { method: 'PATCH' });
    await load();
  };

  const filteredEvents = useMemo(() => {
    if (filter === 'EXITO') return eventos.filter((e) => e.resultado === 'EXITO');
    if (filter === 'ALERTAS') return eventos.filter((e) => e.resultado !== 'EXITO');
    return eventos;
  }, [eventos, filter]);

  const resultTone = (r: EventoAuditoria['resultado']) =>
    r === 'EXITO' ? 'success' : r === 'DENEGADO' ? 'warning' : 'danger';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Auditoría y Seguridad"
        subtitle="Historial cronológico de operaciones logísticas, accesos y control de cuentas."
      />

      {user.rol === 'ADMINISTRADOR' && (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2 text-xs font-bold uppercase text-slate-600">
            <ShieldAlert className="h-4 w-4 text-brand-900" />
            Cuentas del Sistema ({usuarios.length})
          </div>
          <div className="divide-y divide-slate-100">
            {usuarios.map((u) => {
              const locked = Boolean(u.bloqueadoHasta && new Date(u.bloqueadoHasta).getTime() > Date.now());
              return (
                <div key={u.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{u.nombreCompleto}</div>
                    <div className="text-slate-500 truncate">
                      {u.email} · <span className="font-mono font-semibold text-brand-700">{u.rolNombre}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={locked ? 'danger' : 'success'}>
                      {locked ? 'Bloqueada' : 'Activa'}
                    </Badge>
                    {(locked || u.intentosFallidos > 0) && (
                      <button
                        onClick={() => unlock(u.id)}
                        className="h-8 px-2.5 rounded-lg bg-amber-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Unlock className="h-3.5 w-3.5" /> Desbloquear
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Filtros de eventos */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5">
          {(
            [
              ['ALL', `Todos (${eventos.length})`],
              ['EXITO', 'Exitosos'],
              ['ALERTAS', 'Errores / Denegados'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`h-9 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                filter === k
                  ? 'bg-brand-900 text-white border-brand-900'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <SkeletonRows count={5} />
      ) : (
        <>
          {/* Timeline Mobile (< md) */}
          <div className="md:hidden space-y-2">
            {filteredEvents.map((e) => (
              <Card key={e.id} className="p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 truncate">{e.tipoOperacion}</span>
                  <Badge tone={resultTone(e.resultado)}>{e.resultado}</Badge>
                </div>
                {e.observaciones && <p className="text-slate-600 leading-snug">{e.observaciones}</p>}
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span className="truncate">{e.usuarioEmail ?? 'Sistema'}</span>
                  <span className="font-mono shrink-0">{new Date(e.ejecutadoEn).toLocaleTimeString('es-AR')}</span>
                </div>
              </Card>
            ))}
          </div>

          {/* Tabla Desktop (>= md) */}
          <Card className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Fecha/Hora</th>
                  <th className="px-4 py-2.5">Operación</th>
                  <th className="px-4 py-2.5">Usuario</th>
                  <th className="px-4 py-2.5">Resultado</th>
                  <th className="px-4 py-2.5">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap text-slate-500">
                      {new Date(e.ejecutadoEn).toLocaleString('es-AR')}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-800">{e.tipoOperacion}</td>
                    <td className="px-4 py-2.5 text-slate-600">{e.usuarioEmail ?? 'Sistema'}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={resultTone(e.resultado)}>{e.resultado}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{e.observaciones}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
};
