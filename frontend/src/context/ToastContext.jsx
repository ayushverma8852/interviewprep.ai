import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message, variant = 'info', duration = 3500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
      return id;
    },
    [removeToast]
  );

  const toast = {
    success: (msg, dur) => addToast(msg, 'success', dur),
    error: (msg, dur) => addToast(msg, 'error', dur),
    info: (msg, dur) => addToast(msg, 'info', dur),
  };

  return (
    <ToastContext.Provider value={{ toast, addToast, removeToast }}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print"
        >
          {toasts.map((t) => {
            const isErr = t.variant === 'error';
            const isSuccess = t.variant === 'success';
            const Icon = isErr ? AlertCircle : isSuccess ? CheckCircle2 : Info;
            return (
              <div
                key={t.id}
                className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#18202B] px-4 py-3 shadow-popover text-xs sm:text-sm text-[#0F1111] dark:text-[#F3F4F6] animate-page-enter"
              >
                <Icon
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    isErr
                      ? 'text-[#CC0C39] dark:text-rose-400'
                      : isSuccess
                      ? 'text-[#067D62] dark:text-emerald-400'
                      : 'text-[#FF9900] dark:text-[#FEBD69]'
                  }`}
                />
                <span className="flex-1 leading-snug">{t.message}</span>
                <button
                  type="button"
                  onClick={() => removeToast(t.id)}
                  aria-label="Dismiss notification"
                  className="text-slate-400 hover:text-[#0F1111] dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toast: { success: () => {}, error: () => {}, info: () => {} },
    };
  }
  return ctx;
}
