import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityEntry,
  FocusSession,
  LifeSyncData,
  ModuleId,
  NotificationCategory,
  NotificationHistoryItem,
} from '../types/lifesync';
import {
  addDaysISO,
  createEmptyData,
  formatCurrency,
  generateId,
  getBirthdayOccurrenceInfo,
  getTodayISO,
  isHabitDueOnDate,
  mergeWithDefaults,
  restoreTrashItemIntoData,
} from '../utils/storage';
import { useAuth } from './AuthContext';
import { syncMyPublicProfile } from '../lib/friendsService';
import {
  clearWorkspaceData,
  hasRecordDeletionsBetween,
  loadOrBootstrapWorkspace,
  replaceWorkspaceData,
  syncWorkspaceDiff,
} from '../lib/workspaceSync';
import {
  evaluateScheduledReminderDue,
  formatReminderSummary,
  getLeadTimeLabel,
  isReminderTimeDue,
} from '../utils/reminders';
import {
  AppLanguage,
  getLocalizedAppTitle,
  getStoredUiLanguage,
  saveDeviceNotifPreference,
  saveTimerSoundPreference,
  saveUiLanguagePreference,
} from '../utils/i18n';
import {
  clearLiveTimerDeviceNotification,
  getDeviceNotificationPermission,
  playTimerAlarmChime,
  registerNotificationServiceWorker,
  sendFocusCompleteDeviceNotification,
  sendUnifiedDeviceNotification,
  startTimerAlarmLoop,
  stopTimerAlarmLoop,
  unlockAlarmAudio,
  updateLiveTimerDeviceNotification,
} from '../utils/deviceNotifications';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ShowToastOptions {
  action?: ToastAction;
  durationMs?: number;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  action?: ToastAction;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export type QuickCreateTarget = 'task' | 'note' | 'habit' | 'transaction' | null;

export interface FocusTimerState {
  running: boolean;
  secondsLeft: number;
  totalSeconds: number;
  taskId: string;
  label: string;
  mode: 'pomodoro' | 'deep' | 'break' | 'focus';
}

export interface RecordNotificationInput {
  dedupeKey?: string;
  module: ModuleId;
  category: NotificationCategory;
  title: string;
  body: string;
  sendToDevice?: boolean;
  tag?: string;
  silent?: boolean;
  requireInteraction?: boolean;
}

interface LifeSyncContextValue {
  data: LifeSyncData;
  workspaceLoading: boolean;
  syncingCloud: boolean;
  activeModule: ModuleId;
  setActiveModule: (mod: ModuleId) => void;
  updateData: (
    updater: (prev: LifeSyncData) => LifeSyncData,
    activity?: Omit<ActivityEntry, 'id' | 'timestamp'>
  ) => void;
  replaceAllData: (nextData: LifeSyncData) => void;
  resetAllData: () => void;
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastItem['type'], options?: ShowToastOptions) => string;
  dismissToast: (id: string) => void;
  confirmState: ConfirmOptions | null;
  requestConfirm: (options: ConfirmOptions) => void;
  closeConfirm: () => void;
  quickCreate: QuickCreateTarget;
  setQuickCreate: (target: QuickCreateTarget) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  weeklyReviewOpen: boolean;
  setWeeklyReviewOpen: (open: boolean) => void;
  resolvedTheme: 'light' | 'dark';
  resolvedLanguage: AppLanguage;
  focusTimer: FocusTimerState;
  timerAlarmRinging: boolean;
  stopTimerAlarm: () => void;
  startFocusTimer: (opts?: {
    taskId?: string;
    label?: string;
    minutes?: number;
    mode?: FocusTimerState['mode'];
  }) => void;
  pauseFocusTimer: () => void;
  resumeFocusTimer: () => void;
  resetFocusTimer: (minutes?: number, mode?: FocusTimerState['mode'], label?: string) => void;
  completeFocusNow: () => void;
  recordNotification: (input: RecordNotificationInput) => void;
  markAllNotificationsRead: () => void;
  clearNotificationHistory: () => void;
  sendTestDeviceNotification: () => Promise<boolean>;
}

const LifeSyncContext = createContext<LifeSyncContextValue | null>(null);

function loadWorkspaceCache(workspaceId: string): LifeSyncData {
  try {
    const raw = localStorage.getItem(`lifesync_ws_cache_${workspaceId}`);
    if (!raw) return createEmptyData();
    return mergeWithDefaults(JSON.parse(raw));
  } catch {
    return createEmptyData();
  }
}

function saveWorkspaceCache(workspaceId: string, data: LifeSyncData): void {
  try {
    localStorage.setItem(`lifesync_ws_cache_${workspaceId}`, JSON.stringify(data));
  } catch {
    // ignore cache quota errors
  }
}

