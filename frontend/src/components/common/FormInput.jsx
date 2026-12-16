import React from 'react';

export default function FormInput({
  label,
  id,
  icon: Icon,
  rightElement,
  error,
  hint,
  className = '',
  inputClassName = '',
  ...props
}) {
  const inputId = id || props.name;
  const paddingLeft = Icon ? 'pl-9' : 'pl-3.5';
  const paddingRight = rightElement ? 'pr-10' : 'pr-3.5';

  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-bold text-[#0F1111] dark:text-slate-200 mb-1"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="w-4 h-4 text-[#565959] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
        <input
          id={inputId}
          className={`w-full ${paddingLeft} ${paddingRight} py-2 rounded-md border bg-white dark:bg-[#0F141B] text-sm text-[#0F1111] dark:text-[#F3F4F6] placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 transition-all ${
            error
              ? 'border-[#CC0C39] focus:border-[#CC0C39] focus:ring-[#CC0C39]/20'
              : 'border-[#888C8C] dark:border-slate-700 focus:border-[#007185] focus:ring-[#FF9900]/30 dark:focus:border-[#FF9900]'
          } ${inputClassName}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightElement}</div>
        )}
      </div>
      {error && <p className="mt-1 text-[11px] text-[#CC0C39] dark:text-rose-400">{error}</p>}
      {!error && hint && <p className="mt-1 text-[11px] text-[#565959] dark:text-slate-400">{hint}</p>}
    </div>
  );
}
