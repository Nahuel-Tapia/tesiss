import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Camera,
  ChevronRight,
  ClipboardList,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest, getAccessToken, registerSessionExpiredHandler, setAccessToken } from './api/client';
import { Badge, BottomSheet, Card, PageHeader, StatTile } from './components/ui/Primitives';
import { AuditoriaPage } from './pages/AuditoriaPage';
import { BenchmarkPage } from './pages/BenchmarkPage';
import { CapturaCVPage } from './pages/CapturaCVPage';
import { EntregasQRPage } from './pages/EntregasQRPage';
import { FlotaPage } from './pages/FlotaPage';
import { HojasRutaPage } from './pages/HojasRutaPage';
import { LoginPage } from './pages/LoginPage';
import { PedidosPage } from './pages/PedidosPage';
import { PlanificacionPage } from './pages/PlanificacionPage';
import { AuthUser, HojaRuta, Institucion, Pedido, RolNombre, Vehiculo } from './types';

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
  shortLabel: string;
  group: 'OPERACIÓN' | 'CAMPO Y DEPÓSITO' | 'CONTROL';
  roles: RolNombre[];
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Inicio', shortLabel: 'Inicio', group: 'OPERACIÓN', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: LayoutDashboard },
  { id: 'pedidos', label: 'Pedidos y Escuelas', shortLabel: 'Pedidos', group: 'OPERACIÓN', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: ClipboardList },
  { id: 'planificacion', label: 'Armar Viaje 3D', shortLabel: 'Viaje 3D', group: 'OPERACIÓN', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: Compass },
  { id: 'hojas', label: 'Despacho y Remitos', shortLabel: 'Rutas', group: 'OPERACIÓN', roles: ['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], icon: FileText },
  { id: 'captura', label: 'Medir Bultos (CV)', shortLabel: 'Cámara', group: 'CAMPO Y DEPÓSITO', roles: ['ADMINISTRADOR', 'OPERADOR'], icon: Camera },
  { id: 'flota', label: 'Flota Vehicular', shortLabel: 'Flota', group: 'CAMPO Y DEPÓSITO', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: Truck },
  { id: 'entregas', label: 'Confirmar Entrega QR', shortLabel: 'QR', group: 'CAMPO Y DEPÓSITO', roles: ['ADMINISTRADOR', 'COORDINADOR', 'CHOFER'], icon: QrCode },
  { id: 'benchmark', label: 'Impacto ROI y QA', shortLabel: 'ROI/QA', group: 'CONTROL', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: BarChart3 },
  { id: 'auditoria', label: 'Auditoría y Seguridad', shortLabel: 'Auditoría', group: 'CONTROL', roles: ['ADMINISTRADOR', 'COORDINADOR'], icon: ShieldCheck },
];

function defaultSectionForRole(rol: RolNombre): SectionId {
  if (rol === 'OPERADOR') return 'captura';
  if (rol === 'CHOFER') return 'hojas';
  return 'dashboard';
}

const DashboardView: React.FC<{ onNavigate: (id: SectionId) => void; user: AuthUser }> = ({
  onNavigate,
  user,
}) => {
  const [data, setData] = useState({
    vehiculosOperativos: 0,
    pedidosPendientes: 0,
    pedidosUrgentes: 0,
    escuelasSinGeo: 0,
    hojasRecientes: [] as HojaRuta[],
    kmTotales: 0,
    ocupacionPromedio: 0,
  });

  useEffect(() => {
    Promise.all([
      apiRequest<Vehiculo[]>('/vehiculos'),
      apiRequest<Pedido[]>('/pedidos'),
      apiRequest<HojaRuta[]>('/hojas-ruta'),
      apiRequest<Institucion[]>('/instituciones'),
    ])
      .then(([v, p, h, inst]) => {
        const pendientes = p.filter((x) => x.estado === 'PENDIENTE' || x.estado === 'CUBICAJE_APROBADO');
        const km = h.reduce((s, r) => s + r.distanciaTotalKm, 0);
        const occ = h.length > 0 ? h.reduce((s, r) => s + r.porcentajeOcupacion, 0) / h.length : 0;
        setData({
          vehiculosOperativos: v.filter((x) => x.estado === 'OPERATIVO').length,
          pedidosPendientes: pendientes.length,
          pedidosUrgentes: pendientes.filter((x) => x.nivelUrgencia === 'ALTA').length,
          escuelasSinGeo: inst.filter((x) => !x.geolocalizacionVerificada).length,
          hojasRecientes: h.slice(0, 3),
          kmTotales: Number(km.toFixed(1)),
          ocupacionPromedio: Number(occ.toFixed(1)),
        });
      })
      .catch(() => {});
  }, []);

  const steps = [
    {
      n: '1',
      title: 'Revisar Pedidos',
      detail: `${data.pedidosPendientes} pendientes (${data.pedidosUrgentes} urgentes)`,
      target: 'pedidos' as SectionId,
      icon: ClipboardList,
    },
    {
      n: '2',
      title: 'Armar Carga 3D y Ruta',
      detail: 'Simulación 3D LIFO + OR-Tools',
      target: 'planificacion' as SectionId,
      icon: Compass,
    },
    {
      n: '3',
      title: 'Despachar y Emitir PDF',
      detail: `${data.hojasRecientes.length} hoja(s) registradas`,
      target: 'hojas' as SectionId,
      icon: FileText,
    },
    {
      n: '4',
      title: 'Analítica ROI y QA',
      detail: 'Ahorro combustible y pruebas CV',
      target: 'benchmark' as SectionId,
      icon: BarChart3,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        tag="Depósito Central · San Juan"
        title={`Hola, ${user.nombreCompleto.split(' ')[0]}`}
        subtitle="Seguí el flujo diario de distribución escolar desde pedidos hasta la confirmación por QR."
        actions={
          <button
            onClick={() => onNavigate('planificacion')}
            className="h-10 px-4 rounded-xl bg-brand-900 hover:bg-brand-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Compass className="h-4 w-4" />
            Armar Nuevo Viaje
            <ArrowRight className="h-4 w-4" />
          </button>
        }
      />

      {/* Aviso accionable si hay escuelas sin coordenadas */}
      {data.escuelasSinGeo > 0 && (
        <button
          onClick={() => onNavigate('pedidos')}
          className="w-full text-left rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3 hover:bg-amber-100/70 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-8 w-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-amber-950 truncate">
                {data.escuelasSinGeo} establecimiento sin geolocalización verificada
              </div>
              <div className="text-[11px] text-amber-800 truncate">
                Tocá para corregir sus coordenadas y sumarlo a las rutas óptimas
              </div>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-amber-700 shrink-0" />
        </button>
      )}

      {/* KPIs principales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile
          label="Por despachar"
          value={data.pedidosPendientes}
          hint={`${data.pedidosUrgentes} prioridad alta`}
          tone="amber"
          icon={<ClipboardList className="h-4 w-4" />}
        />
        <StatTile
          label="Flota operativa"
          value={data.vehiculosOperativos}
          hint="Unidades listas"
          tone="sky"
          icon={<Truck className="h-4 w-4" />}
        />
        <StatTile
          label="Rutas activas"
          value={data.hojasRecientes.length}
          hint={`${data.kmTotales} km trazados`}
          tone="emerald"
          icon={<FileText className="h-4 w-4" />}
        />
        <StatTile
          label="Ocupación 3D"
          value={`${data.ocupacionPromedio}%`}
          hint="Promedio en caja"
          tone="default"
          icon={<Compass className="h-4 w-4" />}
        />
      </div>

      {/* Flujo guiado en 4 pasos */}
      <Card className="p-4 sm:p-5">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          Flujo operativo recomendado
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.n}
                onClick={() => onNavigate(s.target)}
                className="group text-left rounded-xl border border-slate-200 hover:border-brand-700 hover:bg-brand-50/40 active:scale-[0.99] p-3.5 transition flex items-start gap-3 cursor-pointer"
              >
                <span className="h-8 w-8 rounded-lg bg-slate-100 group-hover:bg-brand-900 group-hover:text-white text-brand-900 flex items-center justify-center shrink-0 transition">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 flex items-center justify-between gap-1">
                    <span className="truncate">{s.n}. {s.title}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-brand-700 shrink-0" />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">{s.detail}</div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Últimas hojas de ruta */}
      {data.hojasRecientes.length > 0 && (
        <Card className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Últimas hojas de ruta
            </h2>
            <button
              onClick={() => onNavigate('hojas')}
              className="text-xs font-bold text-brand-700 hover:underline cursor-pointer"
            >
              Ver todas
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.hojasRecientes.map((h) => (
              <button
                key={h.id}
                onClick={() => onNavigate('hojas')}
                className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 px-2 -mx-2 rounded-lg transition cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    Hoja #{h.id} · {h.vehiculo?.patente ?? `Vehículo ${h.vehiculoId}`}
                  </div>
                  <div className="text-xs text-slate-500">
                    {h.paradas.length} escuelas · {h.distanciaTotalKm} km · {h.porcentajeOcupacion}% ocup.
                  </div>
                </div>
                <Badge
                  tone={
                    h.estado === 'FINALIZADA'
                      ? 'success'
                      : h.estado === 'EN_TRANSITO'
                      ? 'info'
                      : 'warning'
                  }
                >
                  {h.estado}
                </Badge>
              </button>
            ))}
          </div>
        </Card>
      )}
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      sessionStorage.removeItem('sj_user');
      setUser(null);
      setSessionNotice('Tu sesión expiró por inactividad (60 min). Ingresá nuevamente para continuar.');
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
    setMobileMenuOpen(false);
    setUser(null);
  };

  if (!user) {
    return <LoginPage onLogin={handleLogin} sessionNotice={sessionNotice} />;
  }

  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(user.rol));
  const currentNav = allowedNav.find((n) => n.id === section) ?? allowedNav[0];

  const priorityIds: SectionId[] =
    user.rol === 'OPERADOR'
      ? ['captura']
      : user.rol === 'CHOFER'
      ? ['hojas', 'entregas']
      : ['dashboard', 'planificacion', 'hojas', 'entregas'];

  const bottomTabs = priorityIds
    .map((id) => allowedNav.find((i) => i.id === id))
    .filter((i): i is NavItem => Boolean(i));
  const hasMoreTabs = allowedNav.length > bottomTabs.length;

  const navigateTo = (id: SectionId) => {
    setSection(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const groups: Array<NavItem['group']> = ['OPERACIÓN', 'CAMPO Y DEPÓSITO', 'CONTROL'];

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[#F4F6F9]">
      {/* ==================== MOBILE APP HEADER (< md) ==================== */}
      <header className="md:hidden sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 safe-top">
        <div className="px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-brand-900 text-white flex items-center justify-center shrink-0">
              <Truck className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate leading-tight">
                {currentNav?.label ?? 'Logística SJ'}
              </div>
              <div className="text-[10px] font-medium text-slate-500 truncate leading-tight">
                Ministerio de Educación · San Juan
              </div>
            </div>
          </div>

          <button
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menú completo"
            className="h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer"
          >
            <span className="h-5 w-5 rounded-full bg-brand-900 text-white text-[10px] font-bold flex items-center justify-center">
              {user.nombreCompleto.charAt(0)}
            </span>
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ==================== MOBILE BOTTOM SHEET MENU ==================== */}
      <BottomSheet
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title={user.nombreCompleto}
        subtitle={`Rol activo: ${user.rol}`}
      >
        <div className="space-y-4">
          {groups.map((grp) => {
            const items = allowedNav.filter((i) => i.group === grp);
            if (items.length === 0) return null;
            return (
              <div key={grp} className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  {grp}
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => navigateTo(item.id)}
                        className={`w-full min-h-[44px] flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-brand-900 text-white'
                            : 'bg-slate-50 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </span>
                        <ChevronRight className={`h-4 w-4 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="pt-2 border-t border-slate-200">
            <button
              onClick={handleLogout}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 font-bold text-xs cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Cerrar Sesión
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* ==================== DESKTOP SIDEBAR (>= md) ==================== */}
      <aside className="hidden md:flex md:w-64 bg-brand-900 text-white flex-col shrink-0 sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-white/10 text-sky-300 flex items-center justify-center shrink-0">
            <Truck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight truncate">Logística Escolar</div>
            <div className="text-[11px] text-sky-300/90 truncate">Min. Educación · SJ</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Navegación principal">
          {groups.map((grp) => {
            const items = allowedNav.filter((i) => i.group === grp);
            if (items.length === 0) return null;
            return (
              <div key={grp} className="space-y-1">
                <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {grp}
                </div>
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => navigateTo(item.id)}
                      className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition cursor-pointer ${
                        active
                          ? 'bg-white text-brand-900 font-bold'
                          : 'text-slate-200 hover:bg-white/10 font-medium'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-white/15 text-sky-200 text-xs font-bold flex items-center justify-center shrink-0">
              {user.nombreCompleto.charAt(0)}
            </div>
            <div className="min-w-0 text-xs">
              <div className="font-semibold text-white truncate">{user.nombreCompleto}</div>
              <div className="text-sky-300 font-mono text-[10px]">{user.rol}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* ==================== CONTENIDO PRINCIPAL ==================== */}
      <main className="flex-1 px-3.5 pt-4 pb-24 md:p-7 max-w-7xl w-full mx-auto min-w-0">
        {section === 'dashboard' && <DashboardView onNavigate={navigateTo} user={user} />}
        {section === 'captura' && <CapturaCVPage />}
        {section === 'flota' && <FlotaPage />}
        {section === 'pedidos' && <PedidosPage />}
        {section === 'planificacion' && <PlanificacionPage />}
        {section === 'hojas' && <HojasRutaPage user={user} />}
        {section === 'entregas' && <EntregasQRPage />}
        {section === 'benchmark' && <BenchmarkPage />}
        {section === 'auditoria' && <AuditoriaPage user={user} />}
      </main>

      {/* ==================== MOBILE BOTTOM TAB BAR (< md) ==================== */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 safe-bottom"
      >
        <div className="flex items-stretch justify-around px-1">
          {bottomTabs.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                className={`relative flex-1 min-h-[56px] flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                  active ? 'text-brand-900' : 'text-slate-400'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-b-full bg-brand-900" />
                )}
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.3]' : ''}`} />
                <span className={`text-[10px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          {hasMoreTabs && (
            <button
              onClick={() => setMobileMenuOpen(true)}
              className={`relative flex-1 min-h-[56px] flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                !bottomTabs.some((t) => t.id === section) ? 'text-brand-900' : 'text-slate-400'
              }`}
            >
              {!bottomTabs.some((t) => t.id === section) && (
                <span className="absolute top-0 inset-x-4 h-0.5 rounded-b-full bg-brand-900" />
              )}
              <Menu className="h-5 w-5" />
              <span className="text-[10px] leading-none font-medium">Más</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
};

export default App;
