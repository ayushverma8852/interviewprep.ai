import React from 'react';

const variantClasses = {
  primary:
    'bg-[#FFD814] hover:bg-[#F7CA00] active:bg-[#F0B800] text-[#0F1111] border border-[#FCD200] shadow-xs focus-visible:ring-[#FF9900]',
  navy:
    'bg-[#232F3E] hover:bg-[#131921] dark:bg-[#FF9900] dark:hover:bg-[#F08804] dark:text-[#0F1111] text-white border border-transparent shadow-xs focus-visible:ring-[#232F3E]',
  secondary:
    'bg-white hover:bg-[#F7FAFA] dark:bg-[#18202B] dark:hover:bg-[#232F3E] text-[#0F1111] dark:text-[#F3F4F6] border border-[#D5D9D9] dark:border-slate-700 shadow-xs focus-visible:ring-[#007185]',
  outline:
    'bg-transparent hover:bg-[#FF9900]/10 text-[#007185] dark:text-[#38BDF8] border border-[#007185]/40 dark:border-[#38BDF8]/40 focus-visible:ring-[#007185]',
  ghost:
    'bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-[#0F1111]/80 dark:text-[#F3F4F6]/80 border border-transparent focus-visible:ring-[#232F3E]',
  danger:
    'bg-[#CC0C39] hover:bg-[#A60A2E] text-white border border-transparent shadow-xs focus-visible:ring-rose-600',
  success:
    'bg-[#067D62] hover:bg-[#05634E] text-white border border-transparent shadow-xs focus-visible:ring-emerald-700',
};

const sizeClasses = {
  sm: 'text-xs px-3.5 py-1.5 rounded-full gap-1.5',
  md: 'text-xs sm:text-sm px-5 py-2.5 rounded-full gap-2',
  lg: 'text-sm px-6 py-3 rounded-full gap-2 font-semibold',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  disabled = false,
  loading = false,
  className = '',
  onClick,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`inline-flex items-center justify-center whitespace-nowrap font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B1914] disabled:opacity-50 disabled:cursor-not-allowed select-none cursor-pointer ${
        variantClasses[variant] || variantClasses.primary
      } ${sizeClasses[size] || sizeClasses.md} ${className}`}
      {...props}
    >
      {loading ? (
        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
      ) : Icon ? (
        <Icon className="w-4 h-4 shrink-0" />
      ) : null}
      <span>{children}</span>
      {IconRight && !loading && <IconRight className="w-4 h-4 shrink-0" />}
    </button>
  );
}
