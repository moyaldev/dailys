import React from 'react';
import { UserSettings } from '../../types/lifesync';

export interface LifeSyncAvatarPreset {
  id: string;
  label: string;
  labelEn: string;
  bg: string;
  render: (initials: string) => React.ReactNode;
}

export const LIFESYNC_AVATARS: LifeSyncAvatarPreset[] = [
  {
    id: 'initials',
    label: 'Inisial',
    labelEn: 'Initials',
    bg: 'bg-[#FDF1CB] dark:bg-[#2B2514] text-[#141413] dark:text-[#FDF1CB]',
    render: (initials) => <span className="font-display font-bold leading-none">{initials}</span>,
  },
  {
    id: 'sunrise',
    label: 'Fajar',
    labelEn: 'Sunrise',
    bg: 'bg-[#FEF3C7] dark:bg-[#3A2D12]',
    render: () => (
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" fill="#FEF3C7" />
        <circle cx="20" cy="19" r="8" fill="#F59E0B" />
        <path d="M4 31c5-5 11-7 16-7s11 2 16 7v9H4v-9z" fill="#D97706" opacity="0.35" />
        <path d="M4 34c6-4 12-5 16-5s10 1 16 5v6H4v-6z" fill="#B45309" opacity="0.55" />
      </svg>
    ),
  },
  {
    id: 'sage',
    label: 'Daun Sage',
    labelEn: 'Sage Leaf',
    bg: 'bg-[#E4F2E6] dark:bg-[#17271B]',
    render: () => (
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" fill="#E4F2E6" />
        <path d="M29 10C18 10 11 18 11 29c11 0 18-7 18-19z" fill="#246348" />
        <path d="M12 29c4-5 9-10 15-15" stroke="#E4F2E6" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  {
    id: 'ocean',
    label: 'Samudra',
    labelEn: 'Ocean',
    bg: 'bg-[#DFEEFD] dark:bg-[#162434]',
    render: () => (
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" fill="#DFEEFD" />
        <circle cx="27" cy="12" r="4" fill="#60A5FA" />
        <path d="M0 24c5-3 10-3 15 0s10 3 15 0 7-3 10 0v16H0V24z" fill="#2563EB" opacity="0.7" />
        <path d="M0 29c6-2 11-2 17 0s11 2 16 0 5-1 7 0v11H0V29z" fill="#1D4ED8" />
      </svg>
    ),
  },
  {
    id: 'lavender',
    label: 'Awan Senja',
    labelEn: 'Dusk Cloud',
    bg: 'bg-[#EDE9FE] dark:bg-[#231D36]',
    render: () => (
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" fill="#EDE9FE" />
        <circle cx="20" cy="16" r="6" fill="#7C3AED" />
        <path d="M10 34c0-5.5 4.5-9 10-9s10 3.5 10 9" fill="#5B21B6" />
      </svg>
    ),
  },
  {
    id: 'coral',
    label: 'Koral',
    labelEn: 'Coral',
    bg: 'bg-[#FDE0DF] dark:bg-[#321B1C]',
    render: () => (
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" fill="#FDE0DF" />
        <circle cx="20" cy="15.5" r="5.5" fill="#E11D48" />
        <path d="M9.5 34c1-5.8 5.2-9 10.5-9s9.5 3.2 10.5 9" fill="#BE123C" />
        <circle cx="18" cy="15" r="0.8" fill="#FFF" />
        <circle cx="22" cy="15" r="0.8" fill="#FFF" />
      </svg>
    ),
  },
  {
    id: 'cat',
    label: 'Kucing',
    labelEn: 'Cat',
    bg: 'bg-[#F5EFE6] dark:bg-[#2A241E]',
    render: () => (
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" fill="#F5EFE6" />
        <path d="M11 26V13l5 4h8l5-4v13c0 5-4 8-9 8s-9-3-9-8z" fill="#292524" />
        <circle cx="16.5" cy="22" r="1.4" fill="#FDE68A" />
        <circle cx="23.5" cy="22" r="1.4" fill="#FDE68A" />
        <path d="M18.5 25l1.5 1.3 1.5-1.3" stroke="#FCA5A5" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  {
    id: 'orbit',
    label: 'Orbit',
    labelEn: 'Orbit',
    bg: 'bg-[#1E1F1B] dark:bg-[#242823]',
    render: () => (
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <rect width="40" height="40" fill="#1E1F1B" />
        <circle cx="20" cy="20" r="6.5" fill="#67C599" />
        <ellipse cx="20" cy="20" rx="14" ry="5" transform="rotate(-25 20 20)" stroke="#F3F5F2" strokeWidth="1.6" fill="none" />
        <circle cx="31" cy="14" r="2.2" fill="#FBBF24" />
      </svg>
    ),
  },
];

interface UserAvatarProps {
  settings: Pick<UserSettings, 'userName' | 'avatarType' | 'avatarPreset' | 'avatarPhoto'>;
  sizeClass?: string;
  textClass?: string;
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  settings,
  sizeClass = 'w-10 h-10',
  textClass = 'text-xs',
  className = '',
}) => {
  const userName = (settings.userName || '').trim();
  const initials =
    userName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || 'LS';

  if (settings.avatarType === 'upload' && settings.avatarPhoto) {
    return (
      <div
        className={`${sizeClass} rounded-full overflow-hidden border border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF] dark:bg-[#1D223B] shrink-0 ${className}`}
      >
        <img
          src={settings.avatarPhoto}
          alt={userName || 'Profile Photo'}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const preset =
    LIFESYNC_AVATARS.find((p) => p.id === (settings.avatarPreset || 'initials')) ||
    LIFESYNC_AVATARS[0];

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden border border-[#DCE1F7] dark:border-[#293052] flex items-center justify-center shrink-0 ${preset.bg} ${textClass} ${className}`}
    >
      {preset.render(initials)}
    </div>
  );
};
