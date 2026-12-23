import React, { useId } from 'react';

interface DailystMarkProps {
  className?: string;
  /**
   * 'badge': renders inside a crisp rounded tile.
   * 'auto': transparent background with vivid strokes/fills for light/dark themes.
   * 'dark-surface': brightened accents for dark surfaces.
   */
  tone?: 'auto' | 'dark-surface' | 'badge';
}

export const DailystMark: React.FC<DailystMarkProps> = ({
  className = 'w-8 h-8',
  tone = 'badge',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `dy-bg-${uid}`;
  const spineId = `dy-spine-${uid}`;
  const arcId = `dy-arc-${uid}`;
  const sunId = `dy-sun-${uid}`;
  const checkId = `dy-check-${uid}`;
  const isDarkSurface = tone === 'dark-surface';

  const defs = (
    <defs>
      <linearGradient id={bgId} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="55%" stopColor="#EEF2FF" />
        <stop offset="100%" stopColor="#E3F5FF" />
      </linearGradient>
      {/* Vertical planner spine: deep indigo-violet */}
      <linearGradient id={spineId} x1="10" y1="9" x2="14.5" y2="31" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={isDarkSurface ? '#9E97FC' : '#5248E5'} />
        <stop offset="100%" stopColor={isDarkSurface ? '#7C73F7' : '#7A70F8'} />
      </linearGradient>
      {/* Sweeping "D" day-cycle arc: indigo -> sky -> calm twilight */}
      <linearGradient id={arcId} x1="16" y1="10" x2="31" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={isDarkSurface ? '#948DFD' : '#6259EE'} />
        <stop offset="55%" stopColor={isDarkSurface ? '#59B4F2' : '#2D8FE0'} />
        <stop offset="100%" stopColor={isDarkSurface ? '#6CE3D1' : '#14AD9B'} />
      </linearGradient>
      {/* Morning sun orb representing each new day */}
      <linearGradient id={sunId} x1="17" y1="13" x2="22" y2="19" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FCD34D" />
        <stop offset="100%" stopColor="#F97316" />
      </linearGradient>
      {/* Daily completion checkmark representing tasks & habits */}
      <linearGradient id={checkId} x1="17" y1="25" x2="26" y2="19" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={isDarkSurface ? '#34D399' : '#0E9F8E'} />
        <stop offset="100%" stopColor={isDarkSurface ? '#6EE7B7' : '#10B981'} />
      </linearGradient>
    </defs>
  );

  // Meaningful "D" emblem:
  // - Left vertical spine = Daily agenda/journal page
  // - Curved "D" orbital arc = Continuous daily time cycle (pagi -> malam)
  // - Inner sun orb = Daily energy & clarity
  // - Inner checkmark = Daily habits & tasks completed
  const glyph = (
    <>
      <rect x="9.6" y="9" width="4.4" height="22" rx="2.2" fill={`url(#${spineId})`} />
      <path
        d="M16.2 10.8 H20.4 C26.6 10.8 30.8 14.7 30.8 20 C30.8 25.3 26.6 29.2 20.4 29.2 H16.2"
        stroke={`url(#${arcId})`}
        strokeWidth="3.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="19.5" cy="16.2" r="2.5" fill={`url(#${sunId})`} />
      <path
        d="M17.1 22.3 L19.9 24.9 L25.5 18.9"
        stroke={`url(#${checkId})`}
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  );

  if (tone === 'badge') {
    return (
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        {defs}
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="12"
          fill={`url(#${bgId})`}
          stroke="#CFD8F7"
          strokeWidth="1.2"
        />
        {glyph}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {defs}
      {glyph}
    </svg>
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
