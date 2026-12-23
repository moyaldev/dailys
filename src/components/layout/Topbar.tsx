import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  Search,
  Bell,
  BellRing,
  BookOpen,
  Cake,
  CheckCheck,
  Clock,
  HeartPulse,
  Sun,
  Moon,
  Menu,
  CheckSquare,
  CalendarDays,
  Repeat,
  Target,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { useLifeSync } from '../../context/LifeSyncContext';
import { ModuleId, NotificationCategory } from '../../types/lifesync';
import {
  addDaysISO,
  formatCurrency,
  formatRelativeTimeID,
  getBirthdayOccurrenceInfo,
  getTodayISO,
  isHabitDueOnDate,
  isTaskOverdue,
} from '../../utils/storage';
import { getNavLabel } from '../../utils/i18n';
import {
  getDeviceNotificationPermission,
  isDeviceNotificationSupported,
  requestDeviceNotificationPermission,
  unlockAlarmAudio,
} from '../../utils/deviceNotifications';
import { UserAvatar } from '../ui/UserAvatar';
import { DailystLogo } from '../ui/DailystLogo';

interface TopbarProps {
  onOpenMobileNav: () => void;
}

const CENTER_PILL_TABS: { id: ModuleId; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', icon: Sun },
  { id: 'tasks', icon: CheckSquare },
  { id: 'calendar', icon: CalendarDays },
  { id: 'notes', icon: BookOpen },
  { id: 'finance', icon: Wallet },
];