export const LifeSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accessGrant, workspaceId, isAdmin } = useAuth();
  const [data, setData] = useState<LifeSyncData>(() => createEmptyData());
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const [quickCreate, setQuickCreate] = useState<QuickCreateTarget>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false);

  const lastSyncedDataRef = useRef<LifeSyncData>(createEmptyData());
  const latestDesiredDataRef = useRef<LifeSyncData>(createEmptyData());
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workspaceReadyRef = useRef(false);
  const activeWorkspaceIdRef = useRef<string | null>(workspaceId);
  activeWorkspaceIdRef.current = workspaceId;
  const lastNotifiedTrashIdRef = useRef<string | null>(null);
  const dispatchedDedupeKeysRef = useRef<Set<string>>(new Set());
  const dataRef = useRef<LifeSyncData>(data);
  dataRef.current = data;

  const [focusTimer, setFocusTimer] = useState<FocusTimerState>(() => ({
    running: false,
    secondsLeft: 25 * 60,
    totalSeconds: 25 * 60,
    taskId: '',
    label: getStoredUiLanguage() === 'en' ? 'Focus Session' : 'Sesi Fokus',
    mode: 'focus',
  }));
  const focusTimerRef = useRef<FocusTimerState>(focusTimer);
  focusTimerRef.current = focusTimer;
  const [timerAlarmRinging, setTimerAlarmRinging] = useState(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastItem['type'] = 'success', options?: ShowToastOptions): string => {
      const id = generateId();
      const duration = options?.durationMs ?? (options?.action ? 7000 : 3500);
      setToasts((prev) => [...prev, { id, message, type, action: options?.action }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
      return id;
    },
    []
  );

  const stopTimerAlarm = useCallback(() => {
    stopTimerAlarmLoop();
    setTimerAlarmRinging(false);
  }, []);

  useEffect(() => {
    void registerNotificationServiceWorker();
    return () => {
      stopTimerAlarmLoop();
    };
  }, []);

  // Load workspace data from Firestore when authenticated user changes
  useEffect(() => {
    if (!workspaceId) {
      workspaceReadyRef.current = false;
      setWorkspaceLoading(false);
      const empty = createEmptyData();
      setData(empty);
      lastSyncedDataRef.current = empty;
      latestDesiredDataRef.current = empty;
      setActiveModule('dashboard');
      return;
    }

    let cancelled = false;
    workspaceReadyRef.current = false;
    setWorkspaceLoading(true);

    const cached = loadWorkspaceCache(workspaceId);
    setData(cached);
    latestDesiredDataRef.current = cached;

    loadOrBootstrapWorkspace(workspaceId, { allowLocalMigration: isAdmin })
      .then((cloudData) => {
        if (cancelled) return;
        lastSyncedDataRef.current = cloudData;
        latestDesiredDataRef.current = cloudData;
        setData(cloudData);
        saveWorkspaceCache(workspaceId, cloudData);
        workspaceReadyRef.current = true;
        setWorkspaceLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setWorkspaceLoading(false);
        showToast(
          getStoredUiLanguage() === 'en'
            ? 'Failed to load synced data. Showing local cache.'
            : 'Gagal memuat data terbaru. Menampilkan salinan lokal.',
          'error'
        );
      });

    return () => {
      cancelled = true;
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }
    };
  }, [workspaceId, isAdmin, showToast]);

  // Keep public friend-directory profile in sync whenever user/settings load or change
  useEffect(() => {
    if (!user?.uid || workspaceLoading || !workspaceReadyRef.current) return;
    const regId = accessGrant?.registrationId || (isAdmin ? 'ADMIN' : 'USER');
    const timer = setTimeout(() => {
      void syncMyPublicProfile({
        uid: user.uid,
        registrationId: regId,
        displayName: data.settings.userName || regId,
        avatarType: data.settings.avatarType,
        avatarPreset: data.settings.avatarPreset,
        avatarPhoto: data.settings.avatarPhoto,
      }).catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [
    user?.uid,
    accessGrant?.registrationId,
    isAdmin,
    workspaceLoading,
    data.settings.userName,
    data.settings.avatarType,
    data.settings.avatarPreset,
    data.settings.avatarPhoto,
  ]);

  // Guard admin-only module
  useEffect(() => {
    if (activeModule === 'admin' && !isAdmin) {
      setActiveModule('dashboard');
    }
  }, [activeModule, isAdmin]);

  // Global Cmd+K / Ctrl+K listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const resolvedTheme: 'light' | 'dark' = data.settings.theme === 'dark' ? 'dark' : 'light';
  const resolvedLanguage: AppLanguage = data.settings.language === 'en' ? 'en' : 'id';
  const deviceNotifEnabled = data.settings.deviceNotifications !== false;
  const timerSoundEnabled = data.settings.timerSound !== false;

  const resolvedLanguageRef = useRef<AppLanguage>(resolvedLanguage);
  resolvedLanguageRef.current = resolvedLanguage;
  const deviceNotifEnabledRef = useRef<boolean>(deviceNotifEnabled);
  deviceNotifEnabledRef.current = deviceNotifEnabled;
  const timerSoundEnabledRef = useRef<boolean>(timerSoundEnabled);
  timerSoundEnabledRef.current = timerSoundEnabled;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    const activeLang = workspaceReadyRef.current ? resolvedLanguage : getStoredUiLanguage();
    if (workspaceReadyRef.current) {
      saveUiLanguagePreference(resolvedLanguage);
    }
    document.documentElement.lang = activeLang;
    document.title = getLocalizedAppTitle(activeLang);
  }, [resolvedLanguage, workspaceLoading]);

  useEffect(() => {
    saveDeviceNotifPreference(deviceNotifEnabled);
  }, [deviceNotifEnabled]);

  useEffect(() => {
    saveTimerSoundPreference(timerSoundEnabled);
  }, [timerSoundEnabled]);

  const flushCloudDiffSync = useCallback(() => {
    const targetWsId = activeWorkspaceIdRef.current;
    if (!targetWsId || !workspaceReadyRef.current) return;
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }

    syncChainRef.current = syncChainRef.current
      .catch(() => undefined)
      .then(async () => {
        if (!workspaceReadyRef.current || activeWorkspaceIdRef.current !== targetWsId) return;
        const prevSnapshot = lastSyncedDataRef.current;
        const targetSnapshot = latestDesiredDataRef.current;
        if (prevSnapshot === targetSnapshot) return;
        setSyncingCloud(true);
        try {
          await syncWorkspaceDiff(targetWsId, prevSnapshot, targetSnapshot);
          lastSyncedDataRef.current = targetSnapshot;
        } catch {
          showToast(
            resolvedLanguageRef.current === 'en'
              ? 'Sync failed. Please check your internet connection.'
              : 'Sinkronisasi gagal. Periksa koneksi internet Anda.',
            'error'
          );
        } finally {
          setSyncingCloud(false);
        }
      });
  }, [showToast]);

  const scheduleCloudDiffSync = useCallback(
    (nextData: LifeSyncData) => {
      if (!workspaceId || !workspaceReadyRef.current) return;
      latestDesiredDataRef.current = nextData;
      saveWorkspaceCache(workspaceId, nextData);
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }

      const hasDeletion = hasRecordDeletionsBetween(lastSyncedDataRef.current, nextData);
      if (hasDeletion) {
        syncTimeoutRef.current = setTimeout(() => {
          flushCloudDiffSync();
        }, 0);
        return;
      }

      syncTimeoutRef.current = setTimeout(() => {
        flushCloudDiffSync();
      }, 250);
    },
    [workspaceId, flushCloudDiffSync]
  );

  useEffect(() => {
    const handleFlushOnLeave = () => {
      if (syncTimeoutRef.current) {
        flushCloudDiffSync();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && syncTimeoutRef.current) {
        flushCloudDiffSync();
      }
    };
    window.addEventListener('pagehide', handleFlushOnLeave);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleFlushOnLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushCloudDiffSync]);

  const updateData = useCallback(
    (
      updater: (prev: LifeSyncData) => LifeSyncData,
      activity?: Omit<ActivityEntry, 'id' | 'timestamp'>
    ) => {
      setData((prev) => {
        const updated = updater(prev);
        let finalNext = updated;
        if (activity) {
          const entry: ActivityEntry = {
            id: generateId(),
            timestamp: new Date().toISOString(),
            ...activity,
          };
          finalNext = {
            ...updated,
            activities: [entry, ...(updated.activities || [])].slice(0, 60),
          };
        }

        const prevTrashIds = new Set((prev.trash || []).map((t) => t.id));
        const newlyTrashed = (finalNext.trash || []).filter((t) => !prevTrashIds.has(t.id));
        if (newlyTrashed.length > 0) {
          const primaryItem = newlyTrashed[0];
          if (lastNotifiedTrashIdRef.current !== primaryItem.id) {
            lastNotifiedTrashIdRef.current = primaryItem.id;
            const trashedIds = newlyTrashed.map((t) => t.id);
            const isEnLang = resolvedLanguageRef.current === 'en';
            const label =
              newlyTrashed.length === 1
                ? isEnLang
                  ? `"${primaryItem.title}" deleted`
                  : `"${primaryItem.title}" dihapus`
                : isEnLang
                ? `${newlyTrashed.length} items deleted`
                : `${newlyTrashed.length} item dihapus`;
            queueMicrotask(() => {
              let undone = false;
              const toastId = showToast(label, 'info', {
                durationMs: 7000,
                action: {
                  label: isEnLang ? 'Undo' : 'Urungkan',
                  onClick: () => {
                    if (undone) return;
                    undone = true;
                    dismissToast(toastId);
                    updateData((curr) => {
                      const targets = (curr.trash || []).filter((t) => trashedIds.includes(t.id));
                      if (targets.length === 0) return curr;
                      let restored = curr;
                      for (const t of targets) {
                        restored = restoreTrashItemIntoData(restored, t);
                      }
                      return restored;
                    });
                    const restoredMsg =
                      newlyTrashed.length === 1
                        ? resolvedLanguageRef.current === 'en'
                          ? `"${primaryItem.title}" restored.`
                          : `"${primaryItem.title}" dipulihkan.`
                        : resolvedLanguageRef.current === 'en'
                        ? `${newlyTrashed.length} items restored.`
                        : `${newlyTrashed.length} item dipulihkan.`;
                    showToast(restoredMsg, 'success');
                  },
                },
              });
            });
          }
        }

        scheduleCloudDiffSync(finalNext);
        return finalNext;
      });
    },
    [scheduleCloudDiffSync, showToast, dismissToast]
  );

  const recordNotification = useCallback(
    (input: RecordNotificationInput) => {
      if (input.dedupeKey) {
        if (dispatchedDedupeKeysRef.current.has(input.dedupeKey)) return;
        const existing = dataRef.current.notifications || [];
        if (existing.some((n) => n.dedupeKey === input.dedupeKey)) {
          dispatchedDedupeKeysRef.current.add(input.dedupeKey);
          return;
        }
        dispatchedDedupeKeysRef.current.add(input.dedupeKey);
      }

      const canPushDevice =
        input.sendToDevice !== false &&
        deviceNotifEnabledRef.current &&
        getDeviceNotificationPermission() === 'granted';

      if (canPushDevice) {
        void sendUnifiedDeviceNotification({
          title: input.title,
          body: input.body,
          tag: input.tag || (input.dedupeKey ? `ls-${input.dedupeKey}` : `ls-${Date.now()}`),
          silent: input.silent,
          requireInteraction: input.requireInteraction,
        });
      }

      const entry: NotificationHistoryItem = {
        id: generateId(),
        dedupeKey: input.dedupeKey,
        module: input.module,
        category: input.category,
        title: input.title,
        body: input.body,
        createdAt: new Date().toISOString(),
        read: false,
        sentToDevice: canPushDevice,
      };

      updateData((prev) => {
        const currentList = prev.notifications || [];
        if (input.dedupeKey && currentList.some((n) => n.dedupeKey === input.dedupeKey)) {
          return prev;
        }
        return {
          ...prev,
          notifications: [entry, ...currentList].slice(0, 50),
        };
      });
    },
    [updateData]
  );

  const markAllNotificationsRead = useCallback(() => {
    updateData((prev) => {
      const list = prev.notifications || [];
      if (list.every((n) => n.read)) return prev;
      return {
        ...prev,
        notifications: list.map((n) => (n.read ? n : { ...n, read: true })),
      };
    });
  }, [updateData]);

  const clearNotificationHistory = useCallback(() => {
    updateData((prev) => {
      if (!prev.notifications || prev.notifications.length === 0) return prev;
      return { ...prev, notifications: [] };
    });
  }, [updateData]);

  const sendTestDeviceNotification = useCallback(async (): Promise<boolean> => {
    const isEnLang = resolvedLanguageRef.current === 'en';
    const title = isEnLang
      ? 'LifeSync · Device Alerts Connected'
      : 'LifeSync · Notifikasi Perangkat Aktif';
    const body = isEnLang
      ? 'Calendar, birthday, tasks, timer, and finance alerts are now synced with your device.'
      : 'Pengingat kalender, ulang tahun, tugas, timer, dan keuangan kini terhubung ke perangkat Anda.';

    const canSend =
      deviceNotifEnabledRef.current && getDeviceNotificationPermission() === 'granted';

    let sent = false;
    if (canSend) {
      sent = await sendUnifiedDeviceNotification({
        title,
        body,
        tag: `lifesync-test-${Date.now()}`,
      });
    }

    const item: NotificationHistoryItem = {
      id: generateId(),
      module: 'settings',
      category: 'system',
      title,
      body,
      createdAt: new Date().toISOString(),
      read: false,
      sentToDevice: sent,
    };

    updateData((prev) => ({
      ...prev,
      notifications: [item, ...(prev.notifications || [])].slice(0, 50),
    }));
    return sent;
  }, [updateData]);

  // Integrated multi-module reminder scanner (Custom lead-time/scheduled items + Universal daily/interval schedule)
  const scanIntegratedReminders = useCallback(() => {
    if (!workspaceReadyRef.current || !workspaceId) return;
    const curr = dataRef.current;
    const isEnLang = resolvedLanguageRef.current === 'en';
    const lang = resolvedLanguageRef.current;
    const today = getTodayISO();
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const existingKeys = new Set(
      (curr.notifications || []).map((n) => n.dedupeKey).filter((k): k is string => Boolean(k))
    );
    for (const k of dispatchedDedupeKeysRef.current) existingKeys.add(k);

    const candidates: RecordNotificationInput[] = [];
    const queueCandidate = (c: RecordNotificationInput) => {
      if (c.dedupeKey && existingKeys.has(c.dedupeKey)) return;
      if (c.dedupeKey) existingKeys.add(c.dedupeKey);
      candidates.push(c);
    };

    // Universal Notification Schedule evaluation
    const univEnabled = curr.settings.universalReminderEnabled !== false;
    const univInterval = Math.max(
      1,
      Math.min(30, Math.round(Number(curr.settings.universalReminderIntervalDays || 1)))
    );
    const univTime =
      curr.settings.universalReminderTime && /^\d{2}:\d{2}$/.test(curr.settings.universalReminderTime)
        ? curr.settings.universalReminderTime
        : '09:00';
    const univAnchor = curr.settings.universalReminderAnchorDate || today;
    let univDayMatches = true;
    if (univInterval > 1 && /^\d{4}-\d{2}-\d{2}$/.test(univAnchor)) {
      const [ay, am, ad] = univAnchor.split('-').map(Number);
      const [ty, tm, td] = today.split('-').map(Number);
      const diffDays = Math.round(
        (new Date(ty, tm - 1, td).getTime() - new Date(ay, am - 1, ad).getTime()) / 86_400_000
      );
      univDayMatches = diffDays >= 0 && diffDays % univInterval === 0;
    }
    const isUniversalDue =
      univEnabled && univDayMatches && isReminderTimeDue(univTime, nowMins, 720);
    const univScope = `${today}:${univInterval}:${univTime}`;

    // 1. Calendar Events — Custom-configured events run independently (never follow universal schedule)
    curr.events.forEach((ev) => {
      if (ev.reminder?.enabled) {
        const res = evaluateScheduledReminderDue({
          rem: ev.reminder,
          itemDateISO: ev.date,
          itemTimeHHMM: ev.startTime || '09:00',
          todayISO: today,
          nowMins,
        });
        if (res.due) {
          const lead = ev.reminder.leadTime || 'at_time';
          const leadPrefix =
            lead !== 'at_time' && lead !== 'custom' ? `${getLeadTimeLabel(lead, lang)}: ` : '';
          queueCandidate({
            dedupeKey: `sched:event:${ev.id}:${res.triggerDateISO}:${res.triggerTimeHHMM}`,
            module: 'calendar',
            category: 'calendar',
            title: isEnLang
              ? `${leadPrefix}${ev.title}`
              : `${leadPrefix}${ev.title}`,
            body: `${res.occurrenceDateISO}${ev.startTime ? ` · ${ev.startTime}` : ''}${ev.category ? ` · ${ev.category}` : ''}`,
            tag: `lifesync-event-sched-${ev.id}`,
            requireInteraction: true,
          });
        }
        return;
      }

      // Events without custom calendar schedule still alert 15m before start time OR via universal schedule
      if (ev.date === today && ev.startTime && /^\d{2}:\d{2}$/.test(ev.startTime)) {
        const [eh, em] = ev.startTime.split(':').map(Number);
        const evMins = eh * 60 + em;
        if (evMins >= nowMins && evMins <= nowMins + 15) {
          queueCandidate({
            dedupeKey: `event-time:${today}:${ev.id}:${ev.startTime}`,
            module: 'calendar',
            category: 'calendar',
            title: isEnLang ? `Starting Soon: ${ev.title}` : `Segera Dimulai: ${ev.title}`,
            body: `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ''}${ev.category ? ` · ${ev.category}` : ''}`,
            tag: `lifesync-event-time-${ev.id}`,
            requireInteraction: true,
          });
          return;
        }
      }

      if (isUniversalDue && ev.date === today) {
        queueCandidate({
          dedupeKey: `univ:event:${ev.id}:${univScope}`,
          module: 'calendar',
          category: 'calendar',
          title: isEnLang ? `Calendar Today: ${ev.title}` : `Agenda Hari Ini: ${ev.title}`,
          body: ev.startTime
            ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ''}`
            : isEnLang
            ? 'All-day calendar event'
            : 'Agenda kalender sepanjang hari',
          tag: `lifesync-event-day-${ev.id}`,
        });
      }
    });

    // 2. Important Dates (Personal) — Custom-configured dates ignore universal schedule
    curr.personal.importantDates.forEach((d) => {
      if (d.reminder?.enabled) {
        const res = evaluateScheduledReminderDue({
          rem: d.reminder,
          itemDateISO: d.date,
          itemTimeHHMM: '09:00',
          todayISO: today,
          nowMins,
        });
        if (res.due) {
          const lead = d.reminder.leadTime || 'at_time';
          const leadPrefix =
            lead !== 'at_time' && lead !== 'custom' ? `${getLeadTimeLabel(lead, lang)} · ` : '';
          queueCandidate({
            dedupeKey: `sched:impdate:${d.id}:${res.triggerDateISO}:${res.triggerTimeHHMM}`,
            module: 'calendar',
            category: 'calendar',
            title: isEnLang ? `Important Date: ${d.title}` : `Tanggal Penting: ${d.title}`,
            body: `${leadPrefix}${res.occurrenceDateISO}${d.note?.trim() ? ` · ${d.note.trim()}` : ''}`,
            tag: `lifesync-impdate-${d.id}`,
            requireInteraction: true,
          });
        }
        return;
      }

      if (!isUniversalDue) return;
      const matchesToday = d.recurringYearly
        ? d.date.slice(5) === today.slice(5)
        : d.date === today;
      if (matchesToday) {
        queueCandidate({
          dedupeKey: `univ:impdate:${d.id}:${univScope}`,
          module: 'calendar',
          category: 'calendar',
          title: isEnLang ? `Important Date: ${d.title}` : `Tanggal Penting: ${d.title}`,
          body: d.note?.trim() || (isEnLang ? 'Scheduled for today on your Calendar.' : 'Terjadwal hari ini di Kalender Anda.'),
          tag: `lifesync-impdate-${d.id}`,
        });
      }
    });

    // 3. Tasks — custom schedule + deadlineTime + universal summary
    const pendingTasks = curr.tasks.filter((t) => t.status !== 'selesai');
    pendingTasks.forEach((t) => {
      if (t.reminder?.enabled) {
        const res = evaluateScheduledReminderDue({
          rem: t.reminder,
          itemDateISO: t.deadlineDate || today,
          itemTimeHHMM: t.deadlineTime || '09:00',
          todayISO: today,
          nowMins,
        });
        if (res.due) {
          queueCandidate({
            dedupeKey: `sched:task:${t.id}:${res.triggerDateISO}:${res.triggerTimeHHMM}`,
            module: 'tasks',
            category: 'task',
            title: isEnLang ? `Task Reminder: ${t.title}` : `Pengingat Tugas: ${t.title}`,
            body: formatReminderSummary(t.reminder, lang),
            tag: `lifesync-task-sched-${t.id}`,
            requireInteraction: true,
          });
        }
      } else if (t.deadlineDate === today && t.deadlineTime && /^\d{2}:\d{2}$/.test(t.deadlineTime)) {
        const [th, tm] = t.deadlineTime.split(':').map(Number);
        const tMins = th * 60 + tm;
        if (tMins >= nowMins && tMins <= nowMins + 15) {
          queueCandidate({
            dedupeKey: `task-time:${today}:${t.id}:${t.deadlineTime}`,
            module: 'tasks',
            category: 'task',
            title: isEnLang ? `Task Deadline: ${t.title}` : `Tenggat Tugas: ${t.title}`,
            body: isEnLang ? `Due at ${t.deadlineTime} today.` : `Jatuh tempo pukul ${t.deadlineTime} hari ini.`,
            tag: `lifesync-task-time-${t.id}`,
            requireInteraction: true,
          });
        }
      }
    });

    // 4. Habits — custom schedule runs independently
    curr.habits
      .filter((h) => h.reminder?.enabled && !h.completedDates.includes(today))
      .forEach((h) => {
        if (!h.reminder) return;
        const anchor = h.reminder.date || h.createdAt?.slice(0, 10) || today;
        const res = evaluateScheduledReminderDue({
          rem: h.reminder,
          itemDateISO: anchor,
          itemTimeHHMM: h.reminder.time || '08:00',
          todayISO: today,
          nowMins,
        });
        if (res.due) {
          queueCandidate({
            dedupeKey: `sched:habit:${h.id}:${res.triggerDateISO}:${res.triggerTimeHHMM}`,
            module: 'habits',
            category: 'habit',
            title: isEnLang ? `Habit Time: ${h.name}` : `Waktunya Kebiasaan: ${h.name}`,
            body: `${formatReminderSummary(h.reminder, lang)}${h.cue ? ` · ${h.cue}` : ''}`,
            tag: `lifesync-habit-sched-${h.id}`,
            requireInteraction: true,
          });
        }
      });

    // 5. Notes & Journals — custom schedule runs independently
    curr.notes
      .filter((n) => n.reminder?.enabled)
      .forEach((n) => {
        if (!n.reminder) return;
        const res = evaluateScheduledReminderDue({
          rem: n.reminder,
          itemDateISO: n.date || today,
          itemTimeHHMM: n.reminder.time || '09:00',
          todayISO: today,
          nowMins,
        });
        if (res.due) {
          queueCandidate({
            dedupeKey: `sched:note:${n.id}:${res.triggerDateISO}:${res.triggerTimeHHMM}`,
            module: 'notes',
            category: 'note',
            title: isEnLang ? `Note Reminder: ${n.title}` : `Pengingat Catatan: ${n.title}`,
            body: formatReminderSummary(n.reminder, lang),
            tag: `lifesync-note-sched-${n.id}`,
            requireInteraction: true,
          });
        }
      });

    // 6. Finance subscriptions & unpaid debts — custom schedule runs independently
    const soonDate = addDaysISO(today, 2);
    curr.finance.subscriptions
      .filter((s) => s.status === 'aktif')
      .forEach((s) => {
        if (s.reminder?.enabled) {
          const res = evaluateScheduledReminderDue({
            rem: s.reminder,
            itemDateISO: s.nextDate || today,
            itemTimeHHMM: s.reminder.time || '09:00',
            todayISO: today,
            nowMins,
          });
          if (res.due) {
            queueCandidate({
              dedupeKey: `sched:sub:${s.id}:${res.triggerDateISO}:${res.triggerTimeHHMM}`,
              module: 'finance',
              category: 'finance',
              title: isEnLang ? `Bill Reminder: ${s.name}` : `Pengingat Tagihan: ${s.name}`,
              body: `${formatCurrency(s.amount)} · ${formatReminderSummary(s.reminder, lang)}`,
              tag: `lifesync-sub-sched-${s.id}`,
              requireInteraction: true,
            });
          }
          return;
        }
        if (isUniversalDue && s.nextDate && s.nextDate >= today && s.nextDate <= soonDate) {
          queueCandidate({
            dedupeKey: `univ:sub-due:${s.id}:${s.nextDate}:${univScope}`,
            module: 'finance',
            category: 'finance',
            title: isEnLang ? `Subscription Due: ${s.name}` : `Tagihan Langganan: ${s.name}`,
            body: `${formatCurrency(s.amount)} · ${s.nextDate === today ? (isEnLang ? 'Due today' : 'Jatuh tempo hari ini') : s.nextDate}`,
            tag: `lifesync-sub-${s.id}`,
          });
        }
      });

    curr.finance.debts
      .filter((d) => !d.isPaid)
      .forEach((d) => {
        if (d.reminder?.enabled) {
          const res = evaluateScheduledReminderDue({
            rem: d.reminder,
            itemDateISO: d.dueDate || today,
            itemTimeHHMM: d.reminder.time || '09:00',
            todayISO: today,
            nowMins,
          });
          if (res.due) {
            queueCandidate({
              dedupeKey: `sched:debt:${d.id}:${res.triggerDateISO}:${res.triggerTimeHHMM}`,
              module: 'finance',
              category: 'finance',
              title: isEnLang
                ? `${d.type === 'utang' ? 'Debt Reminder' : 'Receivable Reminder'}: ${d.person}`
                : `${d.type === 'utang' ? 'Pengingat Utang' : 'Pengingat Piutang'}: ${d.person}`,
              body: `${formatCurrency(d.amount)} · ${formatReminderSummary(d.reminder, lang)}`,
              tag: `lifesync-debt-sched-${d.id}`,
              requireInteraction: true,
            });
          }
          return;
        }
        if (isUniversalDue && d.dueDate && d.dueDate <= today) {
          queueCandidate({
            dedupeKey: `univ:debt-due:${d.id}:${univScope}`,
            module: 'finance',
            category: 'finance',
            title: isEnLang
              ? `${d.type === 'utang' ? 'Debt Due' : 'Receivable Due'}: ${d.person}`
              : `${d.type === 'utang' ? 'Utang Jatuh Tempo' : 'Piutang Jatuh Tempo'}: ${d.person}`,
            body: `${formatCurrency(d.amount)} · ${d.dueDate}`,
            tag: `lifesync-debt-${d.id}`,
          });
        }
      });

    // 7. Active Goals — custom schedule runs independently
    curr.goals
      .filter((g) => g.status === 'aktif')
      .forEach((g) => {
        if (g.reminder?.enabled) {
          const res = evaluateScheduledReminderDue({
            rem: g.reminder,
            itemDateISO: g.targetDate || g.createdAt?.slice(0, 10) || today,
            itemTimeHHMM: g.reminder.time || '09:00',
            todayISO: today,
            nowMins,
          });
          if (res.due) {
            queueCandidate({
              dedupeKey: `sched:goal:${g.id}:${res.triggerDateISO}:${res.triggerTimeHHMM}`,
              module: 'goals',
              category: 'goal',
              title: isEnLang ? `Goal Reminder: ${g.title}` : `Pengingat Tujuan: ${g.title}`,
              body: `${g.progress}% · ${formatReminderSummary(g.reminder, lang)}`,
              tag: `lifesync-goal-sched-${g.id}`,
              requireInteraction: true,
            });
          }
          return;
        }
        if (isUniversalDue && g.targetDate === today) {
          queueCandidate({
            dedupeKey: `univ:goal-due:${g.id}:${univScope}`,
            module: 'goals',
            category: 'goal',
            title: isEnLang ? `Goal Target Today: ${g.title}` : `Target Tujuan Hari Ini: ${g.title}`,
            body: isEnLang ? `Current progress: ${g.progress}%` : `Progres saat ini: ${g.progress}%`,
            tag: `lifesync-goal-${g.id}`,
          });
        }
      });

    // 8. Universal Daily / Interval Reminders across ALL LifeSync features
    if (isUniversalDue) {
      // 8a. Birthday check
      const bdayInfo = getBirthdayOccurrenceInfo(curr.settings.birthday, today);
      if (bdayInfo?.isToday) {
        const namePart = curr.settings.userName?.trim();
        queueCandidate({
          dedupeKey: `univ:birthday:${today}:${curr.settings.birthday}`,
          module: 'calendar',
          category: 'birthday',
          title: isEnLang
            ? `Happy Birthday${namePart ? `, ${namePart}` : ''}!`
            : `Selamat Ulang Tahun${namePart ? `, ${namePart}` : ''}!`,
          body: bdayInfo.turningAge
            ? isEnLang
              ? `Wishing you a joyful year ahead turning ${bdayInfo.turningAge}.`
              : `Selamat merayakan usia ke-${bdayInfo.turningAge} dengan penuh semangat!`
            : isEnLang
            ? 'Your birthday from Settings is highlighted on your Calendar today.'
            : 'Hari ulang tahunmu terdeteksi di Kalender hari ini.',
          tag: `lifesync-birthday-${today}`,
        });
      } else if (bdayInfo && bdayInfo.daysUntil === 1) {
        queueCandidate({
          dedupeKey: `univ:birthday-eve:${today}:${curr.settings.birthday}`,
          module: 'calendar',
          category: 'birthday',
          title: isEnLang ? 'Birthday Tomorrow!' : 'Ulang Tahun Besok!',
          body: bdayInfo.turningAge
            ? isEnLang
              ? `Tomorrow you turn ${bdayInfo.turningAge}. Check your Calendar schedule.`
              : `Besok usia ke-${bdayInfo.turningAge}. Siapkan rencanamu di Kalender.`
            : isEnLang
            ? 'Your birthday is tomorrow. Check your Calendar schedule.'
            : 'Besok adalah hari ulang tahunmu. Cek agenda di Kalender.',
          tag: `lifesync-birthday-eve-${today}`,
        });
      }

      // 8b. Tasks universal check-in
      const dueTodayTasks = pendingTasks.filter((t) => t.deadlineDate === today).length;
      const overdueTasks = pendingTasks.filter((t) => t.deadlineDate && t.deadlineDate < today).length;
      if (dueTodayTasks + overdueTasks > 0) {
        queueCandidate({
          dedupeKey: `univ:tasks-due:${univScope}`,
          module: 'tasks',
          category: 'task',
          title: isEnLang ? 'Tasks Check-in' : 'Pengingat Tugas',
          body: isEnLang
            ? `${dueTodayTasks} due today, ${overdueTasks} overdue.`
            : `${dueTodayTasks} tugas hari ini, ${overdueTasks} terlewat.`,
          tag: `lifesync-tasks-due-${today}`,
        });
      } else if (pendingTasks.length === 0) {
        queueCandidate({
          dedupeKey: `univ:tasks-plan:${univScope}`,
          module: 'tasks',
          category: 'task',
          title: isEnLang ? 'Daily Task Check-in' : 'Pengingat Isi Tugas',
          body: isEnLang
            ? 'Add or review your priority tasks for today.'
            : 'Jangan lupa catat rencana atau tugas prioritasmu hari ini.',
          tag: `lifesync-tasks-plan-${today}`,
        });
      }

      // 8c. Finance universal check-in (catat transaksi uang)
      const hasTxToday = curr.finance.transactions.some((tx) => tx.date === today);
      if (!hasTxToday) {
        queueCandidate({
          dedupeKey: `univ:finance-checkin:${univScope}`,
          module: 'finance',
          category: 'finance',
          title: isEnLang ? 'Finance Check-in' : 'Pengingat Catat Keuangan',
          body: isEnLang
            ? "Don't forget to log today's income & expenses in Finance."
            : 'Jangan lupa catat pemasukan atau pengeluaran uang hari ini di menu Keuangan.',
          tag: `lifesync-finance-checkin-${today}`,
        });
      }

      // 8d. Notes & Journal universal check-in (isi catatan / refleksi)
      const hasNoteOrMoodToday =
        curr.notes.some((n) => n.date === today) || curr.wellness.some((w) => w.date === today);
      if (!hasNoteOrMoodToday) {
        queueCandidate({
          dedupeKey: `univ:notes-checkin:${univScope}`,
          module: 'notes',
          category: 'note',
          title: isEnLang ? 'Journal & Notes Check-in' : 'Pengingat Isi Catatan',
          body: isEnLang
            ? 'Take a moment to write a note, journal, or daily mood reflection.'
            : 'Luangkan waktu untuk mengisi catatan, jurnal, atau suasana hatimu hari ini.',
          tag: `lifesync-notes-checkin-${today}`,
        });
      }

      // 8e. Habits & Health universal check-in (kebiasaan + air/tidur/olahraga)
      const pendingHabits = curr.habits.filter(
        (h) => isHabitDueOnDate(h, today) && !h.completedDates.includes(today)
      );
      if (pendingHabits.length > 0) {
        queueCandidate({
          dedupeKey: `univ:habits-due:${univScope}`,
          module: 'habits',
          category: 'habit',
          title: isEnLang ? 'Daily Habits Waiting' : 'Pengingat Kebiasaan Hari Ini',
          body: isEnLang
            ? `${pendingHabits.length} habits scheduled today to keep your streak.`
            : `${pendingHabits.length} kebiasaan dijadwalkan hari ini untuk menjaga streak.`,
          tag: `lifesync-habits-due-${today}`,
        });
      }

      const hasHealthToday =
        curr.health.waterLogs.some((w) => w.date === today) ||
        curr.health.sleepLogs.some((s) => s.date === today) ||
        curr.health.exerciseLogs.some((x) => x.date === today);
      if (!hasHealthToday) {
        queueCandidate({
          dedupeKey: `univ:health-checkin:${univScope}`,
          module: 'habits',
          category: 'health',
          title: isEnLang ? 'Health Tracking Reminder' : 'Pengingat Catat Kesehatan',
          body: isEnLang
            ? 'Log your water intake, sleep hours, or exercise today.'
            : 'Jangan lupa catat minum air, durasi tidur, atau olahragamu hari ini.',
          tag: `lifesync-health-checkin-${today}`,
        });
      }

      // 8f. Active Goals universal check-in
      const activeGoalsCount = curr.goals.filter((g) => g.status === 'aktif').length;
      if (activeGoalsCount > 0) {
        queueCandidate({
          dedupeKey: `univ:goals-checkin:${univScope}`,
          module: 'goals',
          category: 'goal',
          title: isEnLang ? 'Goals Progress Check-in' : 'Pengingat Progres Tujuan',
          body: isEnLang
            ? `Review or update progress on your ${activeGoalsCount} active goal(s).`
            : `Tinjau atau perbarui progres dari ${activeGoalsCount} tujuan aktifmu.`,
          tag: `lifesync-goals-checkin-${today}`,
        });
      }

      // 8g. Shopping & Chores universal check-in
      const openShopping = curr.personal.shopping.filter((s) => !s.purchased).length;
      const openChores = curr.personal.chores.filter((c) => !c.done).length;
      if (openShopping + openChores > 0) {
        queueCandidate({
          dedupeKey: `univ:home-checkin:${univScope}`,
          module: 'tasks',
          category: 'task',
          title: isEnLang ? 'Shopping & Home Chores' : 'Pengingat Belanja & Rumah',
          body: isEnLang
            ? `${openShopping} shopping item(s) and ${openChores} home chore(s) waiting.`
            : `${openShopping} daftar belanja dan ${openChores} rutinitas rumah menunggu.`,
          tag: `lifesync-home-checkin-${today}`,
        });
      }
    }

    if (candidates.length === 0) return;

    const canPushDevice =
      deviceNotifEnabledRef.current && getDeviceNotificationPermission() === 'granted';
    const nowIso = new Date().toISOString();

    const createdItems: NotificationHistoryItem[] = candidates.map((c) => {
      if (c.dedupeKey) dispatchedDedupeKeysRef.current.add(c.dedupeKey);
      if (canPushDevice && c.sendToDevice !== false) {
        void sendUnifiedDeviceNotification({
          title: c.title,
          body: c.body,
          tag: c.tag || `ls-${c.dedupeKey || Date.now()}`,
          silent: c.silent,
          requireInteraction: c.requireInteraction,
        });
      }
      return {
        id: generateId(),
        dedupeKey: c.dedupeKey,
        module: c.module,
        category: c.category,
        title: c.title,
        body: c.body,
        createdAt: nowIso,
        read: false,
        sentToDevice: canPushDevice && c.sendToDevice !== false,
      };
    });

    updateData((prev) => {
      const prevKeys = new Set(
        (prev.notifications || []).map((n) => n.dedupeKey).filter((k): k is string => Boolean(k))
      );
      const fresh = createdItems.filter((item) => !item.dedupeKey || !prevKeys.has(item.dedupeKey));
      if (fresh.length === 0) return prev;
      return {
        ...prev,
        notifications: [...fresh.reverse(), ...(prev.notifications || [])].slice(0, 50),
      };
    });
  }, [workspaceId, updateData]);

  useEffect(() => {
    if (workspaceLoading || !workspaceId) return;
    const t = setTimeout(() => {
      scanIntegratedReminders();
    }, 350);
    return () => clearTimeout(t);
  }, [
    workspaceLoading,
    workspaceId,
    resolvedLanguage,
    data.settings.birthday,
    data.settings.deviceNotifications,
    data.settings.universalReminderEnabled,
    data.settings.universalReminderIntervalDays,
    data.settings.universalReminderTime,
    data.settings.universalReminderAnchorDate,
    data.personal.importantDates,
    data.personal.shopping,
    data.personal.chores,
    data.events,
    data.tasks,
    data.habits,
    data.notes,
    data.wellness,
    data.health.waterLogs,
    data.health.sleepLogs,
    data.health.exerciseLogs,
    data.finance.transactions,
    data.finance.subscriptions,
    data.finance.debts,
    data.goals,
    scanIntegratedReminders,
  ]);

  useEffect(() => {
    if (workspaceLoading || !workspaceId) return;
    const interval = setInterval(() => {
      scanIntegratedReminders();
    }, 15000);
    const handleWake = () => {
      if (document.visibilityState !== 'hidden') {
        scanIntegratedReminders();
      }
    };
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, [workspaceLoading, workspaceId, scanIntegratedReminders]);

  // Sync live countdown notification while timer is running
  useEffect(() => {
    if (focusTimer.running && focusTimer.secondsLeft > 0) {
      if (deviceNotifEnabled && getDeviceNotificationPermission() === 'granted') {
        void updateLiveTimerDeviceNotification({
          secondsLeft: focusTimer.secondsLeft,
          totalSeconds: focusTimer.totalSeconds,
          label: focusTimer.label,
          mode: focusTimer.mode,
          lang: resolvedLanguage,
        });
      }
    } else if (!focusTimer.running) {
      void clearLiveTimerDeviceNotification();
    }
  }, [
    focusTimer.running,
    focusTimer.secondsLeft,
    focusTimer.totalSeconds,
    focusTimer.label,
    focusTimer.mode,
    deviceNotifEnabled,
    resolvedLanguage,
  ]);

  // Focus timer countdown interval (strictly pure state transitions + clean side effects)
  useEffect(() => {
    if (!focusTimer.running) return;
    const timer = setInterval(() => {
      const curr = focusTimerRef.current;
      if (!curr.running) return;
      if (curr.secondsLeft <= 1) {
        const mins = Math.max(1, Math.round(curr.totalSeconds / 60));
        const isEnLang = resolvedLanguageRef.current === 'en';
        setFocusTimer((prev) => ({ ...prev, running: false, secondsLeft: prev.totalSeconds }));
        void clearLiveTimerDeviceNotification();

        if (timerSoundEnabledRef.current) {
          setTimerAlarmRinging(true);
          startTimerAlarmLoop(30_000, () => setTimerAlarmRinging(false));
        }
        const canPushDevice =
          deviceNotifEnabledRef.current && getDeviceNotificationPermission() === 'granted';
        if (canPushDevice) {
          void sendFocusCompleteDeviceNotification({
            label: curr.label,
            minutes: mins,
            mode: curr.mode,
            lang: resolvedLanguageRef.current,
          });
        }

        const notifEntry: NotificationHistoryItem = {
          id: generateId(),
          module: 'tasks',
          category: 'timer',
          title:
            curr.mode === 'break'
              ? isEnLang
                ? 'Break Time Finished!'
                : 'Waktu Istirahat Selesai!'
              : isEnLang
              ? 'Focus Session Complete!'
              : 'Sesi Fokus Selesai!',
          body:
            curr.mode === 'break'
              ? isEnLang
                ? 'Your break is up. Ready for the next focus session.'
                : 'Waktu istirahat selesai. Siap melanjutkan fokus.'
              : `${curr.label || (isEnLang ? 'Focus Session' : 'Sesi Fokus')} (${mins} ${isEnLang ? 'min' : 'menit'})`,
          createdAt: new Date().toISOString(),
          read: false,
          sentToDevice: canPushDevice,
        };

        const alarmToastOpts: ShowToastOptions | undefined = timerSoundEnabledRef.current
          ? {
              durationMs: 30_000,
              action: {
                label: isEnLang ? 'Stop Alarm' : 'Matikan Suara',
                onClick: () => {
                  stopTimerAlarm();
                },
              },
            }
          : undefined;

        if (curr.mode !== 'break') {
          const session: FocusSession = {
            id: generateId(),
            taskId: curr.taskId,
            label: curr.label || (isEnLang ? 'Focus Session' : 'Sesi Fokus'),
            durationMinutes: mins,
            date: getTodayISO(),
            createdAt: new Date().toISOString(),
          };
          updateData(
            (d) => ({
              ...d,
              focusSessions: [session, ...d.focusSessions],
              notifications: [notifEntry, ...(d.notifications || [])].slice(0, 50),
            }),
            {
              module: 'tasks',
              action: isEnLang ? `Focus ${mins}m` : `Fokus ${mins} mnt`,
              title: session.label,
              refId: session.id,
              refType: 'focus',
            }
          );
          showToast(
            isEnLang
              ? `${mins}-minute focus session completed & logged!`
              : `Sesi fokus ${mins} menit selesai dan tercatat!`,
            'success',
            alarmToastOpts
          );
        } else {
          updateData((d) => ({
            ...d,
            notifications: [notifEntry, ...(d.notifications || [])].slice(0, 50),
          }));
          showToast(
            isEnLang ? 'Break finished! Ready to focus again.' : 'Waktu istirahat selesai! Siap lanjut fokus.',
            'info',
            alarmToastOpts
          );
        }
        return;
      }

      setFocusTimer((prev) =>
        prev.running ? { ...prev, secondsLeft: Math.max(0, prev.secondsLeft - 1) } : prev
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [focusTimer.running, updateData, showToast, stopTimerAlarm]);

  const startFocusTimer = useCallback(
    (opts?: {
      taskId?: string;
      label?: string;
      minutes?: number;
      mode?: FocusTimerState['mode'];
    }) => {
      stopTimerAlarm();
      unlockAlarmAudio();
      const mode = opts?.mode ?? 'focus';
      const mins = Math.max(
        1,
        Math.min(240, opts?.minutes ?? (mode === 'deep' ? 50 : mode === 'break' ? 5 : 25))
      );
      const total = mins * 60;
      const isEnLang = resolvedLanguageRef.current === 'en';
      setFocusTimer({
        running: true,
        secondsLeft: total,
        totalSeconds: total,
        taskId: opts?.taskId ?? '',
        label:
          opts?.label ??
          (mode === 'break'
            ? isEnLang
              ? 'Short Break'
              : 'Istirahat Singkat'
            : isEnLang
            ? 'Focus Session'
            : 'Sesi Fokus'),
        mode,
      });
    },
    [stopTimerAlarm]
  );

  const pauseFocusTimer = useCallback(() => {
    stopTimerAlarm();
    setFocusTimer((prev) => ({ ...prev, running: false }));
    void clearLiveTimerDeviceNotification();
  }, [stopTimerAlarm]);

  const resumeFocusTimer = useCallback(() => {
    stopTimerAlarm();
    unlockAlarmAudio();
    setFocusTimer((prev) => ({ ...prev, running: true }));
  }, [stopTimerAlarm]);

  const resetFocusTimer = useCallback(
    (minutes?: number, mode?: FocusTimerState['mode'], label?: string) => {
      stopTimerAlarm();
      const isEnLang = resolvedLanguageRef.current === 'en';
      void clearLiveTimerDeviceNotification();
      setFocusTimer((prev) => {
        const nextMode = mode ?? prev.mode;
        const mins = Math.max(
          1,
          Math.min(240, minutes ?? (prev.totalSeconds ? Math.round(prev.totalSeconds / 60) : 25))
        );
        const total = mins * 60;
        return {
          ...prev,
          running: false,
          mode: nextMode,
          label:
            label ??
            (nextMode === 'break'
              ? isEnLang
                ? 'Short Break'
                : 'Istirahat Singkat'
              : prev.taskId
              ? prev.label
              : isEnLang
              ? 'Focus Session'
              : 'Sesi Fokus'),
          totalSeconds: total,
          secondsLeft: total,
        };
      });
    },
    [stopTimerAlarm]
  );

  const completeFocusNow = useCallback(() => {
    stopTimerAlarm();
    const curr = focusTimerRef.current;
    const elapsedMins = Math.max(1, Math.round((curr.totalSeconds - curr.secondsLeft) / 60));
    const isEnLang = resolvedLanguageRef.current === 'en';
    setFocusTimer((prev) => ({ ...prev, running: false, secondsLeft: prev.totalSeconds }));
    void clearLiveTimerDeviceNotification();
    if (timerSoundEnabledRef.current) {
      playTimerAlarmChime(2400);
    }
    const canPushDevice =
      deviceNotifEnabledRef.current && getDeviceNotificationPermission() === 'granted';
    if (canPushDevice) {
      void sendFocusCompleteDeviceNotification({
        label: curr.label,
        minutes: elapsedMins,
        mode: curr.mode,
        lang: resolvedLanguageRef.current,
      });
    }
    const notifEntry: NotificationHistoryItem = {
      id: generateId(),
      module: 'tasks',
      category: 'timer',
      title:
        curr.mode === 'break'
          ? isEnLang
            ? 'Break Time Finished!'
            : 'Waktu Istirahat Selesai!'
          : isEnLang
          ? 'Focus Session Complete!'
          : 'Sesi Fokus Selesai!',
      body: `${curr.label || (isEnLang ? 'Focus Session' : 'Sesi Fokus')} (${elapsedMins} ${isEnLang ? 'min' : 'menit'})`,
      createdAt: new Date().toISOString(),
      read: false,
      sentToDevice: canPushDevice,
    };
    if (curr.mode !== 'break') {
      const session: FocusSession = {
        id: generateId(),
        taskId: curr.taskId,
        label: curr.label || (isEnLang ? 'Focus Session' : 'Sesi Fokus'),
        durationMinutes: elapsedMins,
        date: getTodayISO(),
        createdAt: new Date().toISOString(),
      };
      updateData(
        (d) => ({
          ...d,
          focusSessions: [session, ...d.focusSessions],
          notifications: [notifEntry, ...(d.notifications || [])].slice(0, 50),
        }),
        {
          module: 'tasks',
          action: isEnLang ? `Focus ${elapsedMins}m` : `Fokus ${elapsedMins} mnt`,
          title: session.label,
          refId: session.id,
          refType: 'focus',
        }
      );
      showToast(
        isEnLang
          ? `${elapsedMins}-minute focus session saved.`
          : `Sesi fokus ${elapsedMins} menit disimpan.`
      );
    } else {
      updateData((d) => ({
        ...d,
        notifications: [notifEntry, ...(d.notifications || [])].slice(0, 50),
      }));
    }
  }, [updateData, showToast]);

  const replaceAllData = useCallback(
    (nextData: LifeSyncData) => {
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }
      latestDesiredDataRef.current = nextData;
      setData(nextData);
      if (!workspaceId) return;
      saveWorkspaceCache(workspaceId, nextData);
      syncChainRef.current = syncChainRef.current
        .catch(() => undefined)
        .then(async () => {
          const prevSnapshot = lastSyncedDataRef.current;
          setSyncingCloud(true);
          try {
            await replaceWorkspaceData(workspaceId, prevSnapshot, nextData);
            lastSyncedDataRef.current = nextData;
          } catch {
            showToast(
              getStoredUiLanguage() === 'en'
                ? 'Failed to save imported data.'
                : 'Gagal menyimpan data impor.',
              'error'
            );
          } finally {
            setSyncingCloud(false);
          }
        });
    },
    [workspaceId, showToast]
  );

  const resetAllData = useCallback(() => {
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
    const fresh = createEmptyData();
    latestDesiredDataRef.current = fresh;
    setData(fresh);
    if (!workspaceId) return;
    saveWorkspaceCache(workspaceId, fresh);
    syncChainRef.current = syncChainRef.current
      .catch(() => undefined)
      .then(async () => {
        setSyncingCloud(true);
        try {
          await clearWorkspaceData(workspaceId);
          lastSyncedDataRef.current = fresh;
        } catch {
          showToast(
            getStoredUiLanguage() === 'en' ? 'Failed to reset workspace data.' : 'Gagal mengatur ulang data.',
            'error'
          );
        } finally {
          setSyncingCloud(false);
        }
      });
  }, [workspaceId, showToast]);

  const requestConfirm = useCallback((options: ConfirmOptions) => setConfirmState(options), []);
  const closeConfirm = useCallback(() => setConfirmState(null), []);

  return (
    <LifeSyncContext.Provider
      value={{
        data,
        workspaceLoading,
        syncingCloud,
        activeModule,
        setActiveModule,
        updateData,
        replaceAllData,
        resetAllData,
        toasts,
        showToast,
        dismissToast,
        confirmState,
        requestConfirm,
        closeConfirm,
        quickCreate,
        setQuickCreate,
        commandOpen,
        setCommandOpen,
        weeklyReviewOpen,
        setWeeklyReviewOpen,
        resolvedTheme,
        resolvedLanguage,
        focusTimer,
        timerAlarmRinging,
        stopTimerAlarm,
        startFocusTimer,
        pauseFocusTimer,
        resumeFocusTimer,
        resetFocusTimer,
        completeFocusNow,
        recordNotification,
        markAllNotificationsRead,
        clearNotificationHistory,
        sendTestDeviceNotification,
      }}
    >
      {children}
    </LifeSyncContext.Provider>
  );
};

export function useLifeSync(): LifeSyncContextValue {
  const ctx = useContext(LifeSyncContext);
  if (!ctx) throw new Error('useLifeSync must be used within LifeSyncProvider');
  return ctx;
}
