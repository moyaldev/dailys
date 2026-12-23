import {
  ActivityEntry,
  CalendarEvent,
  EisenhowerQuadrant,
  FocusPreset,
  FocusSession,
  Habit,
  LifeSyncData,
  ModuleId,
  NoteItem,
  NotificationHistoryItem,
  Task,
  TaskPriority,
  TaskRecurrence,
  TrashEntityType,
  TrashItem,
  UserSettings,
} from '../types/lifesync';
import {
  AppLanguage,
  getStoredDeviceNotifPreference,
  getStoredTimerSoundPreference,
  getStoredUiLanguage,
} from './i18n';
export type UiLanguage = AppLanguage;

export const DEFAULT_FOCUS_PRESETS: FocusPreset[] = [
  { id: 'preset-25', label: 'Fokus 25m', minutes: 25, mode: 'focus' },
  { id: 'preset-50', label: 'Fokus 50m', minutes: 50, mode: 'focus' },
  { id: 'preset-5', label: 'Istirahat 5m', minutes: 5, mode: 'break' },
];

export function getDefaultFocusPresets(lang: 'id' | 'en' = 'id'): FocusPreset[] {
  if (lang === 'en') {
    return [
      { id: 'preset-25', label: 'Focus 25m', minutes: 25, mode: 'focus' },
      { id: 'preset-50', label: 'Focus 50m', minutes: 50, mode: 'focus' },
      { id: 'preset-5', label: 'Break 5m', minutes: 5, mode: 'break' },
    ];
  }
  return DEFAULT_FOCUS_PRESETS;
}

export const STORAGE_KEY = 'dailyst_data_v1';
const LEGACY_D_STORAGE_KEY = 'dailys_data_v1';
const LEGACY_DH_STORAGE_KEY = 'dailyhub_data_v1';
const LEGACY_STORAGE_KEY = 'lifesync_data_v1';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'ls_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7);
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function createEmptyData(): LifeSyncData {
  const initialLang = getStoredUiLanguage();
  return {
    version: 3,
    settings: {
      userName: '',
      birthday: '',
      avatarType: 'preset',
      avatarPreset: 'initials',
      avatarPhoto: '',
      theme: 'light',
      language: initialLang,
      deviceNotifications: getStoredDeviceNotifPreference(),
      timerSound: getStoredTimerSoundPreference(),
      universalReminderEnabled: true,
      universalReminderIntervalDays: 1,
      universalReminderTime: '09:00',
      universalReminderAnchorDate: getTodayISO(),
      dateFormat: 'D MMM YYYY',
      monthlyNetIncome: 0,
      focusPresets: getDefaultFocusPresets(initialLang),
    },
    tasks: [],
    focusSessions: [],
    events: [],
    habits: [],
    goals: [],
    notes: [],
    wellness: [],
    finance: {
      wallets: [],
      transactions: [],
      budgets: [],
      savingsGoals: [],
      debts: [],
      subscriptions: [],
    },
    health: {
      targets: {
        waterMl: 2000,
        sleepHours: 8,
        exerciseMinutes: 30,
      },
      waterLogs: [],
      sleepLogs: [],
      exerciseLogs: [],
    },
    personal: {
      shopping: [],
      chores: [],
      importantDates: [],
    },
    bookmarks: [],
    activities: [],
    suppressedActivities: [],
    notifications: [],
    trash: [],
  };
}

export function loadData(): LifeSyncData {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem(LEGACY_D_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_DH_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return createEmptyData();
    return mergeWithDefaults(JSON.parse(raw));
  } catch {
    return createEmptyData();
  }
}

