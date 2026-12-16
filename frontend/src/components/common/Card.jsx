import React from 'react';

export default function Card({
  children,
  className = '',
  title,
  subtitle,
  action,
  headerClassName = '',
  bodyClassName = '',
  hoverEffect = false,
  ...props
}) {
  return (
    <div
      className={`bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700/80 shadow-card ${
        hoverEffect
          ? 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover hover:border-slate-400 dark:hover:border-slate-500'
          : ''
      } ${className}`}
      {...props}
    >
      {(title || subtitle || action) && (
        <div
          className={`flex items-start justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-700/80 ${headerClassName}`}
        >
          <div className="min-w-0">
            {title && (
              <h3 className="text-base sm:text-lg font-bold text-[#0F1111] dark:text-white tracking-tight leading-snug">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#565959] dark:text-slate-400 font-normal">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={`p-5 ${bodyClassName}`}>{children}</div>
    </div>
  );
}
