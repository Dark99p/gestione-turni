import { useSyncExternalStore } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  tipo: ToastType;
  titolo?: string;
  messaggio: string;
  durata: number | null; // null = non si chiude da solo (errori)
}

// ponytail: store esterno minimale invece di un Context provider — un solo consumer
// (ToastContainer) e nessun bisogno di ri-render dell'albero React alla chiusura app.
let toasts: ToastItem[] = [];
const listeners = new Set<() => void>();
function emit() { listeners.forEach(l => l()); }

export function dismissToast(id: string) {
  toasts = toasts.filter(t => t.id !== id);
  emit();
}

function push(tipo: ToastType, messaggio: string, titolo?: string) {
  const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const durata = tipo === 'error' ? null : 4000;
  toasts = [...toasts, { id, tipo, titolo, messaggio, durata }];
  emit();
  if (durata !== null) setTimeout(() => dismissToast(id), durata);
}

export function useToastList(): ToastItem[] {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb); },
    () => toasts,
  );
}

export function useToast() {
  return {
    success: (msg: string, titolo?: string) => push('success', msg, titolo),
    error:   (msg: string, titolo?: string) => push('error', msg, titolo),
    warning: (msg: string, titolo?: string) => push('warning', msg, titolo),
    info:    (msg: string, titolo?: string) => push('info', msg, titolo),
  };
}
