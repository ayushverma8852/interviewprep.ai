import React from 'react';

const colorThemes = {
  brand: 'bg-[#FF9900] dark:bg-[#FFD814]',
  indigo: 'bg-[#007185] dark:bg-sky-400',
  navy: 'bg-[#232F3E] dark:bg-slate-200',
  emerald: 'bg-[#067D62] dark:bg-emerald-400',
  amber: 'bg-[#FF9900] dark:bg-[#FFD814]',
  rose: 'bg-[#CC0C39] dark:bg-rose-400',
};

export default function ProgressBar({
  value = 0,
  max = 100,
  label,
  valueText,
  color = 'brand',
  size = 'md',
  className = '',
  showLabel = true,
}) {
  const safeMax = max > 0 ? max : 100;
  const percentage = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  const heightClasses = {
    sm: 'h-1.5',
    md: 'h-2',
    lg: 'h-2.5',
  };

  return (
    <div className={`w-full ${className}`}>
      {showLabel && (label || valueText) && (
        <div className="flex items-center justify-between text-xs mb-1.5 font-medium text-[#112A22] dark:text-[#FBF9F5]">
          <span>{label}</span>
          <span className="text-[#1A211E]/60 dark:text-[#FBF9F5]/65 tabular-nums">
            {valueText || `${percentage}%`}
          </span>
        </div>
      )}
      <div
        className={`w-full bg-[#F2ECE1] dark:bg-[#0B1914] rounded-full overflow-hidden ${
          heightClasses[size] || heightClasses.md
        }`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ease-out ${
            colorThemes[color] || colorThemes.brand
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
