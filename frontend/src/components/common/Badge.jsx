import React from 'react';

const variantStyles = {
  brand:
    'bg-[#FF9900]/15 text-[#92400E] border-[#FF9900]/30 dark:bg-[#FF9900]/20 dark:text-[#FEBD69] dark:border-[#FF9900]/35',
  crimson:
    'bg-[#CC0C39] text-white border-[#CC0C39]',
  teal:
    'bg-[#007185]/10 text-[#007185] border-[#007185]/25 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
  navy:
    'bg-[#232F3E] text-[#FFD814] border-[#232F3E] dark:bg-[#FFD814] dark:text-[#0F1111] dark:border-[#FFD814]',
  emerald:
    'bg-emerald-50 text-[#067D62] border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  success:
    'bg-emerald-50 text-[#067D62] border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-[#FEBD69] dark:border-amber-800/70',
  warning:
    'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-[#FEBD69] dark:border-amber-800/70',
  rose:
    'bg-rose-50 text-[#CC0C39] border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
  danger:
    'bg-rose-50 text-[#CC0C39] border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
  slate:
    'bg-[#F0F2F2] text-[#0F1111] border-[#D5D9D9] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  neutral:
    'bg-[#F0F2F2] text-[#0F1111] border-[#D5D9D9] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
};

const sizeStyles = {
  sm: 'text-[11px] px-2.5 py-0.5',
  md: 'text-xs px-3 py-0.5',
  lg: 'text-xs px-3.5 py-1',
};

export default function Badge({
  children,
  variant = 'brand',
  size = 'md',
  dot = false,
  className = '',
}) {
  const chosenVariant = variantStyles[variant] || variantStyles.brand;
  const chosenSize = sizeStyles[size] || sizeStyles.md;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap font-semibold rounded-full border ${chosenVariant} ${chosenSize} ${className}`}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
