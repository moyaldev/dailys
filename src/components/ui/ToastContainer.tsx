import React from 'react';
import { AlertCircle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react';
import { useLifeSync } from '../../context/LifeSyncContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast, resolvedLanguage } = useLifeSync();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-16 lg:bottom-5 right-0 sm:right-4 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-3 sm:px-0">
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'error' ? AlertCircle : toast.type === 'info' ? Info : CheckCircle2;
        const iconColor =
          toast.type === 'error'
            ? 'text-[#E24A72] dark:text-[#F69AB6]'
            : toast.type === 'info'
            ? 'text-[#4FB4D6] dark:text-[#74D2F5]'
            : 'text-[#746DF0] dark:text-[#9C96FB]';
        return (
          <div
            key={toast.id}
            className="pointer-events-auto bg-white/95 dark:bg-[#161A2E]/95 backdrop-blur-md border border-[#DCE1F7] dark:border-[#293052] rounded-2xl sm:rounded-full flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm text-[#14162D] dark:text-[#F0F2FF] shadow-lg module-enter"
            role="status"
          >
            <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
            <span className="flex-1 min-w-0 font-medium truncate">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={toast.action.onClick}
                className="editorial-btn btn-restore-soft inline-flex items-center gap-1 px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-full shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{toast.action.label}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="p-1 rounded-full text-[#7C82A6] hover:text-[#14162D] hover:bg-[#746DF0]/10 dark:hover:text-[#F0F2FF] dark:hover:bg-white/10 active:scale-90 transition-all cursor-pointer shrink-0"
              aria-label={resolvedLanguage === 'en' ? 'Dismiss notification' : 'Tutup notifikasi'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