export function saveData(data: LifeSyncData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function mergeWithDefaults(raw: unknown): LifeSyncData {
  const base = createEmptyData();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const settingsRaw = (obj.settings && typeof obj.settings === 'object' ? obj.settings : {}) as Partial<UserSettings>;
  const resolvedLang: 'id' | 'en' =
    settingsRaw.language === 'en'
      ? 'en'
      : settingsRaw.language === 'id'
      ? 'id'
      : getStoredUiLanguage();
  const settings: UserSettings = {
    userName: typeof settingsRaw.userName === 'string' ? settingsRaw.userName : base.settings.userName,
    birthday: typeof settingsRaw.birthday === 'string' ? settingsRaw.birthday : '',
    avatarType: settingsRaw.avatarType === 'upload' ? 'upload' : 'preset',
    avatarPreset: typeof settingsRaw.avatarPreset === 'string' && settingsRaw.avatarPreset ? settingsRaw.avatarPreset : 'initials',
    avatarPhoto:
      typeof settingsRaw.avatarPhoto === 'string' &&
      /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(settingsRaw.avatarPhoto)
        ? settingsRaw.avatarPhoto.slice(0, 240000)
        : '',
    theme: settingsRaw.theme === 'dark' || settingsRaw.theme === 'light' ? settingsRaw.theme : base.settings.theme,
    language: resolvedLang,
    deviceNotifications:
      typeof settingsRaw.deviceNotifications === 'boolean'
        ? settingsRaw.deviceNotifications
        : getStoredDeviceNotifPreference(),
    timerSound:
      typeof settingsRaw.timerSound === 'boolean'
        ? settingsRaw.timerSound
        : getStoredTimerSoundPreference(),
    universalReminderEnabled:
      typeof settingsRaw.universalReminderEnabled === 'boolean'
        ? settingsRaw.universalReminderEnabled
        : true,
    universalReminderIntervalDays:
      typeof settingsRaw.universalReminderIntervalDays === 'number' &&
      settingsRaw.universalReminderIntervalDays >= 1
        ? Math.min(30, Math.round(settingsRaw.universalReminderIntervalDays))
        : 1,
    universalReminderTime:
      typeof settingsRaw.universalReminderTime === 'string' &&
      /^\d{2}:\d{2}$/.test(settingsRaw.universalReminderTime)
        ? settingsRaw.universalReminderTime
        : '09:00',
    universalReminderAnchorDate:
      typeof settingsRaw.universalReminderAnchorDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(settingsRaw.universalReminderAnchorDate)
        ? settingsRaw.universalReminderAnchorDate
        : getTodayISO(),
    dateFormat:
      settingsRaw.dateFormat === 'DD/MM/YYYY' ||
      settingsRaw.dateFormat === 'MM/DD/YYYY' ||
      settingsRaw.dateFormat === 'YYYY-MM-DD' ||
      settingsRaw.dateFormat === 'D MMM YYYY'
        ? settingsRaw.dateFormat
        : base.settings.dateFormat,
    monthlyNetIncome: typeof settingsRaw.monthlyNetIncome === 'number' && settingsRaw.monthlyNetIncome >= 0 ? settingsRaw.monthlyNetIncome : 0,
    focusPresets:
      Array.isArray(settingsRaw.focusPresets) && settingsRaw.focusPresets.length > 0
        ? settingsRaw.focusPresets.map((p) => ({
            id: p.id || generateId(),
            label: p.label || `${p.minutes || 25}m`,
            minutes: Math.max(1, Math.min(240, Number(p.minutes) || 25)),
            mode: p.mode === 'break' ? 'break' : 'focus',
          }))
        : getDefaultFocusPresets(resolvedLang),
  };

  const fin = (obj.finance && typeof obj.finance === 'object' ? obj.finance : {}) as Record<string, unknown>;
  const health = (obj.health && typeof obj.health === 'object' ? obj.health : {}) as Record<string, unknown>;
  const targets = (health.targets && typeof health.targets === 'object' ? health.targets : {}) as Record<string, unknown>;
  const personal = (obj.personal && typeof obj.personal === 'object' ? obj.personal : {}) as Record<string, unknown>;
  const legacyDigital = (obj.digital && typeof obj.digital === 'object' ? obj.digital : {}) as Record<string, unknown>;

  const rawTasks = Array.isArray(obj.tasks) ? obj.tasks : [];
  const tasks: Task[] = rawTasks.map((t: unknown) => {
    const tk = t as Partial<Task>;
    const priority = tk.priority || 'sedang';
    const defaultQuad: EisenhowerQuadrant = priority === 'tinggi' ? 'q1' : priority === 'sedang' ? 'q2' : 'q3';
    return {
      id: tk.id || generateId(),
      title: tk.title || '',
      description: tk.description || '',
      deadlineDate: tk.deadlineDate || '',
      deadlineTime: tk.deadlineTime || '',
      priority,
      eisenhower: tk.eisenhower || defaultQuad,
      recurrence: tk.recurrence || 'sekali',
      category: tk.category || 'Pribadi',
      project: tk.project || '',
      status: tk.status || 'belum_dimulai',
      estimatedMinutes: tk.estimatedMinutes || 0,
      subtasks: Array.isArray(tk.subtasks) ? tk.subtasks : [],
      ...(Array.isArray(tk.attachments) && tk.attachments.length > 0 ? { attachments: tk.attachments } : {}),
      ...(tk.reminder ? { reminder: tk.reminder } : {}),
      completedAt: tk.completedAt || null,
      createdAt: tk.createdAt || new Date().toISOString(),
      updatedAt: tk.updatedAt || new Date().toISOString(),
    };
  });

  const rawHabits = Array.isArray(obj.habits) ? obj.habits : [];
  const habits: Habit[] = rawHabits.map((h: unknown) => {
    const hb = h as Partial<Habit>;
    return {
      id: hb.id || generateId(),
      name: hb.name || '',
      description: hb.description || '',
      cue: hb.cue || '',
      category: hb.category || 'Produktivitas',
      frequency: hb.frequency === 'mingguan' ? 'mingguan' : 'harian',
      targetCount: typeof hb.targetCount === 'number' && hb.targetCount > 0 ? hb.targetCount : 1,
      activeDays: Array.isArray(hb.activeDays) ? hb.activeDays : [1, 2, 3, 4, 5, 6, 0],
      completedDates: Array.isArray(hb.completedDates) ? hb.completedDates : [],
      ...(Array.isArray(hb.attachments) && hb.attachments.length > 0 ? { attachments: hb.attachments } : {}),
      ...(hb.reminder ? { reminder: hb.reminder } : {}),
      createdAt: hb.createdAt || new Date().toISOString(),
      updatedAt: hb.updatedAt || new Date().toISOString(),
    };
  });

  const rawNotes = Array.isArray(obj.notes) ? obj.notes : [];
  const notes: NoteItem[] = rawNotes.map((n: unknown) => {
    const nt = n as Partial<NoteItem>;
    return {
      id: nt.id || generateId(),
      title: nt.title || '',
      content: nt.content || '',
      type: nt.type === 'jurnal' ? 'jurnal' : 'catatan',
      paraType: nt.paraType || 'resources',
      category: nt.category || 'Umum',
      tags: Array.isArray(nt.tags) ? nt.tags : [],
      favorite: Boolean(nt.favorite),
      date: nt.date || getTodayISO(),
      ...(Array.isArray(nt.attachments) && nt.attachments.length > 0 ? { attachments: nt.attachments } : {}),
      ...(nt.reminder ? { reminder: nt.reminder } : {}),
      createdAt: nt.createdAt || new Date().toISOString(),
      updatedAt: nt.updatedAt || new Date().toISOString(),
    };
  });

  const bookmarks = Array.isArray(obj.bookmarks)
    ? obj.bookmarks
    : Array.isArray(legacyDigital.bookmarks)
    ? legacyDigital.bookmarks
    : [];

  const taskIdSet = new Set(tasks.map((t) => t.id));
  const rawFocus = Array.isArray(obj.focusSessions) ? obj.focusSessions : [];
  const focusSessions = rawFocus.filter((f: unknown) => {
    const fs = f as { taskId?: string };
    return !fs.taskId || taskIdSet.has(fs.taskId);
  });
  const rawEvents = Array.isArray(obj.events) ? obj.events : [];
  const events = rawEvents.filter((e: unknown) => {
    const ev = e as { sourceTaskId?: string };
    return !ev.sourceTaskId || taskIdSet.has(ev.sourceTaskId);
  });

  const goals = Array.isArray(obj.goals) ? obj.goals : [];
  const wellness = Array.isArray(obj.wellness) ? obj.wellness : [];
  const wallets = Array.isArray(fin.wallets) ? fin.wallets : [];
  const transactions = Array.isArray(fin.transactions) ? fin.transactions : [];
  const savingsGoals = Array.isArray(fin.savingsGoals) ? fin.savingsGoals : [];
  const debts = Array.isArray(fin.debts) ? fin.debts : [];
  const subscriptions = Array.isArray(fin.subscriptions) ? fin.subscriptions : [];
  const waterLogs = Array.isArray(health.waterLogs) ? health.waterLogs : [];
  const sleepLogs = Array.isArray(health.sleepLogs) ? health.sleepLogs : [];
  const exerciseLogs = Array.isArray(health.exerciseLogs) ? health.exerciseLogs : [];
  const importantDates = Array.isArray(personal.importantDates) ? personal.importantDates : [];

  const refSets: Record<string, Set<string>> = {
    task: taskIdSet,
    focus: new Set(focusSessions.map((f: { id?: string }) => f.id || '').filter(Boolean)),
    event: new Set(events.map((e: { id?: string }) => e.id || '').filter(Boolean)),
    habit: new Set(habits.map((h) => h.id)),
    goal: new Set(goals.map((g: { id?: string }) => g.id || '').filter(Boolean)),
    note: new Set(notes.map((n) => n.id)),
    wellness: new Set(wellness.map((w: { id?: string }) => w.id || '').filter(Boolean)),
    bookmark: new Set(bookmarks.map((b: { id?: string }) => b.id || '').filter(Boolean)),
    wallet: new Set(wallets.map((w: { id?: string }) => w.id || '').filter(Boolean)),
    transaction: new Set(transactions.map((t: { id?: string }) => t.id || '').filter(Boolean)),
    saving: new Set(savingsGoals.map((s: { id?: string }) => s.id || '').filter(Boolean)),
    debt: new Set(debts.map((d: { id?: string }) => d.id || '').filter(Boolean)),
    subscription: new Set(subscriptions.map((s: { id?: string }) => s.id || '').filter(Boolean)),
    water: new Set(waterLogs.map((w: { id?: string }) => w.id || '').filter(Boolean)),
    sleep: new Set(sleepLogs.map((s: { id?: string }) => s.id || '').filter(Boolean)),
    exercise: new Set(exerciseLogs.map((x: { id?: string }) => x.id || '').filter(Boolean)),
    importantDate: new Set(importantDates.map((d: { id?: string }) => d.id || '').filter(Boolean)),
  };

  const rawActivities = Array.isArray(obj.activities) ? obj.activities : [];
  const activities = rawActivities
    .filter((a: unknown) => {
      const act = a as Partial<ActivityEntry>;
      if (typeof act.action === 'string' && act.action.startsWith('Menghapus ')) return false;
      if (act.refId && act.refType && refSets[act.refType]) {
        return refSets[act.refType].has(act.refId);
      }
      return true;
    })
    .slice(0, 80);

  return {
    version: 3,
    settings,
    tasks,
    focusSessions,
    events,
    habits,
    goals,
    notes,
    wellness,
    weeklyReviews: Array.isArray(obj.weeklyReviews) ? obj.weeklyReviews : [],
    finance: {
      wallets,
      transactions,
      budgets: Array.isArray(fin.budgets) ? fin.budgets : [],
      savingsGoals,
      debts,
      subscriptions,
    },
    health: {
      targets: {
        waterMl: typeof targets.waterMl === 'number' && targets.waterMl > 0 ? targets.waterMl : 2000,
        sleepHours: typeof targets.sleepHours === 'number' && targets.sleepHours > 0 ? targets.sleepHours : 8,
        exerciseMinutes: typeof targets.exerciseMinutes === 'number' && targets.exerciseMinutes > 0 ? targets.exerciseMinutes : 30,
      },
      waterLogs,
      sleepLogs,
      exerciseLogs,
    },
    personal: {
      shopping: Array.isArray(personal.shopping) ? personal.shopping : [],
      chores: Array.isArray(personal.chores) ? personal.chores : [],
      importantDates,
    },
    bookmarks,
    activities,
    suppressedActivities: Array.isArray(obj.suppressedActivities)
      ? Array.from(new Set(obj.suppressedActivities.filter((k): k is string => typeof k === 'string' && k.length > 0))).slice(0, 400)
      : [],
    notifications: Array.isArray(obj.notifications)
      ? (obj.notifications as Partial<NotificationHistoryItem>[])
          .filter((n) => n && typeof n === 'object' && typeof n.title === 'string')
          .map((n) => ({
            id: typeof n.id === 'string' && n.id ? n.id : generateId(),
            dedupeKey: typeof n.dedupeKey === 'string' ? n.dedupeKey : undefined,
            module: (n.module as ModuleId) || 'dashboard',
            category: n.category || 'system',
            title: String(n.title || ''),
            body: String(n.body || ''),
            createdAt: typeof n.createdAt === 'string' && n.createdAt ? n.createdAt : new Date().toISOString(),
            read: Boolean(n.read),
            sentToDevice: Boolean(n.sentToDevice),
          }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 60)
      : [],
    trash: Array.isArray(obj.trash) ? (obj.trash as TrashItem[]) : [],
  };
}

const DANGEROUS_IMPORT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripDangerousKeys<T>(val: T): T {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((item) => stripDangerousKeys(item)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(val as Record<string, unknown>)) {
    if (DANGEROUS_IMPORT_KEYS.has(key)) continue;
    out[key] = stripDangerousKeys((val as Record<string, unknown>)[key]);
  }
  return out as T;
}

export function validateImportPayload(
  jsonString: string,
  lang: 'id' | 'en' = getStoredUiLanguage()
): { valid: boolean; data?: LifeSyncData; error?: string } {
  const isEn = lang === 'en';
  try {
    if (jsonString.length > 5 * 1024 * 1024) {
      return {
        valid: false,
        error: isEn
          ? 'Backup file size is too large (maximum 5 MB).'
          : 'Ukuran file cadangan terlalu besar (maksimal 5 MB).',
      };
    }
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        valid: false,
        error: isEn
          ? 'Invalid JSON format. Must be a Dailyst backup object.'
          : 'Format file JSON tidak valid. Harus berupa objek cadangan Dailyst.',
      };
    }
    const cleanObj = stripDangerousKeys(parsed as Record<string, unknown>);
    const requiredKeys = ['tasks', 'events', 'habits', 'goals', 'notes', 'finance'];
    if (!requiredKeys.some((k) => k in cleanObj) || typeof cleanObj.version !== 'number') {
      return {
        valid: false,
        error: isEn
          ? 'JSON file is not a recognized Dailyst backup.'
          : 'File JSON bukan cadangan Dailyst yang dikenali.',
      };
    }
    return { valid: true, data: mergeWithDefaults(cleanObj) };
  } catch {
    return {
      valid: false,
      error: isEn
        ? 'Failed to read JSON. Make sure the file is not corrupted.'
        : 'Gagal membaca JSON. Pastikan file tidak rusak.',
    };
  }
}

