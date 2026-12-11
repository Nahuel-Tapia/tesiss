import {
  BarChart3,
  Camera,
  ClipboardList,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  QrCode,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest, getAccessToken, registerSessionExpiredHandler, setAccessToken } from './api/client';
import { AuditoriaPage } from './pages/AuditoriaPage';
import { BenchmarkPage } from './pages/BenchmarkPage';
import { CapturaCVPage } from './pages/CapturaCVPage';
import { EntregasQRPage } from './pages/EntregasQRPage';
import { FlotaPage } from './pages/FlotaPage';
import { HojasRutaPage } from './pages/HojasRutaPage';
import { LoginPage } from './pages/LoginPage';
import { PedidosPage } from './pages/PedidosPage';
import { PlanificacionPage } from './pages/PlanificacionPage';
import { AuthUser, HojaRuta, Pedido, RolNombre, Vehiculo } from './types';

type SectionId =
  | 'dashboard'
  | 'captura'
  | 'flota'
  | 'pedidos'
  | 'planificacion'
  | 'hojas'
  | 'entregas'
  | 'benchmark'
  | 'auditoria';

interface NavItem {
  id: SectionId;
  label: string;
  hu: string;
  roles: RolNombre[];
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Resumen Operativo', hu: 'KPI', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: LayoutDashboard },
  { id: 'captura', label: 'Captura Visión CV', hu: 'HU-04', roles: ['ADMINISTRADOR', 'OPERADOR'], icon: Camera },
  { id: 'flota', label: 'Flota Vehicular 3D', hu: 'HU-02', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: Truck },
  { id: 'pedidos', label: 'Pedidos B2G & Geo', hu: 'HU-03', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: ClipboardList },
  { id: 'planificacion', label: 'Cubicaje 3D + CVRP', hu: 'HU-05/06', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: Compass },
  { id: 'hojas', label: 'Hojas de Ruta & PDF', hu: 'HU-07', roles: ['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], icon: FileText },
  { id: 'entregas', label: 'Entregas QR', hu: 'HU-08', roles: ['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], icon: QrCode },
  { id: 'benchmark', label: 'Analítica ROI & QA', hu: 'TESIS', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: BarChart3 },
  { id: 'auditoria', label: 'Auditoría & RBAC', hu: 'OWASP', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: ShieldCheck },
];

function defaultSectionForRole(rol: RolNombre): SectionId {
  // HU-01 CA-2 y CA-3: redirección automática según rol
  if (rol === 'OPERADOR') return 'captura';
  if (rol === 'CHOFER') return 'hojas';
  return 'dashboard';
}

const DashboardView: React.FC<{ onNavigate: (id: SectionId) => void }> = ({ onNavigate }) => {
  const [stats, setStats] = useState({
    vehiculosOperativos: 0,
    pedidosPendientes: 0,
    hojasTotales: 0,
    kmTotales: 0,
    ocupacionPromedio: 0,
  });

  useEffect(() => {
    Promise.all([
      apiRequest<Vehiculo[]>('/vehiculos'),
      apiRequest<Pedido[]>('/pedidos'),
      apiRequest<HojaRuta[]>('/hojas-ruta'),
    ])
      .then(([v, p, h]) => {
        const km = h.reduce((s, r) => s + r.distanciaTotalKm, 0);
        const occ = h.length > 0 ? h.reduce((s, r) => s + r.porcentajeOcupacion, 0) / h.length : 0;
        setStats({
          vehiculosOperativos: v.filter((x) => x.estado === 'OPERATIVO').length,
          pedidosPendientes: p.filter((x) => x.estado === 'PENDIENTE' || x.estado === 'CUBICAJE_APROBADO').length,
          hojasTotales: h.length,
          kmTotales: Number(km.toFixed(1)),
          ocupacionPromedio: Number(occ.toFixed(1)),
        });
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Panel de Control Logístico — San Juan</h2>
        <p className="text-sm text-slate-500">
          Visión ejecutiva del depósito central del Ministerio de Educación de la Provincia de San Juan.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase">Flota Operativa</div>
          <div className="mt-2 text-3xl font-bold text-[#0F2A4A]">{stats.vehiculosOperativos}</div>
          <div className="mt-1 text-xs text-slate-400">Unidades habilitadas para CVRP</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase">Pedidos por Despachar</div>
          <div className="mt-2 text-3xl font-bold text-amber-600">{stats.pedidosPendientes}</div>
          <div className="mt-1 text-xs text-slate-400">Pendientes / Cubicaje aprobado</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase">Hojas de Ruta Activas</div>
          <div className="mt-2 text-3xl font-bold text-emerald-600">{stats.hojasTotales}</div>
          <div className="mt-1 text-xs text-slate-400">{stats.kmTotales} km totales planificados</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase">Ocupación 3D Promedio</div>
          <div className="mt-2 text-3xl font-bold text-indigo-600">{stats.ocupacionPromedio}%</div>
          <div className="mt-1 text-xs text-slate-400">Aprovechamiento volumétrico</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => onNavigate('pedidos')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-400 transition shadow-sm cursor-pointer"
        >
          <ClipboardList className="h-6 w-6 text-[#0F2A4A] mb-2" />
          <div className="font-bold text-slate-900">1. Sincronizar Pedidos B2G</div>
          <p className="text-xs text-slate-500 mt-1">
            Importar pedidos escolares aprobados y verificar coordenadas PostGIS de establecimientos.
          </p>
        </button>
        <button
          onClick={() => onNavigate('planificacion')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-emerald-400 transition shadow-sm cursor-pointer"
        >
          <Compass className="h-6 w-6 text-emerald-600 mb-2" />
          <div className="font-bold text-slate-900">2. Cubicaje 3D y Ruteo CVRP</div>
          <p className="text-xs text-slate-500 mt-1">
            Ejecutar FFD 3D con orden LIFO, balance de ejes, visor 3D y mapa comparativo.
          </p>
        </button>
        <button
          onClick={() => onNavigate('hojas')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-indigo-400 transition shadow-sm cursor-pointer"
        >
          <FileText className="h-6 w-6 text-indigo-600 mb-2" />
          <div className="font-bold text-slate-900">3. Despachar y Emitir Remito PDF</div>
          <p className="text-xs text-slate-500 mt-1">
            Confirmar salida de flota, generar PDF oficial con QR por parada y auditar entregas.
          </p>
        </button>
        <button
          onClick={() => onNavigate('benchmark')}
          className="text-left rounded-xl border border-blue-200 bg-blue-50/40 p-5 hover:border-blue-500 transition shadow-sm cursor-pointer"
        >
          <BarChart3 className="h-6 w-6 text-blue-700 mb-2" />
          <div className="font-bold text-[#0F2A4A]">4. Analítica ROI y Pruebas QA</div>
          <p className="text-xs text-slate-600 mt-1">
            Comparativa económica Manual vs. CVRP y batería QA de 10 cajas OpenCV exportable a CSV.
          </p>
        </button>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = sessionStorage.getItem('sj_user');
    return saved && getAccessToken() ? (JSON.parse(saved) as AuthUser) : null;
  });
  const [section, setSection] = useState<SectionId>(() =>
    user ? defaultSectionForRole(user.rol) : 'dashboard'
  );
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      sessionStorage.removeItem('sj_user');
      setUser(null);
      setSessionNotice('Su sesión expiró por inactividad (60 min). Inicie sesión nuevamente para continuar (C-06).');
    });
  }, []);

  const handleLogin = (u: AuthUser) => {
    sessionStorage.setItem('sj_user', JSON.stringify(u));
    setUser(u);
    setSessionNotice(null);
    setSection(defaultSectionForRole(u.rol));
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAccessToken(null);
    sessionStorage.removeItem('sj_user');
    setUser(null);
  };

  if (!user) {
    return <LoginPage onLogin={handleLogin} sessionNotice={sessionNotice} />;
  }

  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(user.rol));

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Sidebar institucional */}
      <aside className="w-full md:w-64 bg-[#0F2A4A] text-white flex flex-col shrink-0">
        <div className="p-5 border-b border-white/10">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
            Ministerio de Educación · SJ
          </div>
          <div className="text-base font-bold mt-0.5 leading-snug">
            Logística Escolar 3D
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active ? 'bg-white text-[#0F2A4A] font-semibold shadow-sm' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                  active ? 'bg-blue-100 text-[#0F2A4A]' : 'bg-white/10 text-sky-200'
                }`}>
                  {item.hu}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs">
            <div className="font-semibold text-white truncate">{user.nombreCompleto}</div>
            <div className="text-sky-300 font-mono text-[11px] mt-0.5">{user.rol}</div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/20 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* Área principal */}
      <main className="flex-1 p-5 lg:p-8 max-w-7xl w-full mx-auto">
        {section === 'dashboard' && <DashboardView onNavigate={setSection} />}
        {section === 'captura' && <CapturaCVPage />}
        {section === 'flota' && <FlotaPage />}
        {section === 'pedidos' && <PedidosPage />}
        {section === 'planificacion' && <PlanificacionPage />}
        {section === 'hojas' && <HojasRutaPage user={user} />}
        {section === 'entregas' && <EntregasQRPage />}
        {section === 'benchmark' && <BenchmarkPage />}
        {section === 'auditoria' && <AuditoriaPage user={user} />}
      </main>
    </div>
  );
};

export default App;
