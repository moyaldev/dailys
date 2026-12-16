import React from 'react';
import { LucideIcon, Plus } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="paper-card border-dashed border-[#C5CDC4] dark:border-[#39443F] px-4 sm:px-6 py-8 sm:py-12 text-center flex flex-col items-center justify-center">
      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#E9F2EC] dark:bg-[#172B22] text-[#276749] dark:text-[#76CEAA] flex items-center justify-center mb-3 sm:mb-4 transition-transform duration-150 hover:scale-105">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="font-display text-sm sm:text-base font-bold text-[#161A18] dark:text-[#EEF1EF]">{title}</h3>
      <p className="text-xs sm:text-sm text-[#707872] dark:text-[#8B958F] mt-1 sm:mt-1.5 max-w-md leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 sm:mt-5 editorial-btn editorial-primary min-h-[38px] sm:min-h-[40px] px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
};
