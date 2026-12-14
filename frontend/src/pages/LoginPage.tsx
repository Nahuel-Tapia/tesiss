import { ArrowRight, Lock, Mail, ShieldCheck, Truck } from 'lucide-react';
import React, { useState } from 'react';
import { ApiError, apiRequest, setAccessToken } from '../api/client';
import { AlertBanner } from '../components/ui/Primitives';
import { AuthUser } from '../types';

const DEMO_ACCOUNTS = [
  {
    label: 'Coordinador',
    roleTag: 'Planificación',
    email: 'coordinador@educacion.sanjuan.gob.ar',
    desc: 'Flota, pedidos, carga 3D y rutas',
  },
  {
    label: 'Operador',
    roleTag: 'Depósito CV',
    email: 'operador@educacion.sanjuan.gob.ar',
    desc: 'Medición de bultos con cámara',
  },
  {
    label: 'Chofer',
    roleTag: 'Campo / QR',
    email: 'chofer@educacion.sanjuan.gob.ar',
    desc: 'Rutas asignadas y firma QR',
  },
  {
    label: 'Administrador',
    roleTag: 'Control total',
    email: 'admin@educacion.sanjuan.gob.ar',
    desc: 'Todos los módulos y auditoría',
  },
];

interface Props {
  onLogin: (user: AuthUser) => void;
  sessionNotice?: string | null;
}

export const LoginPage: React.FC<Props> = ({ onLogin, sessionNotice }) => {
  const [email, setEmail] = useState('coordinador@educacion.sanjuan.gob.ar');
  const [password, setPassword] = useState('Tesis2026!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (targetEmail: string, targetPassword: string) => {
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ accessToken: string; usuario: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      setAccessToken(data.accessToken);
      onLogin(data.usuario);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sistema momentáneamente fuera de servicio.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(email, password);
  };

  return (
    <div className="min-h-[100dvh] bg-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Panel institucional (compacto en móvil, columna completa en desktop) */}
      <div className="bg-brand-900 text-white px-5 py-6 lg:w-5/12 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-sky-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Ministerio de Educación · San Juan
          </div>
          <h1 className="mt-3 lg:mt-6 text-xl sm:text-2xl lg:text-4xl font-bold tracking-tight leading-snug">
            Logística Escolar Inteligente
          </h1>
          <p className="hidden lg:block mt-4 text-sm text-slate-300 leading-relaxed">
            Plataforma provincial para medición dimensional automatizada con Visión Artificial,
            cubicaje tridimensional LIFO y optimización de rutas hacia establecimientos educativos.
          </p>
        </div>

        <div className="hidden lg:grid grid-cols-3 gap-4 border-t border-white/15 pt-6 text-xs">
          <div>
            <div className="text-sky-300 font-semibold">Visión 3D</div>
            <div className="text-slate-300 mt-1">ArUco + OpenCV</div>
          </div>
          <div>
            <div className="text-sky-300 font-semibold">Estiba 3D</div>
            <div className="text-slate-300 mt-1">Bin Packing + Ejes</div>
          </div>
          <div>
            <div className="text-sky-300 font-semibold">Ruteo CVRP</div>
            <div className="text-slate-300 mt-1">OR-Tools + OSM</div>
          </div>
        </div>
      </div>

      {/* Formulario de acceso */}
      <div className="flex-1 flex items-start lg:items-center justify-center px-4 py-6 sm:p-8 lg:p-12">
        <div className="w-full max-w-md space-y-5">
          <div className="rounded-xl bg-white p-5 sm:p-7 border border-slate-200">
            <div className="flex items-center gap-3 mb-5">
              <div className="h-10 w-10 rounded-xl bg-brand-50 text-brand-900 flex items-center justify-center shrink-0">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">Iniciar Sesión</h2>
                <p className="text-xs text-slate-500">Ingresá con tu cuenta institucional</p>
              </div>
            </div>

            {sessionNotice && (
              <div className="mb-4">
                <AlertBanner tone="warning">{sessionNotice}</AlertBanner>
              </div>
            )}

            {error && (
              <div className="mb-4">
                <AlertBanner tone="danger">{error}</AlertBanner>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Correo institucional
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 pl-10 pr-3 py-2.5 text-sm bg-white focus:border-brand-700 focus:outline-none"
                    placeholder="usuario@educacion.sanjuan.gob.ar"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-pass" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="login-pass"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 pl-10 pr-3 py-2.5 text-sm bg-white focus:border-brand-700 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] rounded-lg bg-brand-900 hover:bg-brand-800 active:scale-[0.99] text-white font-semibold py-2.5 text-sm transition disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? 'Ingresando...' : 'Ingresar a la Plataforma'}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </div>

          {/* Acceso rápido por rol (1 toque para demo móvil y escritorio) */}
          <div className="rounded-xl bg-white p-4 border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-slate-700">Acceso rápido de prueba</span>
              <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                Tesis2026!
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword('Tesis2026!');
                      performLogin(acc.email, 'Tesis2026!');
                    }}
                    className={`text-left rounded-lg border p-2.5 transition active:scale-[0.98] cursor-pointer ${
                      selected
                        ? 'border-brand-700 bg-brand-50/70'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900">{acc.label}</span>
                      <span className="text-[10px] font-semibold text-brand-700">{acc.roleTag}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-tight line-clamp-1">
                      {acc.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
