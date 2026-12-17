import { ReminderConfig, ReminderLeadTime, ReminderRepeat } from '../types/lifesync';
import { AppLanguage } from './i18n';

export const REMINDER_LEAD_MINUTES: Record<Exclude<ReminderLeadTime, 'custom'>, number> = {
  at_time: 0,
  '15m': 15,
  '30m': 30,
  '1h': 60,
  '2h': 120,
  '1d': 24 * 60,
  '2d': 48 * 60,
  '1w': 7 * 24 * 60,
};

export function createDefaultReminder(
  date = '',
  time = '09:00',
  repeat: ReminderRepeat = 'once',
  enabled = false,
  daysOfWeek?: number[],
  leadTime: ReminderLeadTime = 'at_time'
): ReminderConfig {
  return {
    enabled,
    date,
    time: /^\d{2}:\d{2}$/.test(time) ? time : '09:00',
    repeat,
    leadTime,
    daysOfWeek: daysOfWeek && daysOfWeek.length > 0 ? [...daysOfWeek] : undefined,
  };
}

export function normalizeReminderForSave(
  rem: ReminderConfig | undefined,
  fallbackDate = '',
  fallbackTime = '09:00'
): ReminderConfig | undefined {
  if (!rem || !rem.enabled) return undefined;
  const leadTime: ReminderLeadTime = rem.leadTime || 'at_time';
  const rawTime = leadTime === 'custom' ? rem.time : fallbackTime || rem.time;
  const cleanTime = /^\d{2}:\d{2}$/.test(rawTime)
    ? rawTime
    : /^\d{2}:\d{2}$/.test(fallbackTime)
    ? fallbackTime
    : '09:00';
  const cleanDate =
    leadTime === 'custom'
      ? rem.date || fallbackDate || ''
      : fallbackDate || rem.date || '';
  const repeat: ReminderRepeat = rem.repeat || 'once';
  const days =
    repeat === 'weekly'
      ? Array.isArray(rem.daysOfWeek) && rem.daysOfWeek.length > 0
        ? Array.from(new Set(rem.daysOfWeek)).sort((a, b) => a - b)
        : [
            cleanDate
              ? new Date(`${cleanDate}T00:00:00`).getDay()
              : new Date().getDay(),
          ]
      : undefined;

  return {
    enabled: true,
    date: cleanDate,
    time: cleanTime,
    repeat,
    leadTime,
    ...(days ? { daysOfWeek: days } : {}),
  };
}

function addDaysToISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function formatLocalISOAndTime(dt: Date): { dateISO: string; timeHHMM: string } {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return {
    dateISO: `${y}-${m}-${d}`,
    timeHHMM: `${hh}:${mm}`,
  };
}

export function computeEffectiveReminderTrigger(
  rem: ReminderConfig | undefined,
  occurrenceDateISO: string,
  occurrenceTimeHHMM = '09:00'
): { dateISO: string; timeHHMM: string } | null {
  if (!rem?.enabled) return null;
  const lead = rem.leadTime || 'at_time';
  if (lead === 'custom') {
    const d = rem.date || occurrenceDateISO;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    const t = /^\d{2}:\d{2}$/.test(rem.time) ? rem.time : occurrenceTimeHHMM || '09:00';
    return { dateISO: d, timeHHMM: t };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurrenceDateISO)) return null;
  const cleanOccTime = /^\d{2}:\d{2}$/.test(occurrenceTimeHHMM)
    ? occurrenceTimeHHMM
    : /^\d{2}:\d{2}$/.test(rem.time)
    ? rem.time
    : '09:00';
  const [y, m, d] = occurrenceDateISO.split('-').map(Number);
  const [hh, mm] = cleanOccTime.split(':').map(Number);
  const occDt = new Date(y, m - 1, d, hh, mm, 0, 0);
  const offsetMins = REMINDER_LEAD_MINUTES[lead] ?? 0;
  const triggerDt = new Date(occDt.getTime() - offsetMins * 60 * 1000);
  return formatLocalISOAndTime(triggerDt);
}

