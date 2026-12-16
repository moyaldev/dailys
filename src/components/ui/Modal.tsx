import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { getStoredUiLanguage } from '../../utils/i18n';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}

const WIDTH_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-3xl',
};

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'md',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2.5 sm:p-6 bg-[#141413]/40 backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${WIDTH_CLASSES[maxWidth]} bg-[#FFFFFF] dark:bg-[#171B19] border border-[#DDE2DC] dark:border-[#29312D] rounded-[24px] sm:rounded-[28px] shadow-[0_24px_60px_-16px_rgba(22,26,24,0.24)] overflow-hidden flex flex-col max-h-[88vh] module-enter`}
      >
        <div className="flex items-start justify-between gap-3 px-5 sm:px-7 py-4 sm:py-5 border-b border-[#DDE2DC] dark:border-[#29312D] bg-[#F5F7F5] dark:bg-[#1C211F]">
          <div className="min-w-0">
            <h2
              id="modal-title"
              className="font-display text-base sm:text-lg font-bold tracking-tight text-[#161A18] dark:text-[#EEF1EF] truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#707872] dark:text-[#8B958F] mt-1">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full editorial-secondary inline-flex items-center justify-center -mr-1 active:scale-90 transition-all cursor-pointer"
            aria-label={getStoredUiLanguage() === 'en' ? 'Close dialog' : 'Tutup dialog'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 sm:px-7 py-5 sm:py-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
