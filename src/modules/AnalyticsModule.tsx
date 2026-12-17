import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  Clock,
  Flame,
  PiggyBank,
  Smile,
  Target,
  Wallet,
} from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { SimpleBarChart, SimpleDonutChart } from '../components/ui/Charts';
import { Modal } from '../components/ui/Modal';
import {
  addDaysISO,
  calculateHabitCompletionRate,
  calculateHabitStreak,
  formatCurrency,
  formatDate,
  getTodayISO,
} from '../utils/storage';
import {
  buildSuppressedActivityLookup,
  collectActivitiesForDate,
  isRecordActivitySuppressed,
  SyncedActivityItem,
  translateStoredCategory,
} from '../utils/activitySync';
import { ModuleId, TaskStatus } from '../types/lifesync';

type AnalyticsDrilldown =
  | { kind: 'weekly'; index: number; label: string; start: string; end: string }
  | { kind: 'finance'; index: number; label: string; monthKey: string }
  | { kind: 'taskStatus'; index: number; label: string; status: TaskStatus }
  | { kind: 'activityDay'; index: number; dateISO: string };

export const AnalyticsModule: React.FC = () => {
  const { data, setActiveModule, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const today = getTodayISO();
  const [drilldown, setDrilldown] = useState<AnalyticsDrilldown | null>(null);

  const metrics = useMemo(() => {
    const totalTasks = data.tasks.length;
    const doneTasks = data.tasks.filter((t) => t.status === 'selesai').length;
    const taskRate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

    const avgHabitRate =
      data.habits.length > 0
        ? Math.round(
            data.habits.reduce((a, h) => a + calculateHabitCompletionRate(h, 30), 0) / data.habits.length
          )
        : 0;
    const bestStreak = data.habits.reduce((max, h) => Math.max(max, calculateHabitStreak(h)), 0);

    const avgGoalProgress =
      data.goals.length > 0
        ? Math.round(data.goals.reduce((a, g) => a + g.progress, 0) / data.goals.length)
        : 0;

    const totalFocusMinutes = data.focusSessions.reduce((a, s) => a + s.durationMinutes, 0);

    const avgMood =
      data.wellness.length > 0
        ? (data.wellness.reduce((a, w) => a + w.mood, 0) / data.wellness.length).toFixed(1)
        : '—';

    const totalIncome = data.finance.transactions
      .filter((t) => t.type === 'pemasukan')
      .reduce((a, t) => a + t.amount, 0);
    const totalExpense = data.finance.transactions
      .filter((t) => t.type === 'pengeluaran')
      .reduce((a, t) => a + t.amount, 0);

    const totalSavingsSaved = data.finance.savingsGoals.reduce((a, s) => a + s.savedAmount, 0);
    const totalSavingsTarget = data.finance.savingsGoals.reduce((a, s) => a + s.targetAmount, 0);
    const savingsRate =
      totalSavingsTarget > 0 ? Math.min(100, Math.round((totalSavingsSaved / totalSavingsTarget) * 100)) : 0;

    return {
      totalTasks,
      doneTasks,
      taskRate,
      avgHabitRate,
      bestStreak,
      avgGoalProgress,
      totalFocusMinutes,
      avgMood,
      totalIncome,
      totalExpense,
      totalSavingsSaved,
      savingsRate,
    };
  }, [data]);

  const weeklyMeta = useMemo(() => {
    const list: { label: string; start: string; end: string }[] = [];
    for (let w = 3; w >= 0; w--) {
      const start = addDaysISO(today, -(w * 7 + 6));
      const end = addDaysISO(today, -(w * 7));
      list.push({
        label: w === 0 ? (isEn ? 'This Week' : 'Minggu Ini') : isEn ? `${w} Wks Ago` : `${w} Mgg Lalu`,
        start,
        end,
      });
    }
    return list;
  }, [today, isEn]);

  const suppressedLookup = useMemo(() => buildSuppressedActivityLookup(data), [data]);

  const weeklyProductivity = useMemo(() => {
    return weeklyMeta.map(({ label, start, end }) => {
      const tasksDone = data.tasks.filter(
        (t) =>
          t.status === 'selesai' &&
          t.completedAt &&
          t.completedAt.slice(0, 10) >= start &&
          t.completedAt.slice(0, 10) <= end &&
          !isRecordActivitySuppressed(suppressedLookup, 'task', t.id, t.completedAt.slice(0, 10)) &&
          !isRecordActivitySuppressed(suppressedLookup, 'task-done', t.id, t.completedAt.slice(0, 10))
      ).length;
      const habitsDone = data.habits.reduce(
        (acc, h) =>
          acc +
          h.completedDates.filter(
            (d) =>
              d >= start &&
              d <= end &&
              !isRecordActivitySuppressed(suppressedLookup, 'habit', h.id, d)
          ).length,
        0
      );
      const focusHrs =
        Math.round(
          (data.focusSessions
            .filter(
              (s) =>
                s.date >= start &&
                s.date <= end &&
                !isRecordActivitySuppressed(suppressedLookup, 'focus', s.id, s.date)
            )
            .reduce((a, s) => a + s.durationMinutes, 0) /
            60) *
            10
        ) / 10;

      return {
        label,
        fullLabel: `${label} (${formatDate(start, data.settings.dateFormat, resolvedLanguage)} – ${formatDate(end, data.settings.dateFormat, resolvedLanguage)})`,
        values: [
          { name: isEn ? 'Tasks' : 'Tugas', value: tasksDone, color: '#746DF0' },
          { name: isEn ? 'Habits' : 'Kebiasaan', value: habitsDone, color: '#4FB4D6' },
          { name: isEn ? 'Focus Hrs' : 'Jam Fokus', value: focusHrs, color: '#3B9EE8' },
        ],
      };
    });
  }, [weeklyMeta, data.tasks, data.habits, data.focusSessions, data.settings.dateFormat, suppressedLookup, isEn, resolvedLanguage]);

  const monthlyMeta = useMemo(() => {
    const now = new Date();
    const list: { label: string; fullLabel: string; monthKey: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString(isEn ? 'en-US' : 'id-ID', { month: 'short' });
      const fullLabel = dt.toLocaleDateString(isEn ? 'en-US' : 'id-ID', { month: 'long', year: 'numeric' });
      list.push({ label, fullLabel, monthKey });
    }
    return list;
  }, [isEn]);

  const monthlyFinance = useMemo(() => {
    return monthlyMeta.map(({ label, fullLabel, monthKey }) => {
      const inc = data.finance.transactions
        .filter((t) => t.type === 'pemasukan' && t.date.startsWith(monthKey))
        .reduce((a, t) => a + t.amount, 0);
      const exp = data.finance.transactions
        .filter((t) => t.type === 'pengeluaran' && t.date.startsWith(monthKey))
        .reduce((a, t) => a + t.amount, 0);
      return {
        label,
        fullLabel,
        values: [
          { name: isEn ? 'Income' : 'Pemasukan', value: inc, color: '#0D9D8E' },
          { name: isEn ? 'Expense' : 'Pengeluaran', value: exp, color: '#E24A72' },
        ],
      };
    });
  }, [monthlyMeta, data.finance.transactions, isEn]);

  const taskStatusMeta: { label: string; status: TaskStatus; color: string }[] = useMemo(
    () => [
      { label: isEn ? 'Completed' : 'Selesai', status: 'selesai', color: '#0D9D8E' },
      { label: isEn ? 'In Progress' : 'Sedang Dikerjakan', status: 'sedang_dikerjakan', color: '#746DF0' },
      { label: isEn ? 'Not Started' : 'Belum Dimulai', status: 'belum_dimulai', color: '#E08724' },
    ],
    [isEn]
  );

  const taskStatusSlices = useMemo(
    () =>
      taskStatusMeta.map((m) => ({
        label: m.label,
        value: data.tasks.filter((t) => t.status === m.status).length,
        color: m.color,
      })),
    [data.tasks, taskStatusMeta]
  );

  const activityDaysMeta = useMemo(() => {
    const list: { dateISO: string; items: SyncedActivityItem[] }[] = [];
    for (let i = 13; i >= 0; i--) {
      const dISO = addDaysISO(today, -i);
      const items = collectActivitiesForDate(data, dISO, resolvedLanguage);
      list.push({ dateISO: dISO, items });
    }
    return list;
  }, [data, today, resolvedLanguage]);

  const activity14Days = useMemo(
    () =>
      activityDaysMeta.map((d) => ({
        label: d.dateISO.slice(8),
        fullLabel: formatDate(d.dateISO, data.settings.dateFormat, resolvedLanguage),
        values: [{ name: isEn ? 'Total Activities' : 'Total Aktivitas', value: d.items.length, color: '#746DF0' }],
      })),
    [activityDaysMeta, data.settings.dateFormat, isEn, resolvedLanguage]
  );

  const walletMap = useMemo(
    () => new Map(data.finance.wallets.map((w) => [w.id, w.name])),
    [data.finance.wallets]
  );

  const weeklyDetail = useMemo(() => {
    if (!drilldown || drilldown.kind !== 'weekly') return null;
    const { start, end } = drilldown;
    const tasks = data.tasks.filter(
      (t) =>
        t.status === 'selesai' &&
        t.completedAt &&
        t.completedAt.slice(0, 10) >= start &&
        t.completedAt.slice(0, 10) <= end &&
        !isRecordActivitySuppressed(suppressedLookup, 'task', t.id, t.completedAt.slice(0, 10)) &&
        !isRecordActivitySuppressed(suppressedLookup, 'task-done', t.id, t.completedAt.slice(0, 10))
    );
    const habitLogs = data.habits.flatMap((h) =>
      h.completedDates
        .filter(
          (d) =>
            d >= start &&
            d <= end &&
            !isRecordActivitySuppressed(suppressedLookup, 'habit', h.id, d)
        )
        .map((d) => ({ id: `${h.id}-${d}`, name: h.name, category: h.category, date: d }))
    );
    const focus = data.focusSessions.filter(
      (s) =>
        s.date >= start &&
        s.date <= end &&
        !isRecordActivitySuppressed(suppressedLookup, 'focus', s.id, s.date)
    );
    return { tasks, habitLogs, focus };
  }, [drilldown, data.tasks, data.habits, data.focusSessions, suppressedLookup]);

  const financeDetail = useMemo(() => {
    if (!drilldown || drilldown.kind !== 'finance') return null;
    const txs = data.finance.transactions
      .filter((t) => t.date.startsWith(drilldown.monthKey))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    const income = txs.filter((t) => t.type === 'pemasukan').reduce((a, t) => a + t.amount, 0);
    const expense = txs.filter((t) => t.type === 'pengeluaran').reduce((a, t) => a + t.amount, 0);
    return { txs, income, expense, net: income - expense };
  }, [drilldown, data.finance.transactions]);

  const taskStatusDetail = useMemo(() => {
    if (!drilldown || drilldown.kind !== 'taskStatus') return [];
    return data.tasks.filter((t) => t.status === drilldown.status);
  }, [drilldown, data.tasks]);

  const activityDayDetail = useMemo(() => {
    if (!drilldown || drilldown.kind !== 'activityDay') return [];
    return activityDaysMeta[drilldown.index]?.items || [];
  }, [drilldown, activityDaysMeta]);

  const jumpTo = (mod: ModuleId) => {
    setDrilldown(null);
    setActiveModule(mod);
  };

  const drilldownTitle = !drilldown
    ? ''
    : drilldown.kind === 'weekly'
    ? `${isEn ? 'Productivity' : 'Produktivitas'} · ${drilldown.label}`
    : drilldown.kind === 'finance'
    ? `${isEn ? 'Cash Flow' : 'Arus Kas'} · ${drilldown.label}`
    : drilldown.kind === 'taskStatus'
    ? `${isEn ? 'Tasks' : 'Tugas'} · ${drilldown.label}`
    : `${isEn ? 'Activity' : 'Aktivitas'} · ${formatDate(drilldown.dateISO, data.settings.dateFormat, resolvedLanguage)}`;

  const auraInsights = useMemo(() => {
    const topHabit = [...data.habits].sort(
      (a, b) => calculateHabitCompletionRate(b, 30) - calculateHabitCompletionRate(a, 30)
    )[0];
    const overdueCount = data.tasks.filter(
      (t) => t.status !== 'selesai' && t.deadlineDate && t.deadlineDate < today
    ).length;

    const expenseByCategory: Record<string, number> = {};
    data.finance.transactions
      .filter((t) => t.type === 'pengeluaran')
      .forEach((t) => {
        expenseByCategory[t.category] = (expenseByCategory[t.category] || 0) + t.amount;
      });
    const topExpense = Object.entries(expenseByCategory).sort((a, b) => b[1] - a[1])[0];

    const strongestDay = [...activityDaysMeta].sort((a, b) => b.items.length - a.items.length)[0];

    return {
      positiveTitle: topHabit ? topHabit.name : isEn ? 'Daily Momentum' : 'Konsistensi Harian',
      positiveTag: isEn ? 'Positive' : 'Positif',
      positiveDesc: topHabit
        ? isEn
          ? `${calculateHabitCompletionRate(topHabit, 30)}% 30-day completion rate`
          : `Tingkat konsistensi ${calculateHabitCompletionRate(topHabit, 30)}% dalam 30 hari`
        : isEn
        ? `${metrics.doneTasks} tasks completed so far`
        : `${metrics.doneTasks} tugas telah diselesaikan`,
      attentionTitle:
        overdueCount > 0
          ? isEn
            ? 'Overdue Tasks'
            : 'Tugas Tertunda'
          : topExpense
          ? translateStoredCategory(topExpense[0], resolvedLanguage)
          : isEn
          ? 'Expenses'
          : 'Pengeluaran',
      attentionTag: overdueCount > 0 || topExpense ? (isEn ? 'Focus' : 'Perhatian') : isEn ? 'Balanced' : 'Seimbang',
      attentionDesc:
        overdueCount > 0
          ? isEn
            ? `${overdueCount} tasks past due need review`
            : `${overdueCount} tugas melewati tenggat perlu ditindak`
          : topExpense
          ? isEn
            ? `Highest spend: ${formatCurrency(topExpense[1])}`
            : `Pengeluaran terbesar: ${formatCurrency(topExpense[1])}`
          : isEn
          ? 'No urgent bottlenecks detected'
          : 'Belum ada hambatan mendesak',
      peakDayLabel:
        strongestDay && strongestDay.items.length > 0
          ? isEn
            ? `Most active on ${formatDate(strongestDay.dateISO, data.settings.dateFormat, resolvedLanguage)} (${strongestDay.items.length} activities)`
            : `Paling produktif pada ${formatDate(strongestDay.dateISO, data.settings.dateFormat, resolvedLanguage)} (${strongestDay.items.length} aktivitas)`
          : isEn
          ? 'Start logging daily tasks and habits to reveal weekly rhythm'
          : 'Catat aktivitas harian Anda untuk melihat ritme mingguan terbaik',
    };
  }, [data.habits, data.tasks, data.finance.transactions, data.settings.dateFormat, activityDaysMeta, metrics.doneTasks, today, isEn, resolvedLanguage]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF] tracking-tight">
          {isEn ? 'Progress' : 'Perkembangan'}
        </h2>
      </div>

      {/* Top Metrics (Compact 2-col on mobile, 3x2 Grid on desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
        <button
          type="button"
          onClick={() => setActiveModule('tasks')}
          className="pastel-amber p-3.5 sm:p-5 text-left flex flex-col justify-between h-full min-w-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold text-[#92400E] dark:text-amber-300">
              {isEn ? 'Tasks' : 'Tugas'}
            </span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/85 dark:bg-black/25 text-[#E08724] flex items-center justify-center shrink-0">
              <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2.5 tabular-nums">
            {metrics.taskRate}%
          </p>
          <p className="text-[11px] sm:text-xs text-[#4B5174] dark:text-[#BFC4E2] mt-0.5 tabular-nums truncate">
            {metrics.doneTasks}/{metrics.totalTasks} {isEn ? 'done' : 'selesai'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('tasks')}
          className="pastel-sky p-3.5 sm:p-5 text-left flex flex-col justify-between h-full min-w-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold text-[#165D8C] dark:text-[#74D2F5]">
              {isEn ? 'Focus Time' : 'Waktu Fokus'}
            </span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/85 dark:bg-black/25 text-[#3B9EE8] flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2.5 tabular-nums">
            {(metrics.totalFocusMinutes / 60).toFixed(1)} {isEn ? 'h' : 'j'}
          </p>
          <p className="text-[11px] sm:text-xs text-[#4B5174] dark:text-[#BFC4E2] mt-0.5 tabular-nums truncate">
            {data.focusSessions.length} {isEn ? 'sessions' : 'sesi'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('habits')}
          className="pastel-sage p-3.5 sm:p-5 text-left flex flex-col justify-between h-full min-w-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold text-[#4D45C7] dark:text-[#9C96FB]">
              {isEn ? 'Habits' : 'Kebiasaan'}
            </span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/85 dark:bg-black/25 text-[#746DF0] dark:text-[#9C96FB] flex items-center justify-center shrink-0">
              <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2.5 tabular-nums">
            {metrics.avgHabitRate}%
          </p>
          <p className="text-[11px] sm:text-xs text-[#4B5174] dark:text-[#BFC4E2] mt-0.5 tabular-nums truncate">
            {isEn ? 'Best:' : 'Terbaik:'} {metrics.bestStreak} {isEn ? 'days' : 'hari'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('goals')}
          className="pastel-rose p-3.5 sm:p-5 text-left flex flex-col justify-between h-full min-w-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold text-[#A62B50] dark:text-[#F69AB6]">
              {isEn ? 'Goals' : 'Tujuan'}
            </span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/85 dark:bg-black/25 text-[#E24A72] dark:text-[#F69AB6] flex items-center justify-center shrink-0">
              <Target className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2.5 tabular-nums">
            {metrics.avgGoalProgress}%
          </p>
          <p className="text-[11px] sm:text-xs text-[#4B5174] dark:text-[#BFC4E2] mt-0.5 tabular-nums truncate">
            {data.goals.length} {isEn ? 'goals' : 'tujuan'} · Mood {metrics.avgMood}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('finance')}
          className="paper-card paper-card-hover p-3.5 sm:p-5 text-left flex flex-col justify-between h-full min-w-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold text-[#7C82A6] dark:text-[#858CB2]">
              {isEn ? 'Cash Flow' : 'Arus Kas'}
            </span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#E4F8F5] dark:bg-[#132F2D] text-[#0D9D8E] dark:text-[#6DE2D5] flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <p className="text-sm sm:text-xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2.5 tabular-nums truncate">
            {formatCurrency(metrics.totalIncome - metrics.totalExpense)}
          </p>
          <p className="text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums truncate">
            +{formatCurrency(metrics.totalIncome)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('finance')}
          className="paper-card paper-card-hover p-3.5 sm:p-5 text-left flex flex-col justify-between h-full min-w-0 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold text-[#7C82A6] dark:text-[#858CB2]">
              {isEn ? 'Savings' : 'Tabungan'}
            </span>
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#FFF4E2] dark:bg-[#2E2314] text-[#D97E1F] dark:text-[#F2C179] flex items-center justify-center shrink-0">
              <PiggyBank className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2.5 tabular-nums">
            {metrics.savingsRate}%
          </p>
          <p className="text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums truncate">
            {formatCurrency(metrics.totalSavingsSaved)}
          </p>
        </button>
      </div>

      {/* Aura Impact Insight Strip (Inspired by Reference Design Screen 3) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
        <button
          type="button"
          onClick={() => setActiveModule('habits')}
          className="paper-card paper-card-hover p-4 sm:p-5 text-left flex items-center gap-3.5 cursor-pointer"
        >
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ECEAFF] to-[#DFF5FB] dark:from-[#24234D] dark:to-[#193247] text-[#4FB4D6] dark:text-[#74D2F5] flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                {auraInsights.positiveTitle}
              </p>
              <span className="text-[11px] font-semibold text-[#0D9D8E] dark:text-[#6DE2D5] shrink-0">
                {auraInsights.positiveTag}
              </span>
            </div>
            <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 truncate">
              {auraInsights.positiveDesc}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveModule('finance')}
          className="paper-card paper-card-hover p-4 sm:p-5 text-left flex items-center gap-3.5 cursor-pointer"
        >
          <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FFEBF1] to-[#FFF4E2] dark:from-[#361B29] dark:to-[#332418] text-[#E24A72] dark:text-[#F69AB6] flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                {auraInsights.attentionTitle}
              </p>
              <span className="text-[11px] font-semibold text-[#E24A72] dark:text-[#F69AB6] shrink-0">
                {auraInsights.attentionTag}
              </span>
            </div>
            <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 truncate">
              {auraInsights.attentionDesc}
            </p>
          </div>
        </button>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-stretch">
        <div className="paper-card p-5 sm:p-6">
          <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mb-3 sm:mb-4">
            {isEn ? 'Productivity (4 Weeks)' : 'Produktivitas (4 Minggu)'}
          </h3>
          <SimpleBarChart
            data={weeklyProductivity}
            height={180}
            lang={resolvedLanguage}
            selectedIndex={drilldown?.kind === 'weekly' ? drilldown.index : null}
            onBarClick={(_, idx) => {
              const meta = weeklyMeta[idx];
              if (meta) setDrilldown({ kind: 'weekly', index: idx, ...meta });
            }}
          />
        </div>

        <div className="card-habits-vibrant p-5 sm:p-6">
          <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mb-3 sm:mb-4">
            {isEn ? 'Cash Flow (6 Months)' : 'Arus Kas (6 Bulan)'}
          </h3>
          <SimpleBarChart
            data={monthlyFinance}
            height={180}
            lang={resolvedLanguage}
            valueFormatter={(v) => formatCurrency(v)}
            selectedIndex={drilldown?.kind === 'finance' ? drilldown.index : null}
            onBarClick={(_, idx) => {
              const meta = monthlyMeta[idx];
              if (meta) setDrilldown({ kind: 'finance', index: idx, label: meta.fullLabel, monthKey: meta.monthKey });
            }}
          />
        </div>

        <div className="card-tasks-vibrant p-5 sm:p-6">
          <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mb-3 sm:mb-4">
            {isEn ? 'Task Status' : 'Status Tugas'}
          </h3>
          <SimpleDonutChart
            slices={taskStatusSlices}
            lang={resolvedLanguage}
            emptyText={isEn ? 'No task data yet.' : 'Belum ada data tugas.'}
            selectedIndex={drilldown?.kind === 'taskStatus' ? drilldown.index : null}
            onSliceClick={(_, idx) => {
              const meta = taskStatusMeta[idx];
              if (meta) setDrilldown({ kind: 'taskStatus', index: idx, label: meta.label, status: meta.status });
            }}
          />
        </div>

        <div className="card-notes-vibrant p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 sm:mb-4">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
              {isEn ? 'Activities (14 Days)' : 'Aktivitas (14 Hari)'}
            </h3>
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2]">
              <Smile className="w-3.5 h-3.5 text-[#746DF0] dark:text-[#9C96FB]" />
              {isEn ? 'Average:' : 'Rata-rata:'} {metrics.avgMood}
            </span>
          </div>
          <SimpleBarChart
            data={activity14Days}
            height={180}
            lang={resolvedLanguage}
            selectedIndex={drilldown?.kind === 'activityDay' ? drilldown.index : null}
            onBarClick={(_, idx) => {
              const meta = activityDaysMeta[idx];
              if (meta) setDrilldown({ kind: 'activityDay', index: idx, dateISO: meta.dateISO });
            }}
          />
          <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] mt-3 pt-2.5 border-t border-[#DCE1F7] dark:border-[#293052]">
            {auraInsights.peakDayLabel}
          </p>
        </div>
      </div>

      {/* Interactive Candle / Chart Drill-down Modal */}
      <Modal
        open={Boolean(drilldown)}
        onClose={() => setDrilldown(null)}
        title={drilldownTitle}
      >
        {drilldown?.kind === 'activityDay' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-[#7C82A6] dark:text-[#858CB2]">
              <span>{isEn ? 'All recorded activities across modules' : 'Semua aktivitas yang tercatat di seluruh menu'}</span>
              <span className="font-mono font-semibold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                {activityDayDetail.length} {isEn ? 'activities' : 'aktivitas'}
              </span>
            </div>

            {activityDayDetail.length === 0 ? (
              <div className="paper-well p-6 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
                {isEn ? 'No activities recorded on this date.' : 'Belum ada aktivitas pada tanggal ini.'}
              </div>
            ) : (
              <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052] max-h-[55vh] overflow-y-auto pr-1">
                {activityDayDetail.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">
                        {item.moduleLabel} · {item.action}
                      </p>
                      <p className="text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">
                        {item.title}
                      </p>
                      {item.detail && (
                        <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] truncate">
                          {item.detail}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => jumpTo(item.module)}
                      className="editorial-btn editorial-secondary px-3 py-1.5 text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      <span>{isEn ? 'Open' : 'Buka'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {drilldown?.kind === 'weekly' && weeklyDetail && (
          <div className="space-y-4">
            <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
              {isEn ? 'Range' : 'Rentang'} {formatDate(drilldown.start, data.settings.dateFormat, resolvedLanguage)} –{' '}
              {formatDate(drilldown.end, data.settings.dateFormat, resolvedLanguage)}
            </p>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="paper-well p-3">
                <p className="font-mono text-base font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                  {weeklyDetail.tasks.length}
                </p>
                <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Tasks Done' : 'Tugas Selesai'}</p>
              </div>
              <div className="paper-well p-3">
                <p className="font-mono text-base font-bold text-[#625BE2] dark:text-[#9C96FB] tabular-nums">
                  {weeklyDetail.habitLogs.length}
                </p>
                <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Habits' : 'Kebiasaan'}</p>
              </div>
              <div className="paper-well p-3">
                <p className="font-mono text-base font-bold text-[#3B9EE8] dark:text-[#74D2F5] tabular-nums">
                  {weeklyDetail.focus.reduce((a, f) => a + f.durationMinutes, 0)} {isEn ? 'min' : 'mnt'}
                </p>
                <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Focus Sessions' : 'Sesi Fokus'}</p>
              </div>
            </div>

            {weeklyDetail.tasks.length === 0 &&
            weeklyDetail.habitLogs.length === 0 &&
            weeklyDetail.focus.length === 0 ? (
              <div className="paper-well p-6 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
                {isEn ? 'No productivity records for this week.' : 'Belum ada catatan produktivitas di minggu ini.'}
              </div>
            ) : (
              <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-1">
                {weeklyDetail.tasks.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF]">{isEn ? 'Completed Tasks' : 'Tugas Selesai'}</p>
                      <button
                        type="button"
                        onClick={() => jumpTo('tasks')}
                        className="text-[11px] font-semibold text-[#625BE2] dark:text-[#9C96FB] hover:underline cursor-pointer"
                      >
                        {isEn ? 'Open Tasks' : 'Buka Tugas'} &rarr;
                      </button>
                    </div>
                    <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                      {weeklyDetail.tasks.map((t) => (
                        <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#14162D] dark:text-[#F0F2FF] truncate">{t.title}</span>
                          <span className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] tabular-nums shrink-0">
                            {t.completedAt ? formatDate(t.completedAt.slice(0, 10), data.settings.dateFormat, resolvedLanguage) : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {weeklyDetail.habitLogs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF]">{isEn ? 'Completed Habits' : 'Kebiasaan Terpenuhi'}</p>
                      <button
                        type="button"
                        onClick={() => jumpTo('habits')}
                        className="text-[11px] font-semibold text-[#625BE2] dark:text-[#9C96FB] hover:underline cursor-pointer"
                      >
                        {isEn ? 'Open Habits' : 'Buka Kebiasaan'} &rarr;
                      </button>
                    </div>
                    <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                      {weeklyDetail.habitLogs.map((hl) => (
                        <div key={hl.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#14162D] dark:text-[#F0F2FF] truncate">{hl.name}</span>
                          <span className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] tabular-nums shrink-0">
                            {formatDate(hl.date, data.settings.dateFormat, resolvedLanguage)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {weeklyDetail.focus.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF]">{isEn ? 'Focus Sessions' : 'Sesi Fokus'}</p>
                    <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                      {weeklyDetail.focus.map((fs) => (
                        <div key={fs.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#14162D] dark:text-[#F0F2FF] truncate">
                            {fs.label} ({fs.durationMinutes} {isEn ? 'min' : 'mnt'})
                          </span>
                          <span className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] tabular-nums shrink-0">
                            {formatDate(fs.date, data.settings.dateFormat, resolvedLanguage)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {drilldown?.kind === 'finance' && financeDetail && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="paper-well p-3">
                <p className="font-mono text-xs sm:text-sm font-bold text-[#0D9D8E] dark:text-[#6DE2D5] tabular-nums truncate">
                  +{formatCurrency(financeDetail.income)}
                </p>
                <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Income' : 'Pemasukan'}</p>
              </div>
              <div className="paper-well p-3">
                <p className="font-mono text-xs sm:text-sm font-bold text-[#E24A72] dark:text-[#F69AB6] tabular-nums truncate">
                  -{formatCurrency(financeDetail.expense)}
                </p>
                <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Expense' : 'Pengeluaran'}</p>
              </div>
              <div className="paper-well p-3">
                <p className="font-mono text-xs sm:text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums truncate">
                  {financeDetail.net >= 0 ? '+' : ''}
                  {formatCurrency(financeDetail.net)}
                </p>
                <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Net' : 'Selisih'}</p>
              </div>
            </div>

            {financeDetail.txs.length === 0 ? (
              <div className="paper-well p-6 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
                {isEn ? 'No transactions recorded this month.' : 'Belum ada transaksi di bulan ini.'}
              </div>
            ) : (
              <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052] max-h-[50vh] overflow-y-auto pr-1">
                {financeDetail.txs.map((tx) => {
                  const isInc = tx.type === 'pemasukan';
                  const wName = walletMap.get(tx.walletId);
                  return (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">{translateStoredCategory(tx.category, resolvedLanguage)}</p>
                        <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] truncate tabular-nums">
                          {[formatDate(tx.date, data.settings.dateFormat, resolvedLanguage), wName, tx.note].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          isInc ? 'text-[#0D9D8E] dark:text-[#6DE2D5]' : 'text-[#E24A72] dark:text-[#F69AB6]'
                        }`}
                      >
                        {isInc ? '+' : '-'}
                        {formatCurrency(tx.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => jumpTo('finance')}
                className="editorial-btn editorial-primary px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <span>{isEn ? 'Open Finance' : 'Buka Keuangan'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {drilldown?.kind === 'taskStatus' && (
          <div className="space-y-4">
            {taskStatusDetail.length === 0 ? (
              <div className="paper-well p-6 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
                {isEn ? 'No tasks with this status.' : 'Tidak ada tugas dengan status ini.'}
              </div>
            ) : (
              <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052] max-h-[50vh] overflow-y-auto pr-1">
                {taskStatusDetail.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">{t.title}</p>
                      <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] truncate tabular-nums">
                        {[
                          t.project || translateStoredCategory(t.category, resolvedLanguage),
                          `${isEn ? 'Priority' : 'Prioritas'} ${translateStoredCategory(t.priority, resolvedLanguage)}`,
                          t.deadlineDate ? `${isEn ? 'Due' : 'Tenggat'} ${formatDate(t.deadlineDate, data.settings.dateFormat, resolvedLanguage)}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => jumpTo('tasks')}
                className="editorial-btn editorial-primary px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <span>{isEn ? 'Open Tasks & Focus' : 'Buka Tugas & Fokus'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