export function doesReminderOccurOnDate(
  rem: ReminderConfig | undefined,
  targetDateISO: string,
  fallbackDateISO?: string
): boolean {
  if (!rem?.enabled) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDateISO)) return false;

  const anchor = rem.leadTime === 'custom' ? rem.date || fallbackDateISO || '' : fallbackDateISO || rem.date || '';
  if (anchor && /^\d{4}-\d{2}-\d{2}$/.test(anchor) && targetDateISO < anchor) {
    return false;
  }

  switch (rem.repeat) {
    case 'once':
      return Boolean(anchor) && anchor === targetDateISO;
    case 'daily':
      return true;
    case 'weekly': {
      const targetDay = new Date(`${targetDateISO}T00:00:00`).getDay();
      if (Array.isArray(rem.daysOfWeek) && rem.daysOfWeek.length > 0) {
        return rem.daysOfWeek.includes(targetDay);
      }
      if (anchor && /^\d{4}-\d{2}-\d{2}$/.test(anchor)) {
        return new Date(`${anchor}T00:00:00`).getDay() === targetDay;
      }
      return true;
    }
    case 'monthly': {
      if (!anchor || !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return false;
      const anchorDay = Number(anchor.slice(8, 10));
      const targetYear = Number(targetDateISO.slice(0, 4));
      const targetMonth = Number(targetDateISO.slice(5, 7));
      const targetDay = Number(targetDateISO.slice(8, 10));
      const maxDayInMonth = new Date(targetYear, targetMonth, 0).getDate();
      return targetDay === Math.min(anchorDay, maxDayInMonth);
    }
    case 'yearly': {
      if (!anchor || !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return false;
      return anchor.slice(5) === targetDateISO.slice(5);
    }
    default:
      return false;
  }
}

export function isReminderTimeDue(
  timeHHMM: string | undefined,
  nowMins: number,
  catchupWindowMins = 180
): boolean {
  const clean = timeHHMM && /^\d{2}:\d{2}$/.test(timeHHMM) ? timeHHMM : '09:00';
  const [h, m] = clean.split(':').map(Number);
  const targetMins = h * 60 + m;
  return nowMins >= targetMins && nowMins <= targetMins + catchupWindowMins;
}

export function evaluateScheduledReminderDue(params: {
  rem: ReminderConfig | undefined;
  itemDateISO: string;
  itemTimeHHMM: string;
  todayISO: string;
  nowMins: number;
  catchupWindowMins?: number;
}): {
  due: boolean;
  occurrenceDateISO: string;
  triggerDateISO: string;
  triggerTimeHHMM: string;
} {
  const { rem, itemDateISO, itemTimeHHMM, todayISO, nowMins, catchupWindowMins = 180 } = params;
  const empty = { due: false, occurrenceDateISO: '', triggerDateISO: '', triggerTimeHHMM: '' };
  if (!rem?.enabled) return empty;

  const lead = rem.leadTime || 'at_time';
  if (lead === 'custom') {
    const customTime = rem.time || itemTimeHHMM || '09:00';
    if (
      doesReminderOccurOnDate(rem, todayISO, itemDateISO || todayISO) &&
      isReminderTimeDue(customTime, nowMins, catchupWindowMins)
    ) {
      return {
        due: true,
        occurrenceDateISO: todayISO,
        triggerDateISO: todayISO,
        triggerTimeHHMM: customTime,
      };
    }
    return empty;
  }

  const baseDate = itemDateISO || rem.date || todayISO;
  const baseTime = itemTimeHHMM || rem.time || '09:00';

  // Check occurrences across [today, today + 8 days] so 15m/1h/1d/2d/1w offsets fire accurately
  for (let offsetDays = 0; offsetDays <= 8; offsetDays++) {
    const occISO = offsetDays === 0 ? todayISO : addDaysToISO(todayISO, offsetDays);
    if (!doesReminderOccurOnDate(rem, occISO, baseDate)) continue;
    const trigger = computeEffectiveReminderTrigger(rem, occISO, baseTime);
    if (!trigger) continue;
    if (
      trigger.dateISO === todayISO &&
      isReminderTimeDue(trigger.timeHHMM, nowMins, catchupWindowMins)
    ) {
      return {
        due: true,
        occurrenceDateISO: occISO,
        triggerDateISO: trigger.dateISO,
        triggerTimeHHMM: trigger.timeHHMM,
      };
    }
  }

  return empty;
}

export function getLeadTimeLabel(leadTime: ReminderLeadTime | undefined, lang: AppLanguage): string {
  const isEn = lang === 'en';
  switch (leadTime) {
    case '15m':
      return isEn ? '15 min before' : '15 menit sebelum';
    case '30m':
      return isEn ? '30 min before' : '30 menit sebelum';
    case '1h':
      return isEn ? '1 hr before' : '1 jam sebelum';
    case '2h':
      return isEn ? '2 hrs before' : '2 jam sebelum';
    case '1d':
      return isEn ? '1 day before' : '1 hari sebelum';
    case '2d':
      return isEn ? '2 days before' : '2 hari sebelum';
    case '1w':
      return isEn ? '1 week before' : '1 minggu sebelum';
    case 'custom':
      return isEn ? 'Custom time' : 'Waktu khusus';
    case 'at_time':
    default:
      return isEn ? 'At event time' : 'Saat acara';
  }
}

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const SHORT_DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatReminderSummary(
  rem: ReminderConfig | undefined,
  lang: AppLanguage
): string {
  if (!rem?.enabled) return '';
  const isEn = lang === 'en';
  const time = rem.time || '09:00';
  const lead = rem.leadTime || 'at_time';
  const repeatLabel =
    rem.repeat === 'daily'
      ? isEn
        ? 'Daily'
        : 'Harian'
      : rem.repeat === 'weekly'
      ? (() => {
          const labels = isEn ? SHORT_DAYS_EN : SHORT_DAYS_ID;
          const days =
            rem.daysOfWeek && rem.daysOfWeek.length > 0
              ? rem.daysOfWeek.map((d) => labels[d]).join(', ')
              : isEn
              ? 'Weekly'
              : 'Mingguan';
          return isEn ? `Weekly (${days})` : `Mingguan (${days})`;
        })()
      : rem.repeat === 'monthly'
      ? isEn
        ? 'Monthly'
        : 'Bulanan'
      : rem.repeat === 'yearly'
      ? isEn
        ? 'Yearly'
        : 'Tahunan'
      : isEn
      ? 'Once'
      : 'Sekali';

  if (lead !== 'at_time' && lead !== 'custom') {
    return `${getLeadTimeLabel(lead, lang)} · ${repeatLabel}`;
  }

  return `${time} · ${repeatLabel}`;
}
