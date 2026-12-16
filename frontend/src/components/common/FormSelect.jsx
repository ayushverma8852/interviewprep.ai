import React from 'react';

export default function FormSelect({
  label,
  id,
  options = [],
  children,
  className = '',
  selectClassName = '',
  ...props
}) {
  const selectId = id || props.name;

  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-bold text-[#0F1111] dark:text-slate-200 mb-1"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full px-3 py-2 rounded-md border border-[#888C8C] dark:border-slate-700 bg-[#F0F2F2] hover:bg-[#E3E6E6] dark:bg-[#0F141B] focus:bg-white dark:focus:bg-[#18202B] text-xs sm:text-sm font-medium text-[#0F1111] dark:text-[#F3F4F6] focus:outline-none focus:border-[#007185] focus:ring-2 focus:ring-[#FF9900]/30 cursor-pointer transition-all ${selectClassName}`}
        {...props}
      >
        {children ||
          options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
      </select>
    </div>
  );
}
