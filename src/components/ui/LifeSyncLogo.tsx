import React, { useId } from 'react';

interface LifeSyncMarkProps {
  className?: string;
  /**
   * 'badge': renders inside a serene lavender-to-aqua cloud tile.
   * 'auto': transparent background with rich lively strokes for light/dark themes.
   * 'dark-surface': transparent background with brightened strokes for dark surfaces.
   */
  tone?: 'auto' | 'dark-surface' | 'badge';
}

export const LifeSyncMark: React.FC<LifeSyncMarkProps> = ({
  className = 'w-8 h-8',
  tone = 'badge',
}) => {
  const uid = useId().replace(/:/g, '');
  const violetId = `ls-violet-${uid}`;
  const aquaId = `ls-aqua-${uid}`;
  const sunId = `ls-sun-${uid}`;
  const bgId = `ls-bg-${uid}`;

  if (tone === 'badge') {
    return (
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgId} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="52%" stopColor="#EEF0FF" />
            <stop offset="100%" stopColor="#E3F4FF" />
          </linearGradient>
          <linearGradient id={violetId} x1="9" y1="28" x2="25" y2="9" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6D64EC" />
            <stop offset="100%" stopColor="#9C8FF9" />
          </linearGradient>
          <linearGradient id={aquaId} x1="31" y1="12" x2="15" y2="31" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2D9AC4" />
            <stop offset="100%" stopColor="#62C7E8" />
          </linearGradient>
          <linearGradient id={sunId} x1="17" y1="17" x2="23" y2="23" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="12"
          fill={`url(#${bgId})`}
          stroke="#D3DAF7"
          strokeWidth="1.2"
        />
        <path
          d="M 10.17 26.88 A 12 12 0 0 1 18.95 8.05 C 23.95 7.61 26.8 10.6 24.0 15.2"
          stroke={`url(#${violetId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M 29.83 13.12 A 12 12 0 0 1 21.05 31.95 C 16.05 32.39 13.2 29.4 16.0 24.8"
          stroke={`url(#${aquaId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="20" cy="20" r="4.6" fill="#E6E4FF" opacity="0.7" />
        <circle cx="20" cy="20" r="2.8" fill={`url(#${sunId})`} />
      </svg>
    );
  }

  const isDarkSurface = tone === 'dark-surface';

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={violetId} x1="9" y1="28" x2="25" y2="9" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDarkSurface ? '#958EFB' : '#6D64EC'} />
          <stop offset="100%" stopColor={isDarkSurface ? '#B5B0FC' : '#9C8FF9'} />
        </linearGradient>
        <linearGradient id={aquaId} x1="31" y1="12" x2="15" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDarkSurface ? '#5AC1E4' : '#2D9AC4'} />
          <stop offset="100%" stopColor={isDarkSurface ? '#8AD9F4' : '#62C7E8'} />
        </linearGradient>
        <linearGradient id={sunId} x1="17" y1="17" x2="23" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path
        d="M 10.17 26.88 A 12 12 0 0 1 18.95 8.05 C 23.95 7.61 26.8 10.6 24.0 15.2"
        stroke={`url(#${violetId})`}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M 29.83 13.12 A 12 12 0 0 1 21.05 31.95 C 16.05 32.39 13.2 29.4 16.0 24.8"
        stroke={`url(#${aquaId})`}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="2.9" fill={`url(#${sunId})`} />
    </svg>
  );
};

interface LifeSyncLogoProps {
  markClassName?: string;
  textClassName?: string;
  showTagline?: boolean;
  tone?: 'auto' | 'dark-surface' | 'badge';
  wordmarkOnDark?: boolean;
}

export const LifeSyncLogo: React.FC<LifeSyncLogoProps> = ({
  markClassName = 'w-9 h-9',
  textClassName = 'text-base',
  showTagline = false,
  tone = 'badge',
  wordmarkOnDark = false,
}) => {
  const onDarkText = wordmarkOnDark || tone === 'dark-surface';

  return (
    <div className="inline-flex items-center gap-2.5 min-w-0">
      <LifeSyncMark className={`${markClassName} shrink-0`} tone={tone} />
      <div className="min-w-0 leading-tight">
        <span
          className={`font-display font-bold tracking-tight block ${textClassName} ${
            onDarkText ? 'text-white' : 'text-[#14162D] dark:text-[#F0F2FF]'
          }`}
        >
          Life
          <span
            className={
              onDarkText
                ? 'text-[#A29BFE]'
                : 'bg-gradient-to-r from-[#6D64EC] to-[#3AA5CE] bg-clip-text text-transparent dark:from-[#9D96FC] dark:to-[#6BCBE9]'
            }
          >
            Sync
          </span>
        </span>
        {showTagline && (
          <span
            className={`block text-[11px] font-medium truncate ${
              onDarkText ? 'text-[#9BA2C8]' : 'text-[#7C82A6] dark:text-[#858CB2]'
            }`}
          >
            Selaras dalam setiap ritme hari
          </span>
        )}
      </div>
    </div>
  );
};
