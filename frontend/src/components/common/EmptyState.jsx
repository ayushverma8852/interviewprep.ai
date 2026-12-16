import React from 'react';

export default function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={`bg-white dark:bg-[#18202B] rounded-lg border border-dashed border-[#D5D9D9] dark:border-slate-700 p-8 sm:p-10 text-center flex flex-col items-center justify-center ${className}`}
    >
      {Icon && (
        <div className="w-12 h-12 rounded-full bg-[#F0F2F2] dark:bg-[#232F3E] text-[#232F3E] dark:text-[#FEBD69] flex items-center justify-center mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-lg font-bold text-[#0F1111] dark:text-white">
        {title}
      </h3>
      {description && (
        <p className="text-xs sm:text-sm text-[#565959] dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
