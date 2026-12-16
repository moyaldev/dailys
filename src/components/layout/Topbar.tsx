import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  Search,
  Bell,
  BellRing,
  Cake,
  CheckCheck,
  Clock,
  Sun,
  Moon,
  Menu,
  LayoutDashboard,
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
import { LifeSyncMark } from '../ui/LifeSyncLogo';

interface TopbarProps {
  onOpenMobileNav: () => void;
}

const CENTER_PILL_TABS: { id: ModuleId; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'tasks', icon: CheckSquare },
  { id: 'calendar', icon: CalendarDays },
  { id: 'habits', icon: Repeat },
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

  const currentTitle = getNavLabel(activeModule, resolvedLanguage).label;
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

  const userName = data.settings.userName || 'LifeSync';

  const fmtSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <header className="sticky top-0 z-20 px-4 sm:px-7 lg:px-10 pt-3 sm:pt-4 pb-2.5 sm:pb-3.5 bg-[#F4F8F5]/86 dark:bg-[#0E1412]/86 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2 sm:gap-3">
        {/* Left Zone: Mobile Menu + Title */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="lg:hidden w-9 h-9 rounded-full editorial-secondary flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-all shadow-xs"
            aria-label="Menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('dashboard')}
            className="xl:hidden flex items-center gap-2 min-w-0 pl-0.5 cursor-pointer active:scale-95 transition-transform"
            title={isEn ? 'LifeSync — Today' : 'LifeSync — Hari Ini'}
          >
            <LifeSyncMark className="w-7 h-7 shrink-0" tone="badge" />
            <h1 className="font-display text-sm sm:text-lg font-bold text-[#13201B] dark:text-[#EEF4F0] truncate">
              {currentTitle}
            </h1>
          </button>
        </div>

        {/* Center Zone: Floating Pill Navigation */}
        <nav
          aria-label={isEn ? 'Quick Navigation' : 'Menu Cepat Utama'}
          className="hidden xl:flex items-center gap-1 p-1.5 rounded-full bg-white/95 dark:bg-[#151D1A]/95 border border-[#D8E4DC] dark:border-[#273630] shadow-[0_6px_20px_-10px_rgba(19,64,48,0.14)]"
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
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer active:scale-95 ${
                  active
                    ? 'tab-pill-active'
                    : 'text-[#3E5249] dark:text-[#BDCCC4] hover:text-[#13201B] dark:hover:text-[#EEF4F0] hover:bg-[#EDF4EF] dark:hover:bg-[#1C2723]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tabLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Zone: Live Focus Timer + Circular Utility Icons + User Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {focusTimer.running && (
            <button
              type="button"
              onClick={() => setActiveModule('tasks')}
              className={`hidden sm:inline-flex items-center gap-2 px-3.5 h-9 sm:h-10 rounded-full text-xs font-mono font-semibold tabular-nums whitespace-nowrap cursor-pointer active:scale-95 transition-all ${
                focusTimer.mode === 'break' ? 'btn-restore' : 'btn-focus'
              }`}
              title={isEn ? 'Open Focus Timer' : 'Buka Timer Fokus'}
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span>{fmtSec(focusTimer.secondsLeft)}</span>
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
              className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full editorial-secondary flex items-center justify-center active:scale-95 cursor-pointer transition-all shadow-xs"
              aria-label={isEn ? 'Notifications & History' : 'Notifikasi & Riwayat'}
              title={isEn ? 'Notifications & History' : 'Notifikasi & Riwayat'}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#C93B4B] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums shadow-xs">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="fixed inset-x-4 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2.5 sm:w-96 max-w-[calc(100vw-2rem)] bg-white dark:bg-[#171B19] border border-[#DDE2DC] dark:border-[#29312D] rounded-[22px] shadow-[0_18px_40px_-12px_rgba(22,26,24,0.22)] overflow-hidden z-50 module-enter">
                {/* Header */}
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#DDE2DC] dark:border-[#29312D] bg-[#F5F7F5] dark:bg-[#1C211F] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-[#161A18] dark:text-[#EEF1EF] truncate">
                      {isEn ? 'Notifications' : 'Notifikasi'}
                    </span>
                    {unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#FDE0DF] dark:bg-[#321B1C] text-[10px] font-mono font-bold text-[#9F1239] dark:text-[#F39AA4] tabular-nums">
                        {unreadCount} {isEn ? 'new' : 'baru'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="w-7 h-7 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center text-[#707872] dark:text-[#98ABA2] cursor-pointer shrink-0"
                    aria-label={isEn ? 'Close notifications' : 'Tutup notifikasi'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 2-Tab Switcher: History vs Today */}
                <div className="px-4 sm:px-5 py-3 border-b border-[#DDE2DC] dark:border-[#29312D] flex items-center justify-between gap-2 bg-white dark:bg-[#171B19]">
                  <div className="flex items-center gap-1 bg-[#EFF3F0] dark:bg-[#1E2421] p-1 rounded-full">
                    <button
                      type="button"
                      onClick={() => setNotifTab('history')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                        notifTab === 'history'
                          ? 'bg-white dark:bg-[#27312C] text-[#13201B] dark:text-[#EEF4F0] shadow-2xs'
                          : 'text-[#62756C] dark:text-[#98ABA2]'
                      }`}
                    >
                      {isEn ? 'History' : 'Riwayat'} ({notificationHistory.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifTab('active')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                        notifTab === 'active'
                          ? 'bg-white dark:bg-[#27312C] text-[#13201B] dark:text-[#EEF4F0] shadow-2xs'
                          : 'text-[#62756C] dark:text-[#98ABA2]'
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
                          className="p-1.5 rounded-full text-[#1B7A56] dark:text-[#6EC29B] hover:bg-[#E9F2EC] dark:hover:bg-[#1C2A23] cursor-pointer"
                          title={isEn ? 'Mark all as read' : 'Tandai semua dibaca'}
                          aria-label={isEn ? 'Mark all as read' : 'Tandai semua dibaca'}
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={clearNotificationHistory}
                        className="p-1.5 rounded-full text-[#707872] hover:text-[#C93B4B] hover:bg-[#FDE0DF]/60 dark:hover:bg-[#321B1C] cursor-pointer"
                        title={isEn ? 'Clear history' : 'Hapus riwayat'}
                        aria-label={isEn ? 'Clear history' : 'Hapus riwayat'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Body List */}
                <div className="max-h-64 overflow-y-auto divide-y divide-[#DDE2DC] dark:divide-[#29312D]">
                  {notifTab === 'history' ? (
                    notificationHistory.length === 0 ? (
                      <div className="px-4 py-6 text-center space-y-1">
                        <Clock className="w-5 h-5 mx-auto text-[#8A948D] opacity-70" />
                        <p className="text-xs text-[#707872] dark:text-[#8B958F]">
                          {isEn
                            ? 'No notification history yet. Alerts across all features will appear here.'
                            : 'Belum ada riwayat notifikasi. Pengingat dari seluruh fitur akan tersimpan di sini.'}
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
                            className={`w-full px-4 sm:px-5 py-3 text-left hover:bg-[#EFF2EF] dark:hover:bg-[#1E2421] flex items-start gap-3 cursor-pointer transition-colors ${
                              !item.read ? 'bg-[#F4FAF6] dark:bg-[#15221C]' : ''
                            }`}
                          >
                            <span className="w-7 h-7 rounded-full bg-[#E9F2EC] dark:bg-[#1E3328] text-[#276749] dark:text-[#6EC29B] flex items-center justify-center shrink-0 mt-0.5">
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-[#161A18] dark:text-[#EEF1EF] truncate">
                                  {item.title}
                                </p>
                                {!item.read && (
                                  <span className="w-2 h-2 rounded-full bg-[#1B7A56] dark:bg-[#5AC89C] shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-[#4B534E] dark:text-[#BFC7C2] line-clamp-2 mt-0.5">
                                {item.body}
                              </p>
                              <div className="flex items-center gap-2 mt-1 text-[10px] text-[#707872] dark:text-[#8B958F]">
                                <span className="font-mono tabular-nums">
                                  {formatRelativeTimeID(item.createdAt, resolvedLanguage)}
                                </span>
                                {item.sentToDevice && (
                                  <span className="text-[#1B7A56] dark:text-[#5AC89C] font-semibold">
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
                    <p className="px-4 py-6 text-xs text-center text-[#707872] dark:text-[#8B958F]">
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
                          className="w-full px-4 sm:px-5 py-3 text-left text-xs text-[#161A18] dark:text-[#EEF1EF] hover:bg-[#EFF2EF] dark:hover:bg-[#1E2421] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-full bg-[#E9F2EC] dark:bg-[#1E3328] text-[#276749] dark:text-[#6EC29B] flex items-center justify-center shrink-0">
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <span className="min-w-0 leading-relaxed">{n.text}</span>
                          </span>
                          <span className="text-[11px] font-semibold text-[#276749] dark:text-[#6EC29B] shrink-0">
                            {isEn ? 'Open' : 'Buka'} &rarr;
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Device Notification & Sound Bridge */}
                <div className="px-4 sm:px-5 py-3.5 border-t border-[#DDE2DC] dark:border-[#29312D] bg-[#F7FAF8] dark:bg-[#141C19] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#3E5249] dark:text-[#BDCCC4]">
                      {isEn ? 'Device Notifications' : 'Notifikasi Perangkat'}
                    </span>
                    <span
                      className={`font-semibold ${
                        notifPerm === 'granted' && data.settings.deviceNotifications !== false
                          ? 'text-[#1B7A56] dark:text-[#5AC89C]'
                          : notifPerm === 'denied'
                          ? 'text-[#C93B4B] dark:text-[#F09EA7]'
                          : 'text-[#62756C] dark:text-[#8B958F]'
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
                      className={`editorial-btn px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                        data.settings.timerSound !== false ? 'btn-income-soft' : 'editorial-secondary'
                      }`}
                      title={isEn ? 'Toggle timer alarm sound' : 'Suara alarm timer'}
                    >
                      {data.settings.timerSound !== false ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                      <span>{data.settings.timerSound !== false ? (isEn ? 'Sound On' : 'Suara Aktif') : isEn ? 'Muted' : 'Senyap'}</span>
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
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full editorial-secondary flex items-center justify-center active:scale-95 cursor-pointer transition-all shadow-xs"
            aria-label={isEn ? 'Quick search (Ctrl+K)' : 'Cari cepat (Ctrl+K)'}
            title={isEn ? 'Quick search (Ctrl+K)' : 'Cari cepat (Ctrl+K)'}
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Theme Toggle Circular Button */}
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full editorial-secondary flex items-center justify-center active:scale-95 cursor-pointer transition-all shadow-xs"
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
              <Moon className="w-4 h-4 text-[#2563EB]" />
            )}
          </button>

          {/* User Avatar Circle / Profile Button */}
          <button
            type="button"
            onClick={() => setActiveModule('settings')}
            className="rounded-full border-2 border-white dark:border-[#29312D] ring-1 ring-[#C5CDC4] dark:ring-[#39443F] shadow-xs hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
            title={isEn ? `Profile Settings (${userName})` : `Pengaturan Profil (${userName})`}
            aria-label={isEn ? `Profile ${userName}` : `Profil ${userName}`}
          >
            <UserAvatar settings={data.settings} sizeClass="w-9 h-9 sm:w-10 sm:h-10" textClass="text-xs" />
          </button>
        </div>
      </div>
    </header>
  );
};

