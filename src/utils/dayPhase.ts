import { AppLanguage } from './i18n';

export type DayPhase = 'pagi' | 'siang' | 'sore' | 'malam';

export function getDayPhase(hour: number = new Date().getHours()): DayPhase {
  if (hour >= 5 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
}

export const DAY_PHASE_META: Record<
  DayPhase,
  {
    labelId: string;
    labelEn: string;
    themeColorLight: string;
    themeColorDark: string;
  }
> = {
  pagi: {
    labelId: 'Pagi',
    labelEn: 'Morning',
    themeColorLight: '#5B6CF0',
    themeColorDark: '#121836',
  },
  siang: {
    labelId: 'Siang',
    labelEn: 'Midday',
    themeColorLight: '#2884EC',
    themeColorDark: '#0D1C33',
  },
  sore: {
    labelId: 'Sore',
    labelEn: 'Afternoon',
    themeColorLight: '#C95A6B',
    themeColorDark: '#1C142B',
  },
  malam: {
    labelId: 'Malam',
    labelEn: 'Night',
    themeColorLight: '#4B50D6',
    themeColorDark: '#090D1E',
  },
};

export function getDayPhaseLabel(phase: DayPhase, lang: AppLanguage): string {
  const meta = DAY_PHASE_META[phase];
  return lang === 'en' ? meta.labelEn : meta.labelId;
}

export function applyDayPhaseToDocument(
  phase: DayPhase,
  resolvedTheme: 'light' | 'dark' = 'light'
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.dayphase = phase;
  const meta = DAY_PHASE_META[phase];
  const themeColor = resolvedTheme === 'dark' ? meta.themeColorDark : meta.themeColorLight;
  const metaEl = document.querySelector('meta[name="theme-color"]');
  if (metaEl) {
    metaEl.setAttribute('content', themeColor);
  }
}
