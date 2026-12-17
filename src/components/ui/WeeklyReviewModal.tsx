import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, Repeat, Target, Trash2 } from 'lucide-react';
import { useLifeSync } from '../../context/LifeSyncContext';
import { Modal } from './Modal';
import { DropdownSelect } from './DropdownSelect';
import {
  addDaysISO,
  calculateHabitCompletionRate,
  createTrashItem,
  formatDate,
  generateId,
  getCurrentWeekStartISO,
  getTodayISO,
  isTaskOverdue,
  partitionActivities,
} from '../../utils/storage';
import { Goal, Task } from '../../types/lifesync';

export const WeeklyReviewModal: React.FC = () => {
  const { data, resolvedLanguage, updateData, weeklyReviewOpen, setWeeklyReviewOpen, showToast } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [wins, setWins] = useState('');
  const [blockers, setBlockers] = useState('');
  const [nextWeekFocus, setNextWeekFocus] = useState('');

  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const weekStart = getCurrentWeekStartISO(today);

  const triageTasks = useMemo(() => {
    return data.tasks.filter(
      (t) => t.status !== 'selesai' && (isTaskOverdue(t, today) || !t.deadlineDate)
    );
  }, [data.tasks, today]);

  const weeklyStats = useMemo(() => {
    const completedThisWeek = data.tasks.filter(
      (t) => t.status === 'selesai' && t.completedAt && t.completedAt.slice(0, 10) >= weekStart
    ).length;

    const focusMinutesWeek = data.focusSessions
      .filter((f) => f.date >= weekStart)
      .reduce((a, f) => a + f.durationMinutes, 0);

    const habitRate7 =
      data.habits.length > 0
        ? Math.round(
            data.habits.reduce((acc, h) => acc + calculateHabitCompletionRate(h, 7), 0) /
              data.habits.length
          )
        : 0;

    const weekMoods = data.wellness.filter((w) => w.date >= weekStart);
    const avgMood =
      weekMoods.length > 0
        ? (weekMoods.reduce((a, w) => a + w.mood, 0) / weekMoods.length).toFixed(1)
        : null;

    return { completedThisWeek, focusMinutesWeek, habitRate7, avgMood, moodCount: weekMoods.length };
  }, [data.tasks, data.focusSessions, data.habits, data.wellness, weekStart]);

  const activeGoals = useMemo(
    () => data.goals.filter((g) => g.status === 'aktif'),
    [data.goals]
  );

  const scheduleTask = (task: Task, dateISO: string) => {
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id ? { ...t, deadlineDate: dateISO, updatedAt: now } : t
      ),
    }));
  };

  const completeTask = (task: Task) => {
    const now = new Date().toISOString();
    updateData(
      (prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === task.id ? { ...t, status: 'selesai', completedAt: now, updatedAt: now } : t
        ),
      }),
      { module: 'tasks', action: 'Selesai saat review', title: task.title, refId: task.id, refType: 'task' }
    );
  };

  const deleteTask = (task: Task) => {
    updateData((prev) => {
      const removedFocus = prev.focusSessions.filter((fs) => fs.taskId === task.id);
      const removedEvents = prev.events.filter((ev) => ev.sourceTaskId === task.id);
      const { kept, removed } = partitionActivities(prev.activities, {
        refIds: [task.id, ...removedFocus.map((fs) => fs.id), ...removedEvents.map((ev) => ev.id)],
        module: 'tasks',
        title: task.title,
      });
      const trashItem = createTrashItem({
        type: 'task',
        module: 'tasks',
        title: task.title,
        subtitle: isEn ? 'Task · Weekly Review' : 'Tugas · Review Mingguan',
        payload: task,
        related: {
          focusSessions: removedFocus,
          events: removedEvents,
          activities: removed,
        },
      });
      return {
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== task.id),
        focusSessions: prev.focusSessions.filter((fs) => fs.taskId !== task.id),
        events: prev.events.filter((ev) => ev.sourceTaskId !== task.id),
        activities: kept,
        trash: [trashItem, ...(prev.trash || [])],
      };
    });
  };

  const updateGoalProgressQuick = (goal: Goal, progress: number) => {
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === goal.id
          ? {
              ...g,
              progress,
              status: progress === 100 ? 'tercapai' : g.status,
              updatedAt: now,
            }
          : g
      ),
    }));
  };

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const entryId = generateId();
    const journalContent = isEn
      ? [
          `Weekly Summary (${formatDate(weekStart, data.settings.dateFormat, 'en')} – ${formatDate(today, data.settings.dateFormat, 'en')})`,
          `• Tasks completed this week: ${weeklyStats.completedThisWeek}`,
          `• Focus logged: ${weeklyStats.focusMinutesWeek} min · 7d habit consistency: ${weeklyStats.habitRate7}%`,
          '',
          `Wins & Highlights:`,
          wins.trim() || '—',
          '',
          `Blockers & Lessons:`,
          blockers.trim() || '—',
          '',
          `Next Week Priorities:`,
          nextWeekFocus.trim() || '—',
        ].join('\n')
      : [
          `Ringkasan Minggu (${formatDate(weekStart, data.settings.dateFormat, 'id')} – ${formatDate(today, data.settings.dateFormat, 'id')})`,
          `• Tugas selesai minggu ini: ${weeklyStats.completedThisWeek}`,
          `• Fokus tercatat: ${weeklyStats.focusMinutesWeek} menit · Konsistensi kebiasaan 7h: ${weeklyStats.habitRate7}%`,
          '',
          `Kemenangan & Pencapaian:`,
          wins.trim() || '—',
          '',
          `Hambatan & Pelajaran:`,
          blockers.trim() || '—',
          '',
          `Prioritas Minggu Depan:`,
          nextWeekFocus.trim() || '—',
        ].join('\n');

    updateData(
      (prev) => ({
        ...prev,
        weeklyReviews: [
          {
            id: entryId,
            weekStart,
            completedTasksCount: weeklyStats.completedThisWeek,
            wins: wins.trim(),
            blockers: blockers.trim(),
            nextWeekFocus: nextWeekFocus.trim(),
            createdAt: now,
          },
          ...(prev.weeklyReviews || []),
        ],
        notes: [
          {
            id: generateId(),
            title: isEn
              ? `Weekly Review (${formatDate(today, prev.settings.dateFormat, 'en')})`
              : `Review Mingguan (${formatDate(today, prev.settings.dateFormat, 'id')})`,
            content: journalContent,
            type: 'jurnal',
            paraType: 'areas',
            category: 'Review Mingguan',
            tags: isEn ? ['weekly-review', 'reflection'] : ['review-mingguan', 'refleksi'],
            favorite: false,
            date: today,
            createdAt: now,
            updatedAt: now,
          },
          ...prev.notes,
        ],
      }),
      {
        module: 'notes',
        action: 'Menyelesaikan Review Mingguan',
        title: formatDate(today, data.settings.dateFormat, resolvedLanguage),
      }
    );

    showToast(
      isEn
        ? 'Weekly Review completed and saved to your Journal!'
        : 'Review Mingguan selesai dan tersimpan ke Jurnal!'
    );
    setWins('');
    setBlockers('');
    setNextWeekFocus('');
    setStep(1);
    setWeeklyReviewOpen(false);
  };

  const handleClose = () => {
    setStep(1);
    setWeeklyReviewOpen(false);
  };

  return (
    <Modal
      open={weeklyReviewOpen}
      onClose={handleClose}
      title={isEn ? 'Guided Weekly Review' : 'Review Mingguan Terpandu'}
      maxWidth="lg"
    >
      <div className="space-y-5">
        {/* Step Selector */}
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="weekly-review-step" className="text-xs font-semibold text-[#7C82A6] dark:text-[#858CB2] shrink-0">
            {isEn ? 'Review Step' : 'Langkah Review'}
          </label>
          <DropdownSelect
            id="weekly-review-step"
            value={String(step)}
            onChange={(val) => setStep(Number(val) as 1 | 2 | 3 | 4)}
            ariaLabel={isEn ? 'Review Step' : 'Langkah Review'}
            className="flex-1 px-3.5 py-2 text-xs sm:text-sm font-semibold"
            options={
              isEn
                ? [
                    { value: '1', label: '1. Triage Tasks' },
                    { value: '2', label: '2. Habits & Mood' },
                    { value: '3', label: '3. Active Goals' },
                    { value: '4', label: '4. Guided Reflection' },
                  ]
                : [
                    { value: '1', label: '1. Rapikan Tugas' },
                    { value: '2', label: '2. Kebiasaan & Suasana Hati' },
                    { value: '3', label: '3. Tujuan Aktif' },
                    { value: '4', label: '4. Refleksi Terpandu' },
                  ]
            }
          />
        </div>

        {/* Step 1: Rapikan Tugas */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
                {isEn
                  ? 'Organize overdue or unscheduled tasks so next week stays tidy.'
                  : 'Rapikan tugas yang terlambat atau belum punya tanggal agar minggu depan lebih teratur.'}
              </p>
              <span className="text-xs font-mono font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums shrink-0">
                {triageTasks.length} {isEn ? 'items' : 'item'}
              </span>
            </div>

            {triageTasks.length === 0 ? (
              <div className="py-8 text-center paper-well space-y-1">
                <CheckCircle2 className="w-7 h-7 text-[#746DF0] dark:text-[#9C96FB] mx-auto" />
                <p className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'All tasks are neatly organized' : 'Semua tugas tertata rapi'}
                </p>
                <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
                  {isEn ? 'No overdue or unscheduled tasks found.' : 'Tidak ada tugas yang terlambat atau belum terjadwal.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052] max-h-64 sm:max-h-72 overflow-y-auto paper-well">
                {triageTasks.map((tk) => (
                  <div key={tk.id} className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/60 dark:hover:bg-white/5 transition-colors">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">{tk.title}</p>
                      <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                        {tk.deadlineDate
                          ? `${isEn ? 'Overdue' : 'Terlambat'} (${formatDate(tk.deadlineDate, data.settings.dateFormat, resolvedLanguage)})`
                          : isEn
                          ? 'No date set'
                          : 'Belum ada tanggal'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => scheduleTask(tk, today)}
                        className="editorial-btn btn-restore-soft px-3 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {isEn ? 'Today' : 'Hari Ini'}
                      </button>
                      <button
                        type="button"
                        onClick={() => scheduleTask(tk, tomorrow)}
                        className="editorial-btn editorial-secondary px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                      >
                        {isEn ? 'Tomorrow' : 'Besok'}
                      </button>
                      <button
                        type="button"
                        onClick={() => completeTask(tk)}
                        className="editorial-btn btn-income-soft w-7 h-7 p-0 cursor-pointer"
                        title={isEn ? 'Mark as done' : 'Tandai selesai'}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTask(tk)}
                        className="btn-danger-ghost w-7 h-7 cursor-pointer"
                        title={isEn ? 'Delete task' : 'Hapus tugas'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Habits & Mood 7 Days */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <div className="p-3.5 sm:p-4 pastel-sage">
                <p className="text-[11px] font-medium text-[#14162D]/70 dark:text-[#F0F2FF]/70">
                  {isEn ? 'Tasks Done' : 'Tugas Selesai'}
                </p>
                <p className="text-lg sm:text-xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1 tabular-nums">
                  {weeklyStats.completedThisWeek}
                </p>
              </div>
              <div className="p-3.5 sm:p-4 pastel-sky">
                <p className="text-[11px] font-medium text-[#14162D]/70 dark:text-[#F0F2FF]/70">
                  {isEn ? 'Focus Time' : 'Waktu Fokus'}
                </p>
                <p className="text-lg sm:text-xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1 tabular-nums">
                  {weeklyStats.focusMinutesWeek}m
                </p>
              </div>
              <div className="p-3.5 sm:p-4 pastel-amber">
                <p className="text-[11px] font-medium text-[#14162D]/70 dark:text-[#F0F2FF]/70">
                  {isEn ? 'Habits (7d)' : 'Kebiasaan (7h)'}
                </p>
                <p className="text-lg sm:text-xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1 tabular-nums">
                  {weeklyStats.habitRate7}%
                </p>
              </div>
              <div className="p-3.5 sm:p-4 pastel-rose">
                <p className="text-[11px] font-medium text-[#14162D]/70 dark:text-[#F0F2FF]/70">
                  {isEn ? 'Avg. Mood' : 'Rata-rata Mood'}
                </p>
                <p className="text-lg sm:text-xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1 tabular-nums">
                  {weeklyStats.avgMood ? `${weeklyStats.avgMood}/5` : '—'}
                </p>
              </div>
            </div>

            <div className="paper-well p-4 sm:p-5 space-y-3 max-h-52 overflow-y-auto">
              <p className="text-xs font-semibold flex items-center gap-1.5 text-[#14162D] dark:text-[#F0F2FF]">
                <Repeat className="w-3.5 h-3.5 text-[#746DF0] dark:text-[#9C96FB]" />
                {isEn ? 'Last 7 Days Habit Consistency' : 'Konsistensi Kebiasaan 7 Hari Terakhir'}
              </p>
              {data.habits.length === 0 ? (
                <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-3">
                  {isEn ? 'No habits tracked yet.' : 'Belum ada kebiasaan yang dilacak.'}
                </p>
              ) : (
                data.habits.map((h) => {
                  const r7 = calculateHabitCompletionRate(h, 7);
                  return (
                    <div key={h.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#14162D] dark:text-[#F0F2FF] truncate">{h.name}</span>
                        <span className="font-mono text-[#7C82A6] dark:text-[#858CB2] tabular-nums">{r7}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-white dark:bg-[#161A2E] rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-[#746DF0] to-[#4FB4D6] rounded-full transition-all duration-300" style={{ width: `${r7}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Step 3: Goals Progress */}
        {step === 3 && (
          <div className="space-y-4">
            <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
              {isEn
                ? 'Update your active goal progress percentages based on this week’s milestones.'
                : 'Perbarui persentase progres tujuan aktif Anda berdasarkan pencapaian minggu ini.'}
            </p>
            {activeGoals.length === 0 ? (
              <div className="py-8 text-center paper-well text-xs text-[#7C82A6] dark:text-[#858CB2]">
                <Target className="w-6 h-6 mx-auto mb-2 opacity-60" />
                {isEn ? 'No active goals at the moment.' : 'Belum ada tujuan aktif saat ini.'}
              </div>
            ) : (
              <div className="space-y-3 max-h-64 sm:max-h-72 overflow-y-auto pr-1">
                {activeGoals.map((g) => (
                  <div key={g.id} className="p-3.5 sm:p-4 paper-well space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">{g.title}</p>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={g.progress}
                          onChange={(e) => updateGoalProgressQuick(g, Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                          className="editorial-input w-16 px-2 py-1 text-xs font-mono font-bold text-right"
                          aria-label={isEn ? `Progress percentage for ${g.title}` : `Persen perkembangan ${g.title}`}
                        />
                        <span className="text-xs font-mono text-[#7C82A6] dark:text-[#858CB2]">%</span>
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-white dark:bg-[#161A2E] rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-[#746DF0] to-[#4FB4D6] rounded-full transition-all duration-300" style={{ width: `${g.progress}%` }} />
                    </div>
                    {g.nextStep && (
                      <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] truncate">
                        {isEn ? 'Next step:' : 'Langkah berikutnya:'} {g.nextStep}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 4: Guided Reflection */}
        {step === 4 && (
          <form id="weekly-review-form" onSubmit={handleFinish} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] mb-1">
                {isEn ? '1. Wins / Highlights this week' : '1. Kemenangan / Hal yang berjalan baik minggu ini'}
              </label>
              <textarea
                rows={2}
                value={wins}
                onChange={(e) => setWins(e.target.value)}
                placeholder={isEn ? 'What was your biggest progress or win worth celebrating?' : 'Apa progres terbesar atau hal yang patut diapresiasi?'}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] mb-1">
                {isEn ? '2. Blockers or key lessons' : '2. Hambatan atau pelajaran penting'}
              </label>
              <textarea
                rows={2}
                value={blockers}
                onChange={(e) => setBlockers(e.target.value)}
                placeholder={isEn ? 'What got in the way or needs adjustment?' : 'Apa yang mengganggu fokus atau perlu diperbaiki?'}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] mb-1">
                {isEn ? '3. Top focus for next week (max 3 priorities)' : '3. Fokus utama minggu depan (maksimal 3 prioritas)'}
              </label>
              <textarea
                rows={2}
                value={nextWeekFocus}
                onChange={(e) => setNextWeekFocus(e.target.value)}
                placeholder={isEn ? 'What are the most important outcomes for next week?' : 'Apa hasil terpenting yang ingin dicapai minggu depan?'}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
          </form>
        )}

        {/* Footer navigation */}
        <div className="flex items-center justify-between pt-4 border-t border-[#DCE1F7] dark:border-[#293052]">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2 | 3 | 4) : handleClose())}
            className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{step === 1 ? (isEn ? 'Close' : 'Tutup') : isEn ? 'Back' : 'Sebelumnya'}</span>
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((step + 1) as 1 | 2 | 3 | 4)}
              className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-xs font-semibold cursor-pointer"
            >
              <span>{isEn ? 'Next' : 'Lanjut'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="submit"
              form="weekly-review-form"
              className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-xs font-semibold cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>{isEn ? 'Finish & Save to Journal' : 'Selesaikan & Simpan ke Jurnal'}</span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};