function getCategoryIcon(category: NotificationCategory) {
  switch (category) {
    case 'birthday':
      return Cake;
    case 'calendar':
      return CalendarDays;
    case 'task':
      return CheckSquare;
    case 'timer':
      return Timer;
    case 'habit':
      return Repeat;
    case 'finance':
      return Wallet;
    case 'goal':
      return Target;
    case 'note':
      return BookOpen;
    case 'health':
      return HeartPulse;
    default:
      return BellRing;
  }
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileNav }) => {
  const {
    data,
    updateData,
    activeModule,
    setActiveModule,
    setCommandOpen,
    focusTimer,
    timerAlarmRinging,
    stopTimerAlarm,
    resolvedLanguage,
    showToast,
    markAllNotificationsRead,
    clearNotificationHistory,
    sendTestDeviceNotification,
  } = useLifeSync();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'history' | 'active'>('history');
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getDeviceNotificationPermission()
  );
  const notifRef = useRef<HTMLDivElement>(null);
  const isEn = resolvedLanguage === 'en';

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const today = getTodayISO();

  const activeReminders = useMemo(() => {
    const list: { id: string; text: string; target: ModuleId; category: NotificationCategory }[] = [];
    const bdayInfo = getBirthdayOccurrenceInfo(data.settings.birthday, today);
    if (bdayInfo?.isToday) {
      list.push({
        id: 'birthday-today',
        text: isEn ? 'Today is your Birthday!' : 'Hari ini adalah Ulang Tahunmu!',
        target: 'calendar',
        category: 'birthday',
      });
    } else if (bdayInfo && bdayInfo.daysUntil <= 3) {
      list.push({
        id: 'birthday-soon',
        text: isEn
          ? `Birthday in ${bdayInfo.daysUntil} day(s)`
          : `Ulang tahun ${bdayInfo.daysUntil} hari lagi`,
        target: 'calendar',
        category: 'birthday',
      });
    }

    const impToday = data.personal.importantDates.filter((d) =>
      d.recurringYearly ? d.date.slice(5) === today.slice(5) : d.date === today
    );
    impToday.forEach((d) => {
      list.push({
        id: `imp-${d.id}`,
        text: isEn ? `Important today: ${d.title}` : `Tanggal penting hari ini: ${d.title}`,
        target: 'calendar',
        category: 'calendar',
      });
    });

    const todayEvents = data.events.filter((e) => e.date === today).length;
    if (todayEvents > 0) {
      list.push({
        id: 'events',
        text: isEn ? `${todayEvents} calendar events today` : `${todayEvents} acara kalender hari ini`,
        target: 'calendar',
        category: 'calendar',
      });
    }

    const overdueCount = data.tasks.filter((t) => isTaskOverdue(t, today)).length;
    if (overdueCount > 0) {
      list.push({
        id: 'overdue',
        text: isEn ? `${overdueCount} overdue tasks` : `${overdueCount} tugas melewati tenggat`,
        target: 'tasks',
        category: 'task',
      });
    }

    const todayTasks = data.tasks.filter((t) => t.deadlineDate === today && t.status !== 'selesai').length;
    if (todayTasks > 0) {
      list.push({
        id: 'today-tasks',
        text: isEn ? `${todayTasks} tasks due today` : `${todayTasks} tugas dijadwalkan hari ini`,
        target: 'tasks',
        category: 'task',
      });
    }

    const pendingHabits = data.habits.filter(
      (h) => isHabitDueOnDate(h, today) && !h.completedDates.includes(today)
    ).length;
    if (pendingHabits > 0) {
      list.push({
        id: 'pending-habits',
        text: isEn ? `${pendingHabits} habits remaining today` : `${pendingHabits} kebiasaan belum selesai hari ini`,
        target: 'habits',
        category: 'habit',
      });
    }

    const soonDate = addDaysISO(today, 2);
    const dueSubs = data.finance.subscriptions.filter(
      (s) => s.status === 'aktif' && s.nextDate && s.nextDate >= today && s.nextDate <= soonDate
    );
    if (dueSubs.length > 0) {
      list.push({
        id: 'due-subs',
        text: isEn
          ? `${dueSubs.length} recurring bill(s) due soon (${formatCurrency(dueSubs[0].amount)})`
          : `${dueSubs.length} tagihan rutin segera jatuh tempo (${formatCurrency(dueSubs[0].amount)})`,
        target: 'finance',
        category: 'finance',
      });
    }

    const unpaidDebts = data.finance.debts.filter((d) => !d.isPaid).length;
    if (unpaidDebts > 0) {
      list.push({
        id: 'debts',
        text: isEn ? `${unpaidDebts} unpaid debt/loan records` : `${unpaidDebts} catatan utang/piutang belum lunas`,
        target: 'finance',
        category: 'finance',
      });
    }

    const dueGoals = data.goals.filter((g) => g.status === 'aktif' && g.targetDate === today).length;
    if (dueGoals > 0) {
      list.push({
        id: 'due-goals',
        text: isEn ? `${dueGoals} goal target(s) today` : `${dueGoals} target tujuan hari ini`,
        target: 'goals',
        category: 'goal',
      });
    }

    return list;
  }, [data, today, isEn]);

  const notificationHistory = data.notifications || [];
  const unreadCount = useMemo(
    () => notificationHistory.filter((n) => !n.read).length,
    [notificationHistory]
  );

  const toggleTheme = () => {
    const nextTheme = data.settings.theme === 'dark' ? 'light' : 'dark';
    updateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, theme: nextTheme },
    }));
  };

  const handleEnableOrTestDeviceNotification = async () => {
    unlockAlarmAudio();
    if (!isDeviceNotificationSupported()) {
      setNotifPerm('unsupported');
      showToast(
        isEn ? 'Device notifications are not supported by this browser.' : 'Browser ini belum mendukung notifikasi perangkat.',
        'error'
      );
      return;
    }
    const perm = await requestDeviceNotificationPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      updateData((prev) => ({
        ...prev,
        settings: { ...prev.settings, deviceNotifications: true },
      }));
      await sendTestDeviceNotification();
      showToast(isEn ? 'Device notification connected & test alert sent.' : 'Notifikasi perangkat aktif & pesan uji dikirim.');
    } else {
      showToast(
        isEn
          ? 'Notification permission blocked. Allow notifications in browser settings.'
          : 'Izin notifikasi ditolak. Aktifkan izin notifikasi pada pengaturan browser.',
        'error'
      );
    }
  };

  const handleToggleTimerSound = () => {
    unlockAlarmAudio();
    const next = data.settings.timerSound === false;
    updateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, timerSound: next },
    }));
    showToast(
      next
        ? isEn
          ? 'Timer alarm sound enabled.'
          : 'Suara alarm timer diaktifkan.'
        : isEn
        ? 'Timer alarm sound muted.'
        : 'Suara alarm timer dimatikan.',
      'info'
    );
  };

  const userName = data.settings.userName || 'Dailyst';

  const fmtSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <header className="sticky top-0 z-20 px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3 bg-white/62 dark:bg-[#0E1122]/72 backdrop-blur-xl border-b border-white/70 dark:border-white/10">
      <div className="max-w-[1380px] mx-auto flex items-center justify-between gap-2 sm:gap-4">
        {/* Left Zone: Mobile Menu + Brand Logo & Wordmark */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="lg:hidden w-9 h-9 rounded-full editorial-secondary flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all"
            aria-label="Menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('dashboard')}
            className="flex items-center min-w-0 cursor-pointer active:scale-95 transition-transform shrink-0"
            title={isEn ? 'Dailyst — Home' : 'Dailyst — Beranda'}
          >
            <DailystLogo markClassName="w-7 h-7 sm:w-8 sm:h-8" textClassName="text-sm sm:text-base" tone="badge" />
          </button>
        </div>

        {/* Center Zone: Floating Cloud Glass Pill Navigation */}
        <nav
          aria-label={isEn ? 'Quick Navigation' : 'Menu Cepat Utama'}
          className="hidden lg:flex items-center gap-0.5 lg:gap-1 p-1 rounded-full bg-white/85 dark:bg-[#161B31]/85 backdrop-blur-xl border border-white/95 dark:border-white/10 shadow-[0_8px_24px_-10px_rgba(74,84,160,0.18)]"
        >
          {CENTER_PILL_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeModule === tab.id;
            const tabLabel = getNavLabel(tab.id, resolvedLanguage).shortLabel;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveModule(tab.id)}
                className={`inline-flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer active:scale-95 ${
                  active
                    ? 'tab-pill-active'
                    : 'text-[#4B5174] dark:text-[#BFC4E2] hover:text-[#14162D] dark:hover:text-[#F0F2FF] hover:bg-[#F1F3FF] dark:hover:bg-[#212645]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tabLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Zone: Live Focus Timer + Circular Utility Icons + User Profile Pill */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {focusTimer.running && (
            <button
              type="button"
              onClick={() => setActiveModule('tasks')}
              className={`hidden xl:inline-flex items-center gap-2 px-3.5 h-9 rounded-full text-xs font-mono font-semibold tabular-nums whitespace-nowrap cursor-pointer active:scale-95 transition-all ${
                focusTimer.mode === 'break' ? 'btn-restore' : 'btn-focus'
              }`}
              title={isEn ? 'Open Focus Timer' : 'Buka Timer Fokus'}
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span>{fmtSec(focusTimer.secondsLeft)}</span>
            </button>
          )}

          {timerAlarmRinging && (
            <button
              type="button"
              onClick={stopTimerAlarm}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full btn-danger flex items-center justify-center animate-pulse active:scale-90 cursor-pointer shrink-0"
              aria-label={isEn ? 'Mute alarm' : 'Matikan suara'}
              title={isEn ? 'Mute alarm' : 'Matikan suara'}
            >
              <VolumeX className="w-4 h-4" />
            </button>
          )}

          {/* Notifications Circular Button */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifPerm(getDeviceNotificationPermission());
                setNotifOpen((o) => !o);
              }}
              className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full editorial-secondary flex items-center justify-center active:scale-95 cursor-pointer transition-all"
              aria-label={isEn ? 'Notifications & History' : 'Notifikasi & Riwayat'}
              title={isEn ? 'Notifications & History' : 'Notifikasi & Riwayat'}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E24A72] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums shadow-xs">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="fixed inset-x-4 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2.5 sm:w-96 max-w-[calc(100vw-2rem)] bg-white/96 dark:bg-[#171A2F]/96 backdrop-blur-xl border border-[#DCE1F7] dark:border-[#2B3152] rounded-[24px] shadow-[0_20px_44px_-12px_rgba(74,84,160,0.28)] overflow-hidden z-50 module-enter">
                {/* Header */}
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#E7EBFA] dark:border-[#293052] bg-[#F5F7FF] dark:bg-[#1D223B] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                      {isEn ? 'Notifications' : 'Notifikasi'}
                    </span>
                    {unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#FFEBF1] dark:bg-[#341825] text-[10px] font-mono font-bold text-[#A62B50] dark:text-[#F69AB6] tabular-nums">
                        {unreadCount} {isEn ? 'new' : 'baru'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="w-7 h-7 rounded-full hover:bg-[#ECEFFF] dark:hover:bg-white/10 flex items-center justify-center text-[#7C82A6] dark:text-[#98A0C4] cursor-pointer shrink-0"
                    aria-label={isEn ? 'Close notifications' : 'Tutup notifikasi'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 2-Tab Switcher: History vs Today */}
                <div className="px-4 sm:px-5 py-3 border-b border-[#E7EBFA] dark:border-[#293052] flex items-center justify-between gap-2 bg-white/80 dark:bg-[#171A2F]">
                  <div className="flex items-center gap-1 bg-[#F1F3FF] dark:bg-[#1F2442] p-1 rounded-full">
                    <button
                      type="button"
                      onClick={() => setNotifTab('history')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                        notifTab === 'history'
                          ? 'bg-white dark:bg-[#2B3156] text-[#14162D] dark:text-[#F0F2FF] shadow-2xs'
                          : 'text-[#7C82A6] dark:text-[#98A0C4]'
                      }`}
                    >
                      {isEn ? 'History' : 'Riwayat'} ({notificationHistory.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifTab('active')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                        notifTab === 'active'
                          ? 'bg-white dark:bg-[#2B3156] text-[#14162D] dark:text-[#F0F2FF] shadow-2xs'
                          : 'text-[#7C82A6] dark:text-[#98A0C4]'
                      }`}
                    >
                      {isEn ? 'Today' : 'Hari Ini'} ({activeReminders.length})
                    </button>
                  </div>

                  {notifTab === 'history' && notificationHistory.length > 0 && (
                    <div className="flex items-center gap-1">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="p-1.5 rounded-full text-[#6D64EC] dark:text-[#9D96FC] hover:bg-[#ECEBFF] dark:hover:bg-[#23264A] cursor-pointer"
                          title={isEn ? 'Mark all as read' : 'Tandai semua dibaca'}
                          aria-label={isEn ? 'Mark all as read' : 'Tandai semua dibaca'}
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={clearNotificationHistory}
                        className="p-1.5 rounded-full text-[#7C82A6] hover:text-[#E24A72] hover:bg-[#FFEBF1] dark:hover:bg-[#341825] cursor-pointer"
                        title={isEn ? 'Clear history' : 'Hapus riwayat'}
                        aria-label={isEn ? 'Clear history' : 'Hapus riwayat'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Body List */}
                <div className="max-h-64 overflow-y-auto divide-y divide-[#E7EBFA] dark:divide-[#293052]">
                  {notifTab === 'history' ? (
                    notificationHistory.length === 0 ? (
                      <div className="px-4 py-6 text-center space-y-1">
                        <Clock className="w-5 h-5 mx-auto text-[#7C82A6] opacity-70" />
                        <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
                          {isEn ? 'No notifications yet.' : 'Belum ada notifikasi.'}
                        </p>
                      </div>
                    ) : (
                      notificationHistory.map((item) => {
                        const Icon = getCategoryIcon(item.category);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setActiveModule(item.module);
                              if (!item.read) {
                                updateData((prev) => ({
                                  ...prev,
                                  notifications: (prev.notifications || []).map((n) =>
                                    n.id === item.id ? { ...n, read: true } : n
                                  ),
                                }));
                              }
                              setNotifOpen(false);
                            }}
                            className={`w-full px-4 sm:px-5 py-3 text-left hover:bg-[#F3F5FF] dark:hover:bg-[#1F2442] flex items-start gap-3 cursor-pointer transition-colors ${
                              !item.read ? 'bg-[#F4F3FF] dark:bg-[#1C1E3B]' : ''
                            }`}
                          >
                            <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#ECEBFF] to-[#E2F3FF] dark:from-[#26284F] dark:to-[#1C2D4A] text-[#6D64EC] dark:text-[#A5A1FA] flex items-center justify-center shrink-0 mt-0.5">
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                                  {item.title}
                                </p>
                                {!item.read && (
                                  <span className="w-2 h-2 rounded-full bg-[#746DF0] dark:bg-[#9D96FC] shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-[#4B5174] dark:text-[#BFC4E2] line-clamp-2 mt-0.5">
                                {item.body}
                              </p>
                              <div className="flex items-center gap-2 mt-1 text-[10px] text-[#7C82A6] dark:text-[#858CB2]">
                                <span className="font-mono tabular-nums">
                                  {formatRelativeTimeID(item.createdAt, resolvedLanguage)}
                                </span>
                                {item.sentToDevice && (
                                  <span className="text-[#4D45C7] dark:text-[#9D96FC] font-semibold">
                                    · {isEn ? 'Sent to device' : 'Terkirim ke perangkat'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )
                  ) : activeReminders.length === 0 ? (
                    <p className="px-4 py-6 text-xs text-center text-[#7C82A6] dark:text-[#858CB2]">
                      {isEn ? 'No active reminders for today.' : 'Tidak ada pengingat aktif hari ini.'}
                    </p>
                  ) : (
                    activeReminders.map((n) => {
                      const Icon = getCategoryIcon(n.category);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setActiveModule(n.target);
                            setNotifOpen(false);
                          }}
                          className="w-full px-4 sm:px-5 py-3 text-left text-xs text-[#14162D] dark:text-[#F0F2FF] hover:bg-[#F3F5FF] dark:hover:bg-[#1F2442] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#ECEBFF] to-[#E2F3FF] dark:from-[#26284F] dark:to-[#1C2D4A] text-[#6D64EC] dark:text-[#A5A1FA] flex items-center justify-center shrink-0">
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <span className="min-w-0 leading-relaxed">{n.text}</span>
                          </span>
                          <span className="text-[11px] font-semibold text-[#6D64EC] dark:text-[#9D96FC] shrink-0">
                            {isEn ? 'Open' : 'Buka'} &rarr;
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Device Notification & Sound Bridge */}
                <div className="px-4 sm:px-5 py-3.5 border-t border-[#E7EBFA] dark:border-[#293052] bg-[#F6F8FF] dark:bg-[#14182D] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#4B5174] dark:text-[#BFC4E2]">
                      {isEn ? 'Device Notifications' : 'Notifikasi Perangkat'}
                    </span>
                    <span
                      className={`font-semibold ${
                        notifPerm === 'granted' && data.settings.deviceNotifications !== false
                          ? 'text-[#0D7267] dark:text-[#6DE2D5]'
                          : notifPerm === 'denied'
                          ? 'text-[#E24A72] dark:text-[#F69AB6]'
                          : 'text-[#7C82A6] dark:text-[#858CB2]'
                      }`}
                    >
                      {notifPerm === 'unsupported'
                        ? isEn
                          ? 'Unsupported'
                          : 'Tidak didukung'
                        : notifPerm === 'denied'
                        ? isEn
                          ? 'Blocked'
                          : 'Diblokir'
                        : notifPerm === 'granted' && data.settings.deviceNotifications !== false
                        ? isEn
                          ? 'Connected'
                          : 'Tersambung'
                        : isEn
                        ? 'Not active'
                        : 'Belum aktif'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleEnableOrTestDeviceNotification()}
                      className="editorial-btn btn-restore-soft flex-1 min-w-[140px] px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      <BellRing className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {notifPerm === 'granted'
                          ? isEn
                            ? 'Send Test Alert'
                            : 'Kirim Uji Notifikasi'
                          : isEn
                          ? 'Connect to Device'
                          : 'Sambungkan ke Perangkat'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleTimerSound}
                      className={`editorial-btn w-8 h-8 p-0 shrink-0 cursor-pointer ${
                        data.settings.timerSound !== false ? 'btn-income-soft' : 'editorial-secondary'
                      }`}
                      title={
                        data.settings.timerSound !== false
                          ? isEn
                            ? 'Sound On'
                            : 'Suara Aktif'
                          : isEn
                          ? 'Muted'
                          : 'Senyap'
                      }
                      aria-label={isEn ? 'Toggle timer alarm sound' : 'Suara alarm timer'}
                    >
                      {data.settings.timerSound !== false ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Search Circular Button */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full editorial-secondary flex items-center justify-center active:scale-95 cursor-pointer transition-all"
            aria-label={isEn ? 'Quick search (Ctrl+K)' : 'Cari cepat (Ctrl+K)'}
            title={isEn ? 'Quick search (Ctrl+K)' : 'Cari cepat (Ctrl+K)'}
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Theme Toggle Circular Button */}
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full editorial-secondary flex items-center justify-center active:scale-95 cursor-pointer transition-all"
            aria-label={
              data.settings.theme === 'dark'
                ? isEn
                  ? 'Enable Light Mode'
                  : 'Aktifkan Mode Terang'
                : isEn
                ? 'Enable Dark Mode'
                : 'Aktifkan Mode Gelap'
            }
            title={
              data.settings.theme === 'dark'
                ? isEn
                  ? 'Light Mode'
                  : 'Mode Terang'
                : isEn
                ? 'Dark Mode'
                : 'Mode Gelap'
            }
          >
            {data.settings.theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#F59E0B]" />
            ) : (
              <Moon className="w-4 h-4 text-[#6D64EC]" />
            )}
          </button>

          {/* User Profile Pill Button */}
          <button
            type="button"
            onClick={() => setActiveModule('settings')}
            className="inline-flex items-center gap-2 pl-1 pr-1 sm:pr-3.5 py-1 rounded-full bg-white/88 dark:bg-[#191E36]/90 border border-[#DCE1F7] dark:border-[#2E355A] shadow-2xs hover:border-[#746DF0] dark:hover:border-[#9C96FB] hover:shadow-xs active:scale-95 transition-all cursor-pointer shrink-0"
            title={isEn ? `Profile Settings (${userName})` : `Pengaturan Profil (${userName})`}
            aria-label={isEn ? `Profile ${userName}` : `Profil ${userName}`}
          >
            <UserAvatar settings={data.settings} sizeClass="w-7 h-7 sm:w-8 sm:h-8" textClass="text-[11px]" />
            <span className="hidden sm:inline text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] max-w-[110px] truncate">
              {userName}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};

