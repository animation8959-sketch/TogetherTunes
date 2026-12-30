import React, { createContext, useContext, useState } from 'react';

interface Toast {
  id: string;
  message: string;
  tone?: 'teal' | 'coral' | 'sage' | 'ochre';
}

interface ToastCtx {
  notify: (message: string, tone?: Toast['tone']) => void;
}

const ToastContext = createContext<ToastCtx>({ notify: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = (message: string, tone: Toast['tone'] = 'teal') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  };

  const toneCls: Record<NonNullable<Toast['tone']>, string> = {
    teal: 'bg-teal-deep text-ivory border-ochre/40',
    coral: 'bg-coral-deep text-ivory border-ivory/30',
    sage: 'bg-sage-soft text-sage-deep border-sage/50',
    ochre: 'bg-ochre text-ink border-ink/10',
  };

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-xs sm:max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            className={`pointer-events-auto cursor-pointer px-4 py-3 rounded-2xl border shadow-polaroid text-sm font-medium transition-all ${toneCls[t.tone || 'teal']}`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
