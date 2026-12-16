import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function HorizontalSlider({
  children,
  className = '',
  trackClassName = '',
  scrollAmount = 360,
  ariaLabel = 'Horizontal slider',
  arrowSize = 'md',
}) {
  const trackRef = useRef(null);

  const slideBy = (direction) => {
    if (!trackRef.current) return;
    trackRef.current.scrollBy({
      left: direction * scrollAmount,
      behavior: 'smooth',
    });
  };

  const btnDim =
    arrowSize === 'sm'
      ? 'w-8 h-9 rounded-md'
      : 'w-9 h-12 rounded-md';

  return (
    <div className={`relative group/slider ${className}`} role="region" aria-label={ariaLabel}>
      <button
        type="button"
        onClick={() => slideBy(-1)}
        aria-label="Scroll left"
        className={`hidden sm:flex items-center justify-center absolute left-0 top-1/2 -translate-y-1/2 z-20 ${btnDim} bg-white/95 dark:bg-[#232F3E]/95 border border-slate-300 dark:border-slate-600 text-[#0F1111] dark:text-white shadow-md hover:bg-white dark:hover:bg-[#37475A] transition-colors cursor-pointer`}
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div
        ref={trackRef}
        className={`flex items-stretch overflow-x-auto scroll-smooth no-scrollbar px-0 sm:px-10 ${trackClassName}`}
      >
        {children}
      </div>

      <button
        type="button"
        onClick={() => slideBy(1)}
        aria-label="Scroll right"
        className={`hidden sm:flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 z-20 ${btnDim} bg-white/95 dark:bg-[#232F3E]/95 border border-slate-300 dark:border-slate-600 text-[#0F1111] dark:text-white shadow-md hover:bg-white dark:hover:bg-[#37475A] transition-colors cursor-pointer`}
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
