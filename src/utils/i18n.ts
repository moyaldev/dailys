import { ModuleId } from '../types/lifesync';

export type AppLanguage = 'id' | 'en';

export const CS_WHATSAPP_NUMBER = '+62 819-9752-5144';
export const CS_WHATSAPP_URL =
  'https://wa.me/6281997525144?text=Halo%20CS%20LifeSync%2C%20saya%20membutuhkan%20bantuan%20terkait%20akun%20LifeSync%20saya.';

export function getNavLabel(id: ModuleId, lang: AppLanguage = 'id'): { label: string; shortLabel: string } {
  const isEn = lang === 'en';
  switch (id) {
    case 'dashboard':
      return { label: isEn ? 'Today' : 'Hari Ini', shortLabel: isEn ? 'Today' : 'Hari Ini' };
    case 'tasks':
      return { label: isEn ? 'Tasks & Focus' : 'Tugas & Fokus', shortLabel: isEn ? 'Tasks' : 'Tugas' };
    case 'calendar':
      return { label: isEn ? 'Calendar' : 'Kalender', shortLabel: isEn ? 'Calendar' : 'Kalender' };
    case 'habits':
      return { label: isEn ? 'Habits & Health' : 'Kebiasaan & Sehat', shortLabel: isEn ? 'Habits' : 'Kebiasaan' };
    case 'goals':
      return { label: isEn ? 'Goals' : 'Tujuan', shortLabel: isEn ? 'Goals' : 'Tujuan' };
    case 'notes':
      return { label: isEn ? 'Journal & Notes' : 'Jurnal & Catatan', shortLabel: isEn ? 'Notes' : 'Catatan' };
    case 'finance':
      return { label: isEn ? 'Finance' : 'Keuangan', shortLabel: isEn ? 'Finance' : 'Keuangan' };
    case 'friends':
      return { label: isEn ? 'Friends & Chat' : 'Teman & Chat', shortLabel: isEn ? 'Friends' : 'Teman' };
    case 'analytics':
      return { label: isEn ? 'Progress' : 'Perkembangan', shortLabel: isEn ? 'Progress' : 'Progres' };
    case 'trash':
      return { label: isEn ? 'Trash' : 'Sampah', shortLabel: isEn ? 'Trash' : 'Sampah' };
    case 'help':
      return { label: isEn ? 'FAQ & Support' : 'FAQ & Bantuan', shortLabel: isEn ? 'Help' : 'Bantuan' };
    case 'settings':
      return { label: isEn ? 'Settings' : 'Pengaturan', shortLabel: isEn ? 'Settings' : 'Atur' };
    case 'admin':
      return { label: isEn ? 'License Manager' : 'Manajemen ID', shortLabel: 'Admin' };
    default:
      return { label: 'LifeSync', shortLabel: 'LifeSync' };
  }
}

export function getStoredUiLanguage(): AppLanguage {
  try {
    const raw = localStorage.getItem('lifesync_ui_lang');
    return raw === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
}

export function saveUiLanguagePreference(lang: AppLanguage): void {
  try {
    localStorage.setItem('lifesync_ui_lang', lang);
  } catch {
    // ignore storage errors
  }
}

export function getStoredDeviceNotifPreference(): boolean {
  try {
    const raw = localStorage.getItem('lifesync_ui_device_notif');
    return raw !== 'off';
  } catch {
    return true;
  }
}

export function saveDeviceNotifPreference(enabled: boolean): void {
  try {
    localStorage.setItem('lifesync_ui_device_notif', enabled ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
}

export function getStoredTimerSoundPreference(): boolean {
  try {
    const raw = localStorage.getItem('lifesync_ui_timer_sound');
    return raw !== 'off';
  } catch {
    return true;
  }
}

export function saveTimerSoundPreference(enabled: boolean): void {
  try {
    localStorage.setItem('lifesync_ui_timer_sound', enabled ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
}

export function getLocalizedAppTitle(lang: AppLanguage): string {
  return lang === 'en'
    ? 'LifeSync — Personal Activity, Habit & Finance Organizer'
    : 'LifeSync — Pengatur Aktivitas, Kebiasaan & Keuangan Pribadi';
}

