import { AppLanguage } from './i18n';

const TIMER_NOTIF_TAG = 'lifesync-focus-timer';
const COMPLETE_NOTIF_TAG = 'lifesync-focus-complete';

let swRegisterPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let sharedAudioCtx: AudioContext | null = null;
let fallbackLiveNotif: Notification | null = null;

export function isDeviceNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getDeviceNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

function resolveAppUrl(relativePath: string): string {
  if (typeof window === 'undefined') return relativePath;
  try {
    return new URL(relativePath, document.baseURI).href;
  } catch {
    return relativePath;
  }
}

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegisterPromise) {
    swRegisterPromise = navigator.serviceWorker
      .register(resolveAppUrl('sw.js'))
      .then(async () => {
        try {
          return await navigator.serviceWorker.ready;
        } catch {
          return null;
        }
      })
      .catch(() => null);
  }
  return swRegisterPromise;
}

export async function requestDeviceNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  try {
    await registerNotificationServiceWorker();
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return Notification.permission;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function unlockAlarmAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.02);
  } catch {
    // ignore audio unlock errors
  }
}

export function playTimerAlarmChime(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([220, 120, 220, 120, 360]);
    } catch {
      // ignore vibration errors
    }
  }
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime + 0.03;
    // Clear, harmonious 3-pulse bell chime (C5 -> E5 -> G5 -> C6)
    const pulses = [
      { offset: 0, freqs: [523.25, 659.25], duration: 0.45 },
      { offset: 0.36, freqs: [659.25, 783.99], duration: 0.45 },
      { offset: 0.72, freqs: [783.99, 1046.5], duration: 0.75 },
    ];
    for (const p of pulses) {
      for (const freq of p.freqs) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + p.offset);

        gain.gain.setValueAtTime(0.0001, now + p.offset);
        gain.gain.exponentialRampToValueAtTime(0.2, now + p.offset + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + p.offset + p.duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + p.offset);
        osc.stop(now + p.offset + p.duration + 0.02);
      }
    }
  } catch {
    // ignore Web Audio playback errors
  }
}

async function dispatchDeviceNotification(
  title: string,
  options: NotificationOptions,
  isLiveTimer = false
): Promise<boolean> {
  if (!isDeviceNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  const iconUrl = resolveAppUrl('favicon.svg');
  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, {
        icon: iconUrl,
        badge: iconUrl,
        ...options,
      });
      return true;
    }
  } catch {
    // fallback to window Notification API below
  }

  try {
    const n = new Notification(title, {
      icon: iconUrl,
      ...options,
    });
    if (isLiveTimer) {
      fallbackLiveNotif = n;
    }
    n.onclick = () => {
      try {
        window.focus();
        n.close();
      } catch {
        // ignore focus error
      }
    };
    return true;
  } catch {
    return false;
  }
}

function fmtClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export async function updateLiveTimerDeviceNotification(params: {
  secondsLeft: number;
  totalSeconds: number;
  label: string;
  mode: string;
  lang: AppLanguage;
}): Promise<void> {
  if (!isDeviceNotificationSupported() || Notification.permission !== 'granted') return;
  const isEn = params.lang === 'en';
  const isBreak = params.mode === 'break';
  const clock = fmtClock(params.secondsLeft);
  const total = Math.max(1, params.totalSeconds);
  const pct = Math.min(100, Math.max(0, Math.round(((total - params.secondsLeft) / total) * 100)));
  const cleanLabel = params.label || (isBreak ? (isEn ? 'Short Break' : 'Istirahat Singkat') : isEn ? 'Focus Session' : 'Sesi Fokus');

  const title = isBreak
    ? `LifeSync · ${isEn ? 'Break' : 'Istirahat'} ${clock}`
    : `LifeSync · ${isEn ? 'Focus' : 'Fokus'} ${clock}`;

  const body = isEn
    ? `${cleanLabel} · ${pct}% complete`
    : `${cleanLabel} · ${pct}% selesai`;

  await dispatchDeviceNotification(
    title,
    {
      body,
      tag: TIMER_NOTIF_TAG,
      silent: true,
    },
    true
  );
}

export async function clearLiveTimerDeviceNotification(): Promise<void> {
  if (fallbackLiveNotif) {
    try {
      fallbackLiveNotif.close();
    } catch {
      // ignore
    }
    fallbackLiveNotif = null;
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || typeof reg.getNotifications !== 'function') return;
    const list = await reg.getNotifications({ tag: TIMER_NOTIF_TAG });
    for (const item of list) {
      item.close();
    }
  } catch {
    // ignore cleanup error
  }
}

export async function sendFocusCompleteDeviceNotification(params: {
  label: string;
  minutes: number;
  mode: string;
  lang: AppLanguage;
}): Promise<void> {
  if (!isDeviceNotificationSupported() || Notification.permission !== 'granted') return;
  const isEn = params.lang === 'en';
  const isBreak = params.mode === 'break';
  const cleanLabel = params.label || (isEn ? 'Focus Session' : 'Sesi Fokus');

  const title = isBreak
    ? isEn
      ? 'LifeSync · Break Time Finished!'
      : 'LifeSync · Waktu Istirahat Selesai!'
    : isEn
    ? 'LifeSync · Focus Session Complete!'
    : 'LifeSync · Sesi Fokus Selesai!';

  const body = isBreak
    ? isEn
      ? 'Your break is up. Ready to start your next focus session.'
      : 'Waktu istirahat telah habis. Siap kembali fokus.'
    : isEn
    ? `${cleanLabel} (${params.minutes} min) completed and saved.`
    : `${cleanLabel} (${params.minutes} menit) selesai dan tercatat.`;

  await dispatchDeviceNotification(title, {
    body,
    tag: COMPLETE_NOTIF_TAG,
    silent: false,
    requireInteraction: true,
  });
}

export async function sendUnifiedDeviceNotification(params: {
  title: string;
  body: string;
  tag?: string;
  silent?: boolean;
  requireInteraction?: boolean;
}): Promise<boolean> {
  return dispatchDeviceNotification(params.title, {
    body: params.body,
    tag: params.tag || `lifesync-alert-${Date.now()}`,
    silent: params.silent ?? false,
    requireInteraction: params.requireInteraction ?? false,
  });
}

export async function sendReminderDeviceNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  return sendUnifiedDeviceNotification({
    title,
    body,
    tag: tag || `lifesync-reminder-${Date.now()}`,
  });
}
