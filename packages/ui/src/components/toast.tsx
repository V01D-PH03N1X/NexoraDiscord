'use client';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import * as React from 'react';
import { cn } from '../cn';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
}

const ToastCtx = React.createContext<((t: Omit<ToastItem, 'id'>) => void) | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const push = React.useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s.slice(-4), { ...t, id }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), t.kind === 'error' ? 8000 : 4000);
  }, []);
  const icons = { success: CheckCircle2, error: XCircle, info: Info };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2">
        {items.map((t) => {
          const Icon = icons[t.kind];
          return (
            <div key={t.id} className="pointer-events-auto flex gap-3 rounded-lg border border-border bg-popover p-3 shadow-lg">
              <Icon className={cn('mt-0.5 size-4 shrink-0', t.kind === 'success' && 'text-emerald-500', t.kind === 'error' && 'text-destructive', t.kind === 'info' && 'text-sky-500')} />
              <div className="flex-1 text-sm">
                <p className="font-medium">{t.title}</p>
                {t.description && <p className="text-muted-foreground">{t.description}</p>}
              </div>
              <button type="button" aria-label="Schließen" onClick={() => setItems((s) => s.filter((x) => x.id !== t.id))} className="text-muted-foreground hover:text-foreground">
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastCtx);
  if (!ctx) throw new Error('useToast außerhalb von ToastProvider');
  return {
    success: (title: string, description?: string) => ctx({ kind: 'success', title, description }),
    error: (title: string, description?: string) => ctx({ kind: 'error', title, description }),
    info: (title: string, description?: string) => ctx({ kind: 'info', title, description }),
  };
}
