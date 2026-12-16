import React, { useId } from 'react';

interface LifeSyncMarkProps {
  className?: string;
  /**
   * 'badge': renders inside a bright, cheerful morning-cream/mint/sky tile.
   * 'auto': transparent background with rich lively strokes for light/dark themes.
   * 'dark-surface': transparent background with brightened strokes for dark surfaces.
   */
  tone?: 'auto' | 'dark-surface' | 'badge';
}

/**
 * Simbol resmi LifeSync:
 * - Latar Cerah Hangat-Mint-Langit: Melambangkan kehidupan yang ceria, tenang, dan penuh harapan.
 * - Lengkungan Hijau (atas-kiri): Pertumbuhan, kebiasaan sehat & vitalitas harian.
 * - Lengkungan Biru (bawah-kanan): Fokus, keteraturan waktu & kejernihan finansial.
 * - Inti Emas Cerah (pusat): Momen "Hari Ini" tempat seluruh ritme hidup bertemu harmonis.
 */
export const LifeSyncMark: React.FC<LifeSyncMarkProps> = ({
  className = 'w-8 h-8',
  tone = 'badge',
}) => {
  const uid = useId().replace(/:/g, '');
  const greenId = `ls-green-${uid}`;
  const blueId = `ls-blue-${uid}`;
  const goldId = `ls-gold-${uid}`;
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
            <stop offset="0%" stopColor="#FFFDF4" />
            <stop offset="52%" stopColor="#ECF8F1" />
            <stop offset="100%" stopColor="#E4F0FB" />
          </linearGradient>
          <linearGradient id={greenId} x1="9" y1="28" x2="25" y2="9" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#247A53" />
            <stop offset="100%" stopColor="#43A87A" />
          </linearGradient>
          <linearGradient id={blueId} x1="31" y1="12" x2="15" y2="31" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2C64A3" />
            <stop offset="100%" stopColor="#5493D3" />
          </linearGradient>
          <linearGradient id={goldId} x1="17" y1="17" x2="23" y2="23" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F9CA56" />
            <stop offset="100%" stopColor="#DC9523" />
          </linearGradient>
        </defs>
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="11"
          fill={`url(#${bgId})`}
          stroke="#C8E0D2"
          strokeWidth="1.2"
        />
        <path
          d="M 10.17 26.88 A 12 12 0 0 1 18.95 8.05 C 23.95 7.61 26.8 10.6 24.0 15.2"
          stroke={`url(#${greenId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M 29.83 13.12 A 12 12 0 0 1 21.05 31.95 C 16.05 32.39 13.2 29.4 16.0 24.8"
          stroke={`url(#${blueId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="20" cy="20" r="4.6" fill="#FDE7B0" opacity="0.55" />
        <circle cx="20" cy="20" r="2.8" fill={`url(#${goldId})`} />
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
        <linearGradient id={greenId} x1="9" y1="28" x2="25" y2="9" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDarkSurface ? '#4BA079' : '#247A53'} />
          <stop offset="100%" stopColor={isDarkSurface ? '#74CCA4' : '#43A87A'} />
        </linearGradient>
        <linearGradient id={blueId} x1="31" y1="12" x2="15" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDarkSurface ? '#6599D1' : '#2C64A3'} />
          <stop offset="100%" stopColor={isDarkSurface ? '#92BDEB' : '#5493D3'} />
        </linearGradient>
        <linearGradient id={goldId} x1="17" y1="17" x2="23" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F9CA56" />
          <stop offset="100%" stopColor="#DC9523" />
        </linearGradient>
      </defs>
      <path
        d="M 10.17 26.88 A 12 12 0 0 1 18.95 8.05 C 23.95 7.61 26.8 10.6 24.0 15.2"
        stroke={`url(#${greenId})`}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M 29.83 13.12 A 12 12 0 0 1 21.05 31.95 C 16.05 32.39 13.2 29.4 16.0 24.8"
        stroke={`url(#${blueId})`}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="2.9" fill={`url(#${goldId})`} />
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
            onDarkText ? 'text-white' : 'text-[#161A18] dark:text-[#EEF1EF]'
          }`}
        >
          Life<span className={onDarkText ? 'text-[#74CCA4]' : 'text-[#247A53] dark:text-[#6EC29B]'}>Sync</span>
        </span>
        {showTagline && (
          <span
            className={`block text-[11px] font-medium truncate ${
              onDarkText ? 'text-[#9BA8A1]' : 'text-[#707872] dark:text-[#8B958F]'
            }`}
          >
            Selaras dalam setiap ritme hari
          </span>
        )}
      </div>
    </div>
  );
};
