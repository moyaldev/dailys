import React from 'react';

const DAILYST_LOGO_SRC = '/assets/aistudio/image_2e1d8c67.png';

interface DailystMarkProps {
  className?: string;
  /**
   * 'badge': renders inside a crisp rounded tile.
   * 'auto': clean rounded icon mark for light/dark themes.
   * 'dark-surface': clean rounded icon mark suited for dark surfaces.
   */
  tone?: 'auto' | 'dark-surface' | 'badge';
  shape?: 'tile' | 'circle';
}

export const DailystMark: React.FC<DailystMarkProps> = ({
  className = 'w-8 h-8',
  tone = 'badge',
  shape = 'tile',
}) => {
  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-[28%]';
  const frameClass =
    tone === 'badge'
      ? `${radiusClass} bg-white border border-[#CFD8F7] dark:border-[#343C66] shadow-xs`
      : `${radiusClass} bg-white shadow-xs ring-1 ring-black/5 dark:ring-white/15`;

  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden select-none ${frameClass} ${className}`}
      aria-hidden="true"
    >
      <img
        src={DAILYST_LOGO_SRC}
        alt="Dailyst"
        draggable={false}
        className="w-full h-full object-cover scale-[2.2] pointer-events-none"
      />
    </span>
  );
};

interface DailystLogoProps {
  markClassName?: string;
  textClassName?: string;
  showTagline?: boolean;
  tone?: 'auto' | 'dark-surface' | 'badge';
  wordmarkOnDark?: boolean;
}

export const DailystLogo: React.FC<DailystLogoProps> = ({
  markClassName = 'w-9 h-9',
  textClassName = 'text-base',
  showTagline = false,
  tone = 'badge',
  wordmarkOnDark = false,
}) => {
  const onDarkText = wordmarkOnDark || tone === 'dark-surface';

  return (
    <div className="inline-flex items-center gap-2.5 min-w-0">
      <DailystMark className={`${markClassName} shrink-0`} tone={tone} />
      <div className="min-w-0 leading-tight">
        <span
          className={`font-display font-bold tracking-tight block ${textClassName} ${
            onDarkText ? 'text-white' : 'text-[#14162D] dark:text-[#F0F2FF]'
          }`}
        >
          Daily
          <span
            className={
              onDarkText
                ? 'text-[#6FE3D5]'
                : 'bg-gradient-to-r from-[#5248E5] via-[#2D8FE0] to-[#10B981] bg-clip-text text-transparent dark:from-[#9D96FC] dark:to-[#6EE7B7]'
            }
          >
            st
          </span>
        </span>
        {showTagline && (
          <span
            className={`block text-[11px] font-medium truncate ${
              onDarkText ? 'text-[#9BA2C8]' : 'text-[#7C82A6] dark:text-[#858CB2]'
            }`}
          >
            Ritme harian, tugas &amp; keuangan Anda
          </span>
        )}
      </div>
    </div>
  );
};
