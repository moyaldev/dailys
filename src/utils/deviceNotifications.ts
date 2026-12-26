import { AppLanguage } from './i18n';

const TIMER_NOTIF_TAG = 'dailyst-focus-timer';
const COMPLETE_NOTIF_TAG = 'dailyst-focus-complete';
const ALARM_DURATION_MS = 30_000;
const ALARM_PULSE_INTERVAL_MS = 1_150;

let swRegisterPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let sharedAudioCtx: AudioContext | null = null;
let fallbackLiveNotif: Notification | null = null;
let activeAlarmInterval: ReturnType<typeof setInterval> | null = null;
let activeAlarmTimeout: ReturnType<typeof setTimeout> | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let cachedAlarmWavUrl: string | null = null;
let activeAlarmGain: GainNode | null = null;
let activeAlarmOscillators: OscillatorNode[] = [];
let alarmRingingState = false;
const alarmStateListeners = new Set<(ringing: boolean) => void>();

function setAlarmRingingState(next: boolean): void {
  if (alarmRingingState === next) return;
  alarmRingingState = next;
  alarmStateListeners.forEach((fn) => fn(next));
}

export function isTimerAlarmPlaying(): boolean {
  return alarmRingingState;
}

export function subscribeTimerAlarm(listener: (ringing: boolean) => void): () => void {
  alarmStateListeners.add(listener);
  listener(alarmRingingState);
  return () => {
    alarmStateListeners.delete(listener);
  };
}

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

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const t = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(t);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(t);
          resolve(fallback);
        }
      });
  });
}

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegisterPromise) {
    swRegisterPromise = navigator.serviceWorker
      .getRegistration()
      .then(async (existing) => {
        if (existing) {
          if (existing.active) return existing;
          const ready = await withTimeout<ServiceWorkerRegistration | null>(
            navigator.serviceWorker.ready,
            1200,
            existing
          );
          return ready || existing;
        }
        const reg = await navigator.serviceWorker.register(resolveAppUrl('sw.js'));
        if (reg.active) return reg;
        const readyReg = await withTimeout<ServiceWorkerRegistration | null>(
          navigator.serviceWorker.ready,
          1200,
          reg
        );
        return readyReg || reg;
      })
      .catch(() => null);
  }
  return swRegisterPromise;
}

export async function requestDeviceNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  try {
    void registerNotificationServiceWorker();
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

function getLoudAlarmWavUrl(): string | null {
  if (typeof window === 'undefined') return null;
  if (cachedAlarmWavUrl) return cachedAlarmWavUrl;
  try {
    const sampleRate = 22050;
    const durationSec = 0.85;
    const totalSamples = Math.floor(sampleRate * durationSec);
    const buffer = new ArrayBuffer(44 + totalSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset: number, s: string) => {
      for (let i = 0; i < s.length; i++) {
        view.setUint8(offset + i, s.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + totalSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, totalSamples * 2, true);

    // Dual crisp alarm beeps at near full scale amplitude for high speaker loudness
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      let amp = 0;
      const inBeep1 = t >= 0.0 && t <= 0.16;
      const inBeep2 = t >= 0.22 && t <= 0.38;
      const inBeep3 = t >= 0.44 && t <= 0.72;
      if (inBeep1 || inBeep2 || inBeep3) {
        const f1 = inBeep3 ? 1318.5 : 987.77;
        const f2 = inBeep3 ? 1975.5 : 1479.98;
        const raw =
          Math.sin(2 * Math.PI * f1 * t) * 0.6 +
          Math.sin(2 * Math.PI * f2 * t) * 0.4 +
          (Math.sin(2 * Math.PI * f1 * 2 * t) > 0 ? 0.25 : -0.25);
        amp = Math.max(-0.98, Math.min(0.98, raw));
      }
      view.setInt16(44 + i * 2, Math.round(amp * 32760), true);
    }

    const blob = new Blob([buffer], { type: 'audio/wav' });
    cachedAlarmWavUrl = URL.createObjectURL(blob);
    return cachedAlarmWavUrl;
  } catch {
    return null;
  }
}

export function unlockAlarmAudio(): void {
  const ctx = getAudioContext();
  if (ctx) {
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
  const wavUrl = getLoudAlarmWavUrl();
  if (wavUrl && !activeAudioEl) {
    try {
      const el = new Audio(wavUrl);
      el.volume = 0.01;
      el.preload = 'auto';
      void el
        .play()
        .then(() => {
          el.pause();
          el.currentTime = 0;
          el.volume = 1.0;
        })
        .catch(() => {
          el.volume = 1.0;
        });
      activeAudioEl = el;
    } catch {
      // ignore
    }
  }
}

function playLoudAlarmBurst(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([350, 120, 350, 120, 450]);
    } catch {
      // ignore vibration errors
    }
  }

  let playedWebAudio = false;
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime + 0.015;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, now);
      compressor.knee.setValueAtTime(8, now);
      compressor.ratio.setValueAtTime(6, now);
      compressor.attack.setValueAtTime(0.002, now);
      compressor.release.setValueAtTime(0.12, now);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.95, now);
      activeAlarmGain = master;
      compressor.connect(master);
      master.connect(ctx.destination);

      const pulses = [
        { offset: 0.0, freqs: [880, 1318.5, 1760], duration: 0.19 },
        { offset: 0.24, freqs: [987.77, 1479.98, 1975.53], duration: 0.19 },
        { offset: 0.48, freqs: [1174.66, 1760, 2349.32], duration: 0.36 },
      ];

      for (const p of pulses) {
        for (const freq of p.freqs) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = freq > 1500 ? 'square' : 'sawtooth';
          osc.frequency.setValueAtTime(freq, now + p.offset);

          gain.gain.setValueAtTime(0.001, now + p.offset);
          gain.gain.exponentialRampToValueAtTime(0.45, now + p.offset + 0.015);
          gain.gain.setValueAtTime(0.42, now + p.offset + Math.max(0.03, p.duration - 0.03));
          gain.gain.exponentialRampToValueAtTime(0.001, now + p.offset + p.duration);

          osc.connect(gain);
          gain.connect(compressor);
          osc.start(now + p.offset);
          osc.stop(now + p.offset + p.duration + 0.02);
          activeAlarmOscillators.push(osc);
          osc.onended = () => {
            activeAlarmOscillators = activeAlarmOscillators.filter((o) => o !== osc);
          };
        }
      }
      playedWebAudio = ctx.state === 'running';
    } catch {
      // fallback to HTMLAudio below
    }
  }

  if (!playedWebAudio) {
    const wavUrl = getLoudAlarmWavUrl();
    if (wavUrl) {
      try {
        const el = activeAudioEl || new Audio(wavUrl);
        activeAudioEl = el;
        el.volume = 1.0;
        el.currentTime = 0;
        void el.play().catch(() => {});
      } catch {
        // ignore audio error
      }
    }
  }
}

