import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import React, { useEffect, useRef } from 'react';

export const PageHeader: React.FC<{
  tag?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ tag, title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
    <div className="min-w-0">
      {tag && (
        <div className="text-[11px] font-bold uppercase tracking-wider text-brand-700 mb-0.5">
          {tag}
        </div>
      )}
      <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 tracking-tight leading-tight">
        {title}
      </h1>
      {subtitle && (
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`rounded-2xl border border-slate-200 bg-white ${className}`}>{children}</div>
);

export type BadgeTone =
  | 'neutral'
  | 'slate'
  | 'info'
  | 'blue'
  | 'success'
  | 'emerald'
  | 'warning'
  | 'amber'
  | 'danger'
  | 'red';

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
  blue: 'bg-blue-50 text-blue-800 border-blue-200',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  red: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const Badge: React.FC<{
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'neutral', children, className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${BADGE_CLASSES[tone]} ${className}`}
  >
    {children}
  </span>
);

export const StatusBadge = Badge;

export const StatTile: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'sky';
  icon?: React.ReactNode;
}> = ({ label, value, hint, tone = 'default', icon }) => {
  const accent =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'amber'
      ? 'text-amber-700'
      : tone === 'sky'
      ? 'text-brand-700'
      : 'text-slate-900';
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        <span className="truncate">{label}</span>
        {icon && <span className="text-slate-400 shrink-0">{icon}</span>}
      </div>
      <div className={`mt-1.5 text-xl sm:text-2xl font-extrabold tabular-nums truncate ${accent}`}>
        {value}
      </div>
      {hint && <div className="mt-0.5 text-[11px] text-slate-500 truncate">{hint}</div>}
    </div>
  );
};

export const AlertBanner: React.FC<{
  tone?: 'success' | 'warning' | 'danger' | 'error' | 'info';
  variant?: 'success' | 'warning' | 'danger' | 'error' | 'info';
  title?: string;
  children: React.ReactNode;
  onClose?: () => void;
}> = ({ tone, variant, title, children, onClose }) => {
  const kind = tone ?? variant ?? 'info';
  const normalized = kind === 'error' ? 'danger' : kind;
  const styles = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    danger: 'border-rose-200 bg-rose-50 text-rose-900',
    info: 'border-sky-200 bg-sky-50 text-sky-900',
  }[normalized];

  const Icon = {
    success: CheckCircle2,
    warning: AlertTriangle,
    danger: XCircle,
    info: Info,
  }[normalized];

  return (
    <div
      role="status"
      className={`rounded-xl border px-3.5 py-3 text-xs sm:text-sm flex items-start gap-2.5 ${styles}`}
    >
      <Icon className="h-4 w-4 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        {title && <div className="font-bold mb-0.5">{title}</div>}
        <div className="font-medium leading-snug">{children}</div>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar aviso"
          className="p-1 rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div
    role="status"
    className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center flex flex-col items-center"
  >
    <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
      {icon}
    </div>
    <h3 className="text-sm font-bold text-slate-900">{title}</h3>
    <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const SkeletonRows: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="space-y-2.5" aria-busy="true" aria-label="Cargando contenido">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="h-20 rounded-2xl border border-slate-200 bg-white p-4 animate-pulse">
        <div className="h-3.5 w-1/3 rounded bg-slate-200" />
        <div className="mt-2.5 h-3 w-2/3 rounded bg-slate-100" />
      </div>
    ))}
  </div>
);

export const BottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative z-10 w-full sm:max-w-lg max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </div>
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-slate-900 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel"
            className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto safe-bottom">{children}</div>
      </div>
    </div>
  );
};

export const ResponsiveSheet = BottomSheet;
