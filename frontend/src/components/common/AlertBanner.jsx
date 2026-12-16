import React from 'react';
import { AlertCircle, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

const styles = {
  error: {
    container:
      'bg-rose-50/90 border-rose-200/90 text-rose-900 dark:bg-rose-950/40 dark:border-rose-900/60 dark:text-rose-200',
    icon: AlertCircle,
    iconColor: 'text-rose-600 dark:text-rose-400',
  },
  warning: {
    container:
      'bg-amber-50/95 border-amber-300 text-amber-950 dark:bg-amber-950/40 dark:border-amber-800/70 dark:text-[#FEBD69]',
    icon: AlertTriangle,
    iconColor: 'text-[#B45309] dark:text-[#FEBD69]',
  },
  success: {
    container:
      'bg-emerald-50/95 border-emerald-300 text-emerald-950 dark:bg-emerald-950/40 dark:border-emerald-800/70 dark:text-emerald-200',
    icon: CheckCircle2,
    iconColor: 'text-[#067D62] dark:text-emerald-400',
  },
  info: {
    container:
      'bg-sky-50/95 border-sky-200 text-[#0F1111] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100',
    icon: Info,
    iconColor: 'text-[#007185] dark:text-sky-400',
  },
};

export default function AlertBanner({
  variant = 'error',
  title,
  message,
  action,
  className = '',
}) {
  const cfg = styles[variant] || styles.error;
  const Icon = cfg.icon;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cfg.container} ${className}`}
    >
      <div className="flex items-start sm:items-center gap-2.5">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${cfg.iconColor}`} />
        <div>
          {title && <span className="font-semibold mr-1">{title}</span>}
          <span>{message}</span>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
