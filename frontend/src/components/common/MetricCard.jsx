import React from 'react';

const colorConfig = {
  blue: {
    iconBg: 'bg-[#007185]/10 dark:bg-sky-950/60',
    iconText: 'text-[#007185] dark:text-sky-300',
    ring: 'ring-[#007185]/20 dark:ring-sky-800/50',
  },
  indigo: {
    iconBg: 'bg-[#FF9900]/15 dark:bg-[#FF9900]/20',
    iconText: 'text-[#B45309] dark:text-[#FEBD69]',
    ring: 'ring-[#FF9900]/30 dark:ring-[#FF9900]/30',
  },
  emerald: {
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    iconText: 'text-[#067D62] dark:text-emerald-300',
    ring: 'ring-emerald-200/70 dark:ring-emerald-800/50',
  },
  amber: {
    iconBg: 'bg-[#FFD814]/35 dark:bg-[#FF9900]/20',
    iconText: 'text-[#92400E] dark:text-[#FFD814]',
    ring: 'ring-[#FF9900]/35 dark:ring-[#FFD814]/25',
  },
  navy: {
    iconBg: 'bg-[#232F3E]/10 dark:bg-slate-800',
    iconText: 'text-[#131921] dark:text-[#FEBD69]',
    ring: 'ring-slate-300/80 dark:ring-slate-700',
  },
};

export default function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color = 'indigo',
  trend,
}) {
  const palette = colorConfig[color] || colorConfig.indigo;

  return (
    <div className="group rounded-lg border border-[#D5D9D9] dark:border-slate-700/80 bg-white dark:bg-[#18202B] p-4 shadow-card hover:shadow-card-hover hover:border-[#007185]/40 dark:hover:border-[#FF9900]/50 transition-all duration-200">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
          {title}
        </span>
        {Icon && (
          <div
            className={`w-8 h-8 rounded-md flex items-center justify-center ring-1 ${palette.iconBg} ${palette.iconText} ${palette.ring}`}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="mt-2.5 flex items-baseline gap-2">
        <span className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1111] dark:text-white tabular-nums leading-none">
          {value}
        </span>
        {trend && (
          <span className="text-[11px] font-semibold text-[#067D62] dark:text-emerald-300">
            {trend}
          </span>
        )}
      </div>

      {subtitle && (
        <p className="mt-1.5 text-xs text-[#565959] dark:text-slate-400 truncate">
          {subtitle}
        </p>
      )}
    </div>
  );
}
