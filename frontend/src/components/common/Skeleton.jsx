import React from 'react';

export function SkeletonLine({ className = 'h-4 w-full' }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-700/70 ${className}`}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-lg border border-[#D5D9D9] dark:border-slate-700/80 bg-white dark:bg-[#18202B] p-4 space-y-3 shadow-card">
      <div className="flex items-center justify-between">
        <SkeletonLine className="h-3.5 w-24" />
        <SkeletonLine className="h-9 w-9 rounded-xl" />
      </div>
      <SkeletonLine className="h-8 w-20" />
      <SkeletonLine className="h-3 w-36" />
    </div>
  );
}
