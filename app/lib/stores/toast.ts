import { atom } from 'nanostores';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

export const toastStore = atom<Toast[]>([]);

let toastId = 0;

export function addToast(message: string, type: ToastType = 'info', duration = 3000) {
  const id = `toast-${++toastId}`;
  const toast: Toast = { id, message, type, duration };
  
  toastStore.set([...toastStore.get(), toast]);
  
  if (duration > 0) {
    setTimeout(() => removeToast(id), duration);
  }
  
  return id;
}

export function removeToast(id: string) {
  toastStore.set(toastStore.get().filter(t => t.id !== id));
}

export function clearToasts() {
  toastStore.set([]);
}
