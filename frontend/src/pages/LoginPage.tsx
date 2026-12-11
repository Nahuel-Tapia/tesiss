import { Lock, Mail, ShieldCheck, Truck } from 'lucide-react';
import React, { useState } from 'react';
import { ApiError, apiRequest, setAccessToken } from '../api/client';
import { AuthUser } from '../types';

const DEMO_ACCOUNTS = [
  { label: 'Coordinador Logístico', email: 'coordinador@educacion.sanjuan.gob.ar', desc: 'Flota, Pedidos B2G, 3D Bin Packing, CVRP, Remitos' },
  { label: 'Operador de Depósito', email: 'operador@educacion.sanjuan.gob.ar', desc: 'Estación de Visión Artificial (OpenCV + ArUco)' },
  { label: 'Administrador', email: 'admin@educacion.sanjuan.gob.ar', desc: 'Acceso total, Auditoría y Desbloqueo de cuentas' },
  { label: 'Chofer Oficial', email: 'chofer@educacion.sanjuan.gob.ar', desc: 'Rutas asignadas y Confirmación de Entrega QR' },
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ accessToken: string; usuario: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAccessToken(data.accessToken);
      onLogin(data.usuario);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sistema momentáneamente fuera de servicio.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:flex-row">
      {/* Panel institucional izquierdo */}
      <div className="lg:w-5/12 bg-[#0F2A4A] text-white p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center gap-2.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-sky-200">
            <ShieldCheck className="h-4 w-4" />
            Ministerio de Educación · Provincia de San Juan
          </div>
          <h1 className="mt-6 text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
            Sistema Inteligente de Optimización Logística Escolar
          </h1>
          <p className="mt-4 text-sm text-slate-300 leading-relaxed">
            Plataforma integral B2G para captura volumétrica automatizada mediante Visión Artificial
            (OpenCV + ArUco), empaquetamiento tridimensional (3D Bin Packing LIFO) y ruteo vehicular
            capacitado (CVRP/PostGIS) hacia establecimientos educativos provinciales.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-3 gap-3 border-t border-white/15 pt-6 text-xs">
          <div>
            <div className="text-sky-300 font-semibold">Visión 3D</div>
            <div className="text-slate-300 mt-0.5">ArUco + Canny (&lt;5%)</div>
          </div>
          <div>
            <div className="text-sky-300 font-semibold">Bin Packing</div>
            <div className="text-slate-300 mt-0.5">FFD 3D + LIFO</div>
          </div>
          <div>
            <div className="text-sky-300 font-semibold">Ruteo CVRP</div>
            <div className="text-slate-300 mt-0.5">OR-Tools + OSM</div>
          </div>
        </div>
      </div>

      {/* Formulario de ingreso */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="rounded-2xl bg-white p-8 shadow-sm border border-slate-200">
            <div className="flex items-center gap-3 mb-6">
              <div className="h-10 w-10 rounded-xl bg-blue-50 text-[#0F2A4A] flex items-center justify-center">
                <Truck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Ingreso Institucional</h2>
                <p className="text-xs text-slate-500">Autenticación cifrada JWT + RBAC (HU-01)</p>
              </div>
            </div>

            {sessionNotice && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                {sessionNotice}
              </div>
            )}

            {error && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correo Institucional
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                    placeholder="usuario@educacion.sanjuan.gob.ar"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#0F2A4A] hover:bg-[#163B68] text-white font-semibold py-2.5 text-sm transition disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Validando credenciales...' : 'Iniciar Sesión'}
              </button>
            </form>
          </div>

          {/* Selector rápido de roles para demostración de tesis */}
          <div className="rounded-xl bg-white p-4 border border-slate-200 shadow-sm">
            <div className="text-xs font-semibold text-slate-600 mb-2.5">
              Accesos de Demostración (Clave: <code className="bg-slate-100 px-1.5 py-0.5 rounded">Tesis2026!</code>)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('Tesis2026!');
                  }}
                  className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                    email === acc.email
                      ? 'border-blue-600 bg-blue-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">{acc.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{acc.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
