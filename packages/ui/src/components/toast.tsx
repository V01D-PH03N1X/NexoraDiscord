'use client';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import * as React from 'react';
import { cn } from '../cn';
import { t } from '@nexora/shared';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
}

const ToastCtx = React.createContext<((item: Omit<ToastItem, 'id'>) => void) | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const push = React.useCallback((item: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s.slice(-4), { ...item, id }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), item.kind === 'error' ? 8000 : 4000);
  }, []);
  const icons = { success: CheckCircle2, error: XCircle, info: Info };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2"
      >
        {items.map((item) => {
          const Icon = icons[item.kind];
          return (
            <div
              key={item.id}
              className="pointer-events-auto flex gap-3 rounded-lg border border-border bg-popover p-3 shadow-lg"
            >
              <Icon
                className={cn(
                  'mt-0.5 size-4 shrink-0',
                  item.kind === 'success' && 'text-emerald-500',
                  item.kind === 'error' && 'text-destructive',
                  item.kind === 'info' && 'text-sky-500',
                )}
              />
              <div className="flex-1 text-sm">
                <p className="font-medium">{item.title}</p>
                {item.description && <p className="text-muted-foreground">{item.description}</p>}
              </div>
              <button
                type="button"
                aria-label={t('Schließen')}
                onClick={() => setItems((s) => s.filter((x) => x.id !== item.id))}
                className="text-muted-foreground hover:text-foreground"
              >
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
  if (!ctx) throw new Error(t('useToast außerhalb von ToastProvider'));
  return {
    success: (title: string, description?: string) => ctx({ kind: 'success', title, description }),
    error: (title: string, description?: string) => ctx({ kind: 'error', title, description }),
    info: (title: string, description?: string) => ctx({ kind: 'info', title, description }),
  };
}
