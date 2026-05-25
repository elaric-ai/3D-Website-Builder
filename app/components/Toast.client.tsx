import { useStore } from '@nanostores/react';
import { toastStore, removeToast } from '~/lib/stores/toast';
import { classNames } from '~/utils/classNames';

export function Toast() {
  const toasts = useStore(toastStore);

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 space-y-2 pointer-events-none max-w-md">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={classNames(
            'px-4 py-3 rounded-md shadow-lg flex items-center gap-3 pointer-events-auto animate-in fade-in slide-in-from-top-4 duration-300',
            {
              'bg-green-500/90 text-white': toast.type === 'success',
              'bg-red-500/90 text-white': toast.type === 'error',
              'bg-blue-500/90 text-white': toast.type === 'info',
              'bg-yellow-500/90 text-white': toast.type === 'warning',
            }
          )}
        >
          <div className="flex-1">{toast.message}</div>
        </div>
      ))}
    </div>
  );
}
