import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useLifeSync } from '../../context/LifeSyncContext';

export const ConfirmModal: React.FC = () => {
  const { confirmState, closeConfirm, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';

  if (!confirmState) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-5 bg-[#141413]/45 backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeConfirm();
      }}
      role="alertdialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md paper-card p-5 sm:p-7 shadow-2xl module-enter">
        <div className="flex items-start gap-3 sm:gap-4">
          <div
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              confirmState.danger !== false
                ? 'bg-[#FAEAEC] text-[#992A34] dark:bg-[#31181B] dark:text-[#EA99A0]'
                : 'bg-[#E9F2EC] text-[#276749] dark:bg-[#172B22] dark:text-[#76CEAA]'
            }`}
          >
            <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#161A18] dark:text-[#EEF1EF]">
              {confirmState.title}
            </h3>
            <p className="text-xs sm:text-sm text-[#707872] dark:text-[#8B958F] mt-1 leading-relaxed">
              {confirmState.message}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 mt-5 sm:mt-6">
          <button
            type="button"
            onClick={closeConfirm}
            className="editorial-btn editorial-secondary min-h-[38px] sm:min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {isEn ? 'Cancel' : 'Batal'}
          </button>
          <button
            type="button"
            onClick={() => {
              confirmState.onConfirm();
              closeConfirm();
            }}
            className={`editorial-btn min-h-[38px] sm:min-h-[40px] px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold cursor-pointer ${
              confirmState.danger !== false ? 'btn-danger' : 'editorial-primary'
            }`}
          >
            {confirmState.confirmLabel || (isEn ? 'Delete' : 'Hapus')}
          </button>
        </div>
      </div>
    </div>
  );
};