const MONTH_NAMES_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_NAMES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES_FULL_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MONTH_NAMES_FULL_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatDate(
  dateISO: string,
  format: UserSettings['dateFormat'] = 'D MMM YYYY',
  lang: 'id' | 'en' = 'id'
): string {
  if (!dateISO) return '—';
  const parts = dateISO.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateISO;
  const [y, m, d] = parts;
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const months = lang === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_ID;
  switch (format) {
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${y}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${y}`;
    case 'YYYY-MM-DD':
      return `${y}-${mm}-${dd}`;
    case 'D MMM YYYY':
    default:
      return `${d} ${months[m - 1] ?? mm} ${y}`;
  }
}

export function formatFullToday(lang: 'id' | 'en' = 'id'): string {
  const now = new Date();
  if (lang === 'en') {
    return `${DAY_NAMES_EN[now.getDay()]}, ${MONTH_NAMES_FULL_EN[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
  }
  return `${DAY_NAMES_ID[now.getDay()]}, ${now.getDate()} ${MONTH_NAMES_FULL_ID[now.getMonth()]} ${now.getFullYear()}`;
}

export function formatFullTodayID(): string {
  return formatFullToday('id');
}

export function getGreeting(lang: 'id' | 'en' = 'id'): string {
  const h = new Date().getHours();
  if (lang === 'en') {
    if (h >= 4 && h < 12) return 'Good Morning';
    if (h >= 12 && h < 17) return 'Good Afternoon';
    if (h >= 17 && h < 21) return 'Good Evening';
    return 'Good Night';
  }
  if (h >= 4 && h < 11) return 'Selamat Pagi';
  if (h >= 11 && h < 15) return 'Selamat Siang';
  if (h >= 15 && h < 19) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function getGreetingID(): string {
  return getGreeting('id');
}

export function formatCurrency(amount: number): string {
  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(amount || 0);
  } catch {
    return `Rp ${(amount || 0).toLocaleString('id-ID')}`;
  }
}

export interface BirthdayOccurrenceInfo {
  isToday: boolean;
  daysUntil: number;
  nextDateISO: string;
  turningAge: number | null;
}

export function getBirthdayOccurrenceInfo(
  birthdayISO?: string,
  todayISO = getTodayISO()
): BirthdayOccurrenceInfo | null {
  if (!birthdayISO || !/^\d{4}-\d{2}-\d{2}$/.test(birthdayISO)) return null;
  const [birthY, birthM, birthD] = birthdayISO.split('-').map(Number);
  const [todayY, todayM, todayD] = todayISO.split('-').map(Number);
  if (!birthM || !birthD || !todayY || !todayM || !todayD) return null;

  const isSameDayThisYear = birthM === todayM && birthD === todayD;
  const resolveYearDate = (yr: number) => {
    const maxDay = new Date(yr, birthM, 0).getDate();
    const safeDay = Math.min(birthD, maxDay);
    return `${yr}-${String(birthM).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
  };

  let nextDateISO = resolveYearDate(todayY);
  let targetYear = todayY;
  if (nextDateISO < todayISO) {
    targetYear = todayY + 1;
    nextDateISO = resolveYearDate(targetYear);
  }

  const [ny, nm, nd] = nextDateISO.split('-').map(Number);
  const todayUtc = Date.UTC(todayY, todayM - 1, todayD);
  const nextUtc = Date.UTC(ny, nm - 1, nd);
  const daysUntil = Math.max(0, Math.round((nextUtc - todayUtc) / 86400000));
  const turningAge = birthY > 1900 && birthY <= targetYear ? targetYear - birthY : null;

  return {
    isToday: isSameDayThisYear || daysUntil === 0,
    daysUntil,
    nextDateISO,
    turningAge,
  };
}

export function formatThousandDots(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === '') return '';
  const digits = String(val).replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseFormattedNumber(val: string | number | null | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const digits = String(val).replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export function isTaskOverdue(task: Task, todayISO = getTodayISO()): boolean {
  if (task.status === 'selesai' || !task.deadlineDate) return false;
  if (task.deadlineDate < todayISO) return true;
  if (task.deadlineDate === todayISO && task.deadlineTime) {
    const now = new Date();
    const curTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return task.deadlineTime < curTime;
  }
  return false;
}

export function calculateHabitStreak(habit: Habit): number {
  if (!habit.completedDates || habit.completedDates.length === 0) return 0;
  const set = new Set(habit.completedDates);
  const today = getTodayISO();

  if (habit.frequency === 'harian') {
    const active = habit.activeDays && habit.activeDays.length > 0 ? new Set(habit.activeDays) : new Set([0, 1, 2, 3, 4, 5, 6]);
    let streak = 0;
    let cursor = today;
    if (!set.has(cursor)) cursor = addDaysISO(cursor, -1);
    for (let i = 0; i < 365; i++) {
      const [y, m, d] = cursor.split('-').map(Number);
      const dayOfWeek = new Date(y, m - 1, d).getDay();
      if (active.has(dayOfWeek)) {
        if (set.has(cursor)) streak++;
        else break;
      }
      cursor = addDaysISO(cursor, -1);
    }
    return streak;
  } else {
    let streak = 0;
    const now = new Date();
    const getWeekKey = (dateStr: string) => {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const day = (dt.getDay() + 6) % 7;
      dt.setDate(dt.getDate() - day);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    };
    const countsByWeek: Record<string, number> = {};
    for (const d of habit.completedDates) {
      const wk = getWeekKey(d);
      countsByWeek[wk] = (countsByWeek[wk] || 0) + 1;
    }
    let weekCursor = getWeekKey(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
    if ((countsByWeek[weekCursor] || 0) < (habit.targetCount || 1)) {
      weekCursor = addDaysISO(weekCursor, -7);
    }
    for (let i = 0; i < 52; i++) {
      if ((countsByWeek[weekCursor] || 0) >= (habit.targetCount || 1)) {
        streak++;
        weekCursor = addDaysISO(weekCursor, -7);
      } else {
        break;
      }
    }
    return streak;
  }
}

export function calculateHabitCompletionRate(habit: Habit, daysWindow = 30): number {
  const today = getTodayISO();
  const created = habit.createdAt ? habit.createdAt.slice(0, 10) : today;
  const set = new Set(habit.completedDates);
  const active = habit.activeDays && habit.activeDays.length > 0 ? new Set(habit.activeDays) : new Set([0, 1, 2, 3, 4, 5, 6]);

  let expected = 0;
  let completed = 0;
  for (let i = 0; i < daysWindow; i++) {
    const dStr = addDaysISO(today, -i);
    if (dStr < created) break;
    const [y, m, d] = dStr.split('-').map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    if (habit.frequency === 'harian') {
      if (active.has(dow)) {
        expected++;
        if (set.has(dStr)) completed++;
      }
    } else if (set.has(dStr)) {
      completed++;
    }
  }
  if (habit.frequency === 'mingguan') {
    const weeks = Math.max(1, Math.ceil(daysWindow / 7));
    expected = weeks * (habit.targetCount || 1);
  }
  if (expected === 0) return set.has(today) ? 100 : 0;
  return Math.min(100, Math.round((completed / expected) * 100));
}

export function isHabitDueOnDate(habit: Habit, dateISO: string): boolean {
  if (habit.frequency === 'mingguan') return true;
  if (!habit.activeDays || habit.activeDays.length === 0) return true;
  const [y, m, d] = dateISO.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return habit.activeDays.includes(dow);
}

export function isValidSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatRelativeTimeID(isoTimestamp: string, lang: 'id' | 'en' = 'id'): string {
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  const mins = Math.floor(diffMs / 60000);
  const isEn = lang === 'en';
  if (mins < 1) return isEn ? 'Just now' : 'Baru saja';
  if (mins < 60) return isEn ? `${mins}m ago` : `${mins} mnt lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isEn ? `${hrs}h ago` : `${hrs} jam lalu`;
  const days = Math.floor(hrs / 24);
  return isEn ? `${days}d ago` : `${days} hari lalu`;
}

export const formatRelativeTime = formatRelativeTimeID;

export interface ParsedSmartTask {
  title: string;
  deadlineDate: string;
  priority: TaskPriority;
  eisenhower: EisenhowerQuadrant;
  project: string;
  recurrence: TaskRecurrence;
}

export function parseSmartQuickInput(raw: string, todayISO = getTodayISO(), defaultDate = todayISO): ParsedSmartTask {
  let working = raw.trim();
  let priority: TaskPriority = 'sedang';
  let deadlineDate = defaultDate;
  let project = '';
  let recurrence: TaskRecurrence = 'sekali';

  if (/\!tinggi\b/i.test(working)) {
    priority = 'tinggi';
    working = working.replace(/\!tinggi\b/gi, '');
  } else if (/\!rendah\b/i.test(working)) {
    priority = 'rendah';
    working = working.replace(/\!rendah\b/gi, '');
  } else if (/\!sedang\b/i.test(working)) {
    priority = 'sedang';
    working = working.replace(/\!sedang\b/gi, '');
  }

  const tagMatch = working.match(/#([a-zA-Z0-9_-]+)/);
  if (tagMatch) {
    project = tagMatch[1];
    working = working.replace(tagMatch[0], '');
  }

  if (/\bbesok\b/i.test(working)) {
    deadlineDate = addDaysISO(todayISO, 1);
    working = working.replace(/\bbesok\b/gi, '');
  } else if (/\blusa\b/i.test(working)) {
    deadlineDate = addDaysISO(todayISO, 2);
    working = working.replace(/\blusa\b/gi, '');
  } else if (/\bminggu depan\b/i.test(working)) {
    deadlineDate = addDaysISO(todayISO, 7);
    working = working.replace(/\bminggu depan\b/gi, '');
  } else if (/\bhari ini\b/i.test(working)) {
    deadlineDate = todayISO;
    working = working.replace(/\bhari ini\b/gi, '');
  }

  if (/\bharian\b/i.test(working)) {
    recurrence = 'harian';
    working = working.replace(/\bharian\b/gi, '');
  } else if (/\bmingguan\b/i.test(working)) {
    recurrence = 'mingguan';
    working = working.replace(/\bmingguan\b/gi, '');
  } else if (/\bbulanan\b/i.test(working)) {
    recurrence = 'bulanan';
    working = working.replace(/\bbulanan\b/gi, '');
  }

  const title = working.replace(/\s+/g, ' ').trim();
  const eisenhower: EisenhowerQuadrant =
    priority === 'tinggi' ? 'q1' : priority === 'sedang' ? 'q2' : 'q3';

  return { title, deadlineDate, priority, eisenhower, project, recurrence };
}

export function nextRecurringDateISO(currentISO: string, recurrence: TaskRecurrence): string {
  const base = currentISO || getTodayISO();
  if (recurrence === 'harian') return addDaysISO(base, 1);
  if (recurrence === 'mingguan') return addDaysISO(base, 7);
  if (recurrence === 'bulanan') {
    const [y, m, d] = base.split('-').map(Number);
    const dt = new Date(y, m, d);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  return base;
}

export function autoCategorizeExpense(note: string): string {
  const q = note.toLowerCase();
  if (!q) return 'Lainnya';
  if (/kopi|coffee|makan|food|lunch|dinner|breakfast|sarapan|siang|malam|nasi|mie|bakso|ayam|minum|cafe|resto|gofood|grabfood|snack|teh|roti/.test(q)) {
    return 'Makanan & Minuman';
  }
  if (/gojek|grab|ojol|uber|bensin|fuel|gas|pertamax|pertalite|tol|toll|parkir|parking|kereta|train|krl|mrt|bus|transjakarta|taksi|taxi|travel|tiket|flight/.test(q)) {
    return 'Transportasi';
  }
  if (/listrik|electric|pln|air|water|pdam|internet|wifi|pulsa|paket data|sewa|rent|kos|kontrakan|cicilan|bpjs|pajak|tax|tagihan|bill|utility/.test(q)) {
    return 'Tagihan & Utilitas';
  }
  if (/belanja|shopping|tokopedia|shopee|lazada|amazon|baju|clothes|sepatu|shoes|sabun|supermarket|indomaret|alfamart|groceries/.test(q)) {
    return 'Belanja';
  }
  if (/obat|medicine|dokter|doctor|klinik|clinic|apotek|pharmacy|vitamin|rumah sakit|hospital|gym|fitness|olahraga|health/.test(q)) {
    return 'Kesehatan';
  }
  if (/netflix|spotify|bioskop|cinema|nonton|movie|film|game|liburan|vacation|wisata|konser|concert|hobi|hobby/.test(q)) {
    return 'Hiburan';
  }
  if (/buku|book|kursus|course|les|kuliah|tuition|seminar|udemy|ebook|sekolah|school|pelatihan|training/.test(q)) {
    return 'Pendidikan';
  }
  return 'Lainnya';
}

export function mapCategoryTo503020(category: string): 'needs' | 'wants' {
  if (
    category === 'Makanan & Minuman' ||
    category === 'Food & Drink' ||
    category === 'Transportasi' ||
    category === 'Transportation' ||
    category === 'Tagihan & Utilitas' ||
    category === 'Bills & Utilities' ||
    category === 'Kesehatan' ||
    category === 'Health' ||
    category === 'Pendidikan' ||
    category === 'Education'
  ) {
    return 'needs';
  }
  return 'wants';
}

export function getCurrentWeekStartISO(dateISO = getTodayISO()): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const offset = dt.getDay();
  return addDaysISO(dateISO, -offset);
}

export function partitionActivities(
  activities: ActivityEntry[],
  opts: { refIds?: string[]; module?: ModuleId; title?: string; actionPrefixes?: string[] }
): { kept: ActivityEntry[]; removed: ActivityEntry[] } {
  const refSet = new Set((opts.refIds || []).filter(Boolean));
  const kept: ActivityEntry[] = [];
  const removed: ActivityEntry[] = [];
  for (const a of activities || []) {
    let matches = false;
    if (a.refId && refSet.has(a.refId)) {
      matches = true;
    } else if (!a.refId && opts.module && a.module === opts.module) {
      const titleMatch = opts.title !== undefined ? a.title === opts.title : true;
      const actionMatch = opts.actionPrefixes
        ? opts.actionPrefixes.some((prefix) => a.action.startsWith(prefix))
        : true;
      if (titleMatch && actionMatch) matches = true;
    }
    if (matches) removed.push(a);
    else kept.push(a);
  }
  return { kept, removed };
}

export function pruneActivities(
  activities: ActivityEntry[],
  opts: { refIds?: string[]; module?: ModuleId; title?: string; actionPrefixes?: string[] }
): ActivityEntry[] {
  return partitionActivities(activities, opts).kept;
}

export function syncActivityTitles(
  activities: ActivityEntry[],
  refId: string,
  nextTitle: string,
  oldTitle?: string,
  module?: ModuleId
): ActivityEntry[] {
  return (activities || []).map((a) => {
    if (a.refId === refId) return { ...a, title: nextTitle };
    if (!a.refId && module && oldTitle && a.module === module && a.title === oldTitle) {
      return { ...a, refId, title: nextTitle };
    }
    return a;
  });
}

export function getActivitySuppressionKeys(act: Partial<ActivityEntry> | null | undefined): string[] {
  if (!act || typeof act !== 'object') return [];
  const keys: string[] = [];
  if (act.id) keys.push(`act:${act.id}`);
  const dateISO = typeof act.timestamp === 'string' ? act.timestamp.slice(0, 10) : '';
  if (act.refId && dateISO) {
    const action = (act.action || '').toLowerCase();
    if (act.refType === 'task') {
      if (action.includes('menyelesaikan') || action.includes('selesai')) {
        keys.push(`task-done:${act.refId}|${dateISO}`);
      } else if (action.includes('menambah') || action.includes('membuat')) {
        keys.push(`task-create:${act.refId}|${dateISO}`);
      } else {
        keys.push(`task:${act.refId}|${dateISO}`);
      }
    } else if (act.refType === 'habit') {
      keys.push(`habit:${act.refId}|${dateISO}`);
    } else if (act.refType === 'focus') {
      keys.push(`focus:${act.refId}|${dateISO}`);
    } else if (act.refType) {
      keys.push(`${act.refType}:${act.refId}|${dateISO}`);
    } else {
      keys.push(`ref:${act.refId}|${dateISO}`);
    }
  }
  return keys;
}

export function addSuppressionKeys(existing: string[] | undefined, newKeys: string[]): string[] {
  const set = new Set(existing || []);
  for (const k of newKeys) {
    if (k) set.add(k);
  }
  return Array.from(set).slice(-400);
}

export function removeSuppressionKeys(existing: string[] | undefined, keysToRemove: string[]): string[] {
  if (!existing?.length || keysToRemove.length === 0) return existing || [];
  const removeSet = new Set(keysToRemove);
  return existing.filter((k) => !removeSet.has(k));
}

export function pruneSuppressionKeysForRefDate(
  existing: string[] | undefined,
  refId: string,
  dateISO: string
): string[] {
  if (!existing?.length || !refId || !dateISO) return existing || [];
  const suffix = `:${refId}|${dateISO}`;
  return existing.filter((k) => !k.endsWith(suffix));
}

export function createTrashItem(opts: {
  type: TrashEntityType;
  module: ModuleId;
  title: string;
  subtitle?: string;
  payload: unknown;
  related?: TrashItem['related'];
}): TrashItem {
  const fallbackTitle = getStoredUiLanguage() === 'en' ? 'Untitled' : 'Tanpa Judul';
  return {
    id: generateId(),
    type: opts.type,
    module: opts.module,
    title: opts.title || fallbackTitle,
    subtitle: opts.subtitle,
    deletedAt: new Date().toISOString(),
    payload: opts.payload,
    related: opts.related,
  };
}

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx >= 0) {
    const next = [...list];
    next[idx] = item;
    return next;
  }
  return [item, ...list];
}

function mergeUniqueById<T extends { id: string }>(list: T[], additions: T[]): T[] {
  let next = [...list];
  for (const item of additions) {
    next = upsertById(next, item);
  }
  return next;
}

export function updateTrashItemTitle(item: TrashItem, nextTitle: string): TrashItem {
  const trimmed = nextTitle.trim();
  if (!trimmed) return item;
  const p = item.payload && typeof item.payload === 'object' ? { ...(item.payload as Record<string, unknown>) } : item.payload;
  if (p && typeof p === 'object') {
    const rec = p as Record<string, unknown>;
    if ('title' in rec) rec.title = trimmed;
    else if ('name' in rec) rec.name = trimmed;
    else if ('activity' in rec) rec.activity = trimmed;
    else if ('person' in rec) rec.person = trimmed;
    else if ('label' in rec) rec.label = trimmed;
    else if ('note' in rec) rec.note = trimmed;
    else if ('category' in rec) rec.category = trimmed;
  }
  const nextActivities = item.related?.activities?.map((a) => ({ ...a, title: trimmed }));
  return {
    ...item,
    title: trimmed,
    payload: p,
    related: item.related ? { ...item.related, activities: nextActivities } : undefined,
  };
}

export function restoreTrashItemIntoData(data: LifeSyncData, item: TrashItem): LifeSyncData {
  let next: LifeSyncData = {
    ...data,
    trash: (data.trash || []).filter((x) => x.id !== item.id),
  };

  const payload = item.payload as Record<string, unknown>;
  switch (item.type) {
    case 'task':
      next = {
        ...next,
        tasks: upsertById(next.tasks, payload as unknown as Task),
        focusSessions: item.related?.focusSessions
          ? mergeUniqueById(next.focusSessions, item.related.focusSessions)
          : next.focusSessions,
        events: item.related?.events
          ? mergeUniqueById(next.events, item.related.events)
          : next.events,
      };
      break;
    case 'focus':
      next = {
        ...next,
        focusSessions: upsertById(next.focusSessions, payload as unknown as FocusSession),
      };
      break;
    case 'event':
      next = {
        ...next,
        events: upsertById(next.events, payload as unknown as CalendarEvent),
      };
      break;
    case 'importantDate':
      next = {
        ...next,
        personal: {
          ...next.personal,
          importantDates: upsertById(next.personal.importantDates, payload as never),
        },
      };
      break;
    case 'habit':
      next = {
        ...next,
        habits: upsertById(next.habits, payload as unknown as Habit),
      };
      break;
    case 'water':
      next = {
        ...next,
        health: {
          ...next.health,
          waterLogs: upsertById(next.health.waterLogs, payload as never),
        },
      };
      break;
    case 'sleep':
      next = {
        ...next,
        health: {
          ...next.health,
          sleepLogs: upsertById(next.health.sleepLogs, payload as never),
        },
      };
      break;
    case 'exercise':
      next = {
        ...next,
        health: {
          ...next.health,
          exerciseLogs: upsertById(next.health.exerciseLogs, payload as never),
        },
      };
      break;
    case 'goal':
      next = {
        ...next,
        goals: upsertById(next.goals, payload as never),
      };
      break;
    case 'note':
      next = {
        ...next,
        notes: upsertById(next.notes, payload as unknown as NoteItem),
      };
      break;
    case 'wellness':
      next = {
        ...next,
        wellness: upsertById(next.wellness, payload as never),
      };
      break;
    case 'bookmark':
      next = {
        ...next,
        bookmarks: upsertById(next.bookmarks, payload as never),
      };
      break;
    case 'transaction':
      next = {
        ...next,
        finance: {
          ...next.finance,
          transactions: upsertById(next.finance.transactions, payload as never),
        },
      };
      break;
    case 'wallet':
      next = {
        ...next,
        finance: {
          ...next.finance,
          wallets: upsertById(next.finance.wallets, payload as never),
        },
      };
      break;
    case 'budget':
      next = {
        ...next,
        finance: {
          ...next.finance,
          budgets: upsertById(next.finance.budgets, payload as never),
        },
      };
      break;
    case 'saving':
      next = {
        ...next,
        finance: {
          ...next.finance,
          savingsGoals: upsertById(next.finance.savingsGoals, payload as never),
        },
      };
      break;
    case 'debt':
      next = {
        ...next,
        finance: {
          ...next.finance,
          debts: upsertById(next.finance.debts, payload as never),
        },
      };
      break;
    case 'subscription':
      next = {
        ...next,
        finance: {
          ...next.finance,
          subscriptions: upsertById(next.finance.subscriptions, payload as never),
        },
      };
      break;
    case 'shopping':
      next = {
        ...next,
        personal: {
          ...next.personal,
          shopping: upsertById(next.personal.shopping, payload as never),
        },
      };
      break;
    case 'chore':
      next = {
        ...next,
        personal: {
          ...next.personal,
          chores: upsertById(next.personal.chores, payload as never),
        },
      };
      break;
    case 'activity': {
      const restoredAct = payload as unknown as ActivityEntry;
      const keysToClear = getActivitySuppressionKeys(restoredAct);
      next = {
        ...next,
        activities: upsertById(next.activities, restoredAct),
        suppressedActivities: removeSuppressionKeys(next.suppressedActivities, keysToClear),
      };
      break;
    }
  }

  if (item.related?.activities?.length) {
    const merged = mergeUniqueById(next.activities, item.related.activities).sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
    next = { ...next, activities: merged.slice(0, 80) };
  }
  return next;
}

