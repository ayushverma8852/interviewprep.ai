import React from 'react';

export default function LoadingSpinner({
  label = 'Loading...',
  fullScreen = false,
  className = '',
}) {
  const content = (
    <div className={`flex flex-col items-center justify-center text-center gap-3 ${className}`}>
      <div
        role="status"
        aria-label={label}
        className="w-7 h-7 rounded-full border-[3px] border-[#FF9900] border-t-transparent animate-spin"
      />
      {label && (
        <p className="text-xs sm:text-sm font-medium text-[#565959] dark:text-slate-400">
          {label}
        </p>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EAEDED] dark:bg-[#0F141B]">
        {content}
      </div>
    );
  }

  return content;
}