export function stopTimerAlarmLoop(): void {
  if (activeAlarmInterval) {
    clearInterval(activeAlarmInterval);
    activeAlarmInterval = null;
  }
  if (activeAlarmTimeout) {
    clearTimeout(activeAlarmTimeout);
    activeAlarmTimeout = null;
  }
  if (activeAlarmGain) {
    try {
      const ctx = sharedAudioCtx;
      if (ctx) {
        activeAlarmGain.gain.cancelScheduledValues(ctx.currentTime);
        activeAlarmGain.gain.setValueAtTime(0, ctx.currentTime);
      }
      activeAlarmGain.disconnect();
    } catch {
      // ignore
    }
    activeAlarmGain = null;
  }
  if (activeAlarmOscillators.length > 0) {
    const toStop = activeAlarmOscillators;
    activeAlarmOscillators = [];
    for (const osc of toStop) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore already stopped oscillator
      }
    }
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
  setAlarmRingingState(false);
}

export function startTimerAlarmLoop(
  durationMs = ALARM_DURATION_MS,
  onStopped?: () => void
): void {
  stopTimerAlarmLoop();
  setAlarmRingingState(true);
  playLoudAlarmBurst();
  activeAlarmInterval = setInterval(() => {
    playLoudAlarmBurst();
  }, ALARM_PULSE_INTERVAL_MS);

  activeAlarmTimeout = setTimeout(() => {
    stopTimerAlarmLoop();
    onStopped?.();
  }, Math.max(2000, durationMs));
}

export function playTimerAlarmChime(durationMs = 2400): void {
  startTimerAlarmLoop(durationMs);
}

async function dispatchDeviceNotification(
  title: string,
  options: NotificationOptions & { renotify?: boolean },
  isLiveTimer = false
): Promise<boolean> {
  if (!isDeviceNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  const iconUrl = resolveAppUrl('assets/aistudio/image_2e1d8c67.png');

  try {
    const reg = await withTimeout<ServiceWorkerRegistration | null>(
      registerNotificationServiceWorker(),
      1000,
      null
    );
    if (reg && reg.active && typeof reg.showNotification === 'function') {
      const shown = await withTimeout<boolean>(
        reg
          .showNotification(title, {
            icon: iconUrl,
            badge: iconUrl,
            ...options,
          })
          .then(() => true)
          .catch(() => false),
        1200,
        false
      );
      if (shown) return true;
    }
  } catch {
    // fall through to window Notification API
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
  const cleanLabel =
    params.label || (isBreak ? (isEn ? 'Short Break' : 'Istirahat Singkat') : isEn ? 'Focus Session' : 'Sesi Fokus');

  const title = isBreak
    ? `Dailyst · ${isEn ? 'Break' : 'Istirahat'} ${clock}`
    : `Dailyst · ${isEn ? 'Focus' : 'Fokus'} ${clock}`;

  const body = isEn ? `${cleanLabel} · ${pct}% complete` : `${cleanLabel} · ${pct}% selesai`;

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
}): Promise<boolean> {
  if (!isDeviceNotificationSupported() || Notification.permission !== 'granted') return false;
  const isEn = params.lang === 'en';
  const isBreak = params.mode === 'break';
  const cleanLabel = params.label || (isEn ? 'Focus Session' : 'Sesi Fokus');

  const title = isBreak
    ? isEn
      ? 'Dailyst · Break Time Finished!'
      : 'Dailyst · Waktu Istirahat Selesai!'
    : isEn
    ? 'Dailyst · Focus Session Complete!'
    : 'Dailyst · Sesi Fokus Selesai!';

  const body = isBreak
    ? isEn
      ? 'Your break is up. Ready to start your next focus session.'
      : 'Waktu istirahat telah habis. Siap kembali fokus.'
    : isEn
    ? `${cleanLabel} (${params.minutes} min) completed and saved.`
    : `${cleanLabel} (${params.minutes} menit) selesai dan tercatat.`;

  return dispatchDeviceNotification(title, {
    body,
    tag: COMPLETE_NOTIF_TAG,
    silent: false,
    requireInteraction: true,
    renotify: true,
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
    tag: params.tag || `dailyst-alert-${Date.now()}`,
    silent: params.silent ?? false,
    requireInteraction: params.requireInteraction ?? false,
    renotify: !(params.silent ?? false),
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
    tag: tag || `dailyst-reminder-${Date.now()}`,
  });
}
