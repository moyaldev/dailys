import React, { useState } from 'react';
import { Check, Edit2, History, Pin, Plus, Target, Trash2 } from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import { ReminderFields } from '../components/ui/ReminderFields';
import { AttachmentListPreview, AttachmentManager } from '../components/ui/AttachmentManager';
import { AttachmentItem, Goal, GoalMilestone, ReminderConfig } from '../types/lifesync';
import { createTrashItem, formatDate, generateId, getTodayISO, partitionActivities, syncActivityTitles } from '../utils/storage';
import { translateStoredCategory } from '../utils/activitySync';
import { createDefaultReminder, normalizeReminderForSave } from '../utils/reminders';

const GOAL_CARD_ACCENTS = [
  { wrap: 'pastel-amber', bar: 'bg-[#E08724] dark:bg-[#F2C179]' },
  { wrap: 'pastel-sky', bar: 'bg-[#3B9EE8] dark:bg-[#74D2F5]' },
  { wrap: 'pastel-rose', bar: 'bg-[#E24A72] dark:bg-[#F69AB6]' },
  { wrap: 'pastel-sage', bar: 'bg-gradient-to-r from-[#746DF0] to-[#4FB4D6]' },
];

export const GoalsModule: React.FC = () => {
  const { data, updateData, showToast, requestConfirm, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const STATUS_TEXT: Record<Goal['status'], string> = {
    aktif: isEn ? 'Active' : 'Aktif',
    tercapai: isEn ? 'Achieved' : 'Tercapai',
    ditunda: isEn ? 'Paused' : 'Ditunda',
  };
  const [filterTerm, setFilterTerm] = useState<'semua' | 'jangka_pendek' | 'jangka_panjang'>('semua');
  const [filterStatus, setFilterStatus] = useState<'semua' | Goal['status']>('semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [milestoneInputs, setMilestoneInputs] = useState<GoalMilestone[]>([]);
  const [newMilestoneText, setNewMilestoneText] = useState('');
  const [form, setForm] = useState({
    title: '',
    description: '',
    term: 'jangka_pendek' as Goal['term'],
    category: 'Karier',
    targetDate: '',
    reason: '',
    progress: '0',
    nextStep: '',
    status: 'aktif' as Goal['status'],
    progressNote: '',
    pinned: false,
  });
  const [goalReminder, setGoalReminder] = useState<ReminderConfig>(() =>
    createDefaultReminder(getTodayISO(), '09:00', 'weekly', false)
  );
  const [goalAttachments, setGoalAttachments] = useState<AttachmentItem[]>([]);
  const [formError, setFormError] = useState('');

  const [historyGoal, setHistoryGoal] = useState<Goal | null>(null);

  const openCreate = () => {
    setEditingGoal(null);
    setMilestoneInputs([]);
    setNewMilestoneText('');
    setForm({
      title: '',
      description: '',
      term: 'jangka_pendek',
      category: 'Karier',
      targetDate: '',
      reason: '',
      progress: '0',
      nextStep: '',
      status: 'aktif',
      progressNote: '',
      pinned: false,
    });
    setGoalReminder(createDefaultReminder(getTodayISO(), '09:00', 'weekly', false));
    setGoalAttachments([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditingGoal(g);
    setMilestoneInputs(g.milestones ? [...g.milestones] : []);
    setNewMilestoneText('');
    setForm({
      title: g.title,
      description: g.description,
      term: g.term,
      category: g.category,
      targetDate: g.targetDate,
      reason: g.reason,
      progress: String(g.progress),
      nextStep: g.nextStep,
      status: g.status,
      progressNote: '',
      pinned: Boolean(g.pinned),
    });
    setGoalReminder(
      g.reminder
        ? { ...g.reminder }
        : createDefaultReminder(g.targetDate || getTodayISO(), '09:00', 'weekly', false)
    );
    setGoalAttachments(g.attachments ? [...g.attachments] : []);
    setFormError('');
    setModalOpen(true);
  };

  const addMilestoneDraft = () => {
    if (!newMilestoneText.trim()) return;
    setMilestoneInputs((prev) => [
      ...prev,
      { id: generateId(), title: newMilestoneText.trim(), done: false },
    ]);
    setNewMilestoneText('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError(isEn ? 'Goal title is required.' : 'Judul tujuan wajib diisi.');
      return;
    }
    const now = new Date().toISOString();
    const rawPct = Number(form.progress);
    const computedProgress =
      milestoneInputs.length > 0
        ? Math.round((milestoneInputs.filter((m) => m.done).length / milestoneInputs.length) * 100)
        : Math.max(0, Math.min(100, Number.isFinite(rawPct) ? Math.round(rawPct) : 0));

    const finalStatus: Goal['status'] = computedProgress === 100 ? 'tercapai' : form.status;
    const normalizedReminder = normalizeReminderForSave(
      goalReminder,
      form.targetDate || getTodayISO(),
      '09:00'
    );

    if (editingGoal) {
      const changed = computedProgress !== editingGoal.progress || form.progressNote.trim().length > 0;
      const nextHistory = changed
        ? [
            {
              id: generateId(),
              date: now,
              note: form.progressNote.trim() || (isEn ? `Progress updated to ${computedProgress}%` : `Capaian diperbarui menjadi ${computedProgress}%`),
              progress: computedProgress,
            },
            ...(editingGoal.history || []),
          ]
        : editingGoal.history || [];

      const nextTitle = form.title.trim();
      updateData(
        (prev) => ({
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === editingGoal.id
              ? {
                  ...g,
                  title: nextTitle,
                  description: form.description.trim(),
                  term: form.term,
                  category: form.category.trim() || 'Umum',
                  targetDate: form.targetDate,
                  reason: form.reason.trim(),
                  progress: computedProgress,
                  milestones: milestoneInputs,
                  nextStep: form.nextStep.trim(),
                  status: finalStatus,
                  history: nextHistory,
                  attachments: goalAttachments,
                  reminder: normalizedReminder,
                  pinned: form.pinned,
                  updatedAt: now,
                }
              : g
          ),
          activities: syncActivityTitles(prev.activities, editingGoal.id, nextTitle, editingGoal.title, 'goals'),
        }),
        { module: 'goals', action: 'Memperbarui tujuan', title: nextTitle, refId: editingGoal.id, refType: 'goal' }
      );
      showToast(isEn ? 'Goal updated.' : 'Tujuan diperbarui.');
    } else {
      const newGoal: Goal = {
        id: generateId(),
        title: form.title.trim(),
        description: form.description.trim(),
        term: form.term,
        category: form.category.trim() || 'Umum',
        targetDate: form.targetDate,
        reason: form.reason.trim(),
        progress: computedProgress,
        milestones: milestoneInputs,
        nextStep: form.nextStep.trim(),
        status: finalStatus,
        history: [
          {
            id: generateId(),
            date: now,
            note: isEn ? 'Goal created' : 'Tujuan dibuat',
            progress: computedProgress,
          },
        ],
        attachments: goalAttachments,
        reminder: normalizedReminder,
        pinned: form.pinned,
        createdAt: now,
        updatedAt: now,
      };
      updateData(
        (prev) => ({ ...prev, goals: [newGoal, ...prev.goals] }),
        { module: 'goals', action: 'Membuat tujuan', title: newGoal.title, refId: newGoal.id, refType: 'goal' }
      );
      showToast(isEn ? 'New goal added.' : 'Tujuan baru ditambahkan.');
    }
    setModalOpen(false);
  };

  const updateInlineProgress = (goal: Goal, rawValue: string) => {
    const parsed = rawValue === '' ? 0 : Number(rawValue);
    const clamped = Math.max(0, Math.min(100, Number.isFinite(parsed) ? Math.round(parsed) : 0));
    if (clamped === goal.progress) return;
    const now = new Date().toISOString();
    updateData(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goal.id
            ? {
                ...g,
                progress: clamped,
                status: clamped === 100 ? 'tercapai' : g.status === 'tercapai' ? 'aktif' : g.status,
                history: [
                  {
                    id: generateId(),
                    date: now,
                    note: isEn ? `Progress updated to ${clamped}%` : `Capaian diubah menjadi ${clamped}%`,
                    progress: clamped,
                  },
                  ...(g.history || []),
                ],
                updatedAt: now,
              }
            : g
        ),
      }),
      { module: 'goals', action: 'Memperbarui capaian tujuan', title: `${goal.title} (${clamped}%)`, refId: goal.id, refType: 'goal' }
    );
  };

  const toggleMilestoneInline = (goal: Goal, milestoneId: string) => {
    const now = new Date().toISOString();
    const updatedMilestones = goal.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    const doneCount = updatedMilestones.filter((m) => m.done).length;
    const nextProgress =
      updatedMilestones.length > 0 ? Math.round((doneCount / updatedMilestones.length) * 100) : goal.progress;
    const toggled = updatedMilestones.find((m) => m.id === milestoneId);

    updateData(
      (prev) => ({
        ...prev,
        goals: prev.goals.map((g) =>
          g.id === goal.id
            ? {
                ...g,
                milestones: updatedMilestones,
                progress: nextProgress,
                status: nextProgress === 100 ? 'tercapai' : g.status === 'tercapai' ? 'aktif' : g.status,
                history: [
                  {
                    id: generateId(),
                    date: now,
                    note: `${toggled?.done ? (isEn ? 'Completed' : 'Selesai') : isEn ? 'Reopened' : 'Dibuka ulang'}: ${toggled?.title || (isEn ? 'Milestone' : 'Tahapan')}`,
                    progress: nextProgress,
                  },
                  ...(g.history || []),
                ],
                updatedAt: now,
              }
            : g
        ),
      }),
      { module: 'goals', action: 'Memperbarui tahapan tujuan', title: goal.title, refId: goal.id, refType: 'goal' }
    );
  };

  const togglePin = (goal: Goal) => {
    updateData((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === goal.id ? { ...g, pinned: !g.pinned } : g)),
    }));
  };

  const deleteGoal = (goal: Goal) => {
    requestConfirm({
      title: isEn ? 'Delete Goal' : 'Hapus Tujuan',
      message: isEn
        ? `Delete goal "${goal.title}" along with all milestones and history?`
        : `Hapus tujuan "${goal.title}" beserta seluruh tahapan dan riwayatnya?`,
      onConfirm: () => {
        updateData((prev) => {
          const { kept, removed } = partitionActivities(prev.activities, {
            refIds: [goal.id],
            module: 'goals',
            title: goal.title,
          });
          const trashItem = createTrashItem({
            type: 'goal',
            module: 'goals',
            title: goal.title,
            subtitle: `${isEn ? 'Goal' : 'Tujuan'} · ${translateStoredCategory(goal.category, resolvedLanguage)} · ${goal.progress}%`,
            payload: goal,
            related: { activities: removed },
          });
          return {
            ...prev,
            goals: prev.goals.filter((g) => g.id !== goal.id),
            activities: kept,
            trash: [trashItem, ...(prev.trash || [])],
          };
        });
      },
    });
  };

  const filtered = data.goals
    .filter((g) => {
      if (filterTerm !== 'semua' && g.term !== filterTerm) return false;
      if (filterStatus !== 'semua' && g.status !== filterStatus) return false;
      return true;
    })
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF]">
              {isEn ? 'Goals' : 'Tujuan'}
            </h2>
            <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums">
              {data.goals.filter((g) => g.status === 'aktif').length} {isEn ? 'active' : 'aktif'} · {data.goals.filter((g) => g.status === 'tercapai').length} {isEn ? 'done' : 'selesai'}
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="sm:hidden editorial-btn editorial-primary w-9 h-9 p-0 cursor-pointer shrink-0"
            title={isEn ? 'New Goal' : 'Tujuan Baru'}
            aria-label={isEn ? 'New Goal' : 'Tujuan Baru'}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <DropdownSelect
            value={filterTerm}
            onChange={(val) => setFilterTerm(val as typeof filterTerm)}
            ariaLabel={isEn ? 'Filter timeframe' : 'Filter jangka waktu'}
            className="w-full sm:w-auto min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 text-xs font-medium"
            options={[
              { value: 'semua', label: isEn ? 'All Timeframes' : 'Semua Waktu' },
              { value: 'jangka_pendek', label: isEn ? 'Short Term' : 'Jangka Pendek' },
              { value: 'jangka_panjang', label: isEn ? 'Long Term' : 'Jangka Panjang' },
            ]}
          />
          <DropdownSelect
            value={filterStatus}
            onChange={(val) => setFilterStatus(val as typeof filterStatus)}
            ariaLabel={isEn ? 'Filter goal status' : 'Filter status tujuan'}
            className="w-full sm:w-auto min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 text-xs font-medium"
            options={[
              { value: 'semua', label: isEn ? 'All Statuses' : 'Semua Status' },
              { value: 'aktif', label: isEn ? 'Active' : 'Aktif' },
              { value: 'tercapai', label: isEn ? 'Achieved' : 'Tercapai' },
              { value: 'ditunda', label: isEn ? 'Paused' : 'Ditunda' },
            ]}
          />
          <button
            type="button"
            onClick={openCreate}
            className="hidden sm:inline-flex editorial-btn editorial-primary w-10 h-10 p-0 cursor-pointer shrink-0"
            title={isEn ? 'New Goal' : 'Tujuan Baru'}
            aria-label={isEn ? 'New Goal' : 'Tujuan Baru'}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {data.goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title={isEn ? 'No goals yet' : 'Belum ada tujuan'}
          description={isEn ? 'Set targets you want to achieve and track your milestones.' : 'Catat target yang ingin Anda capai beserta progresnya.'}
          actionLabel={isEn ? 'Add Goal' : 'Tambah Tujuan'}
          onAction={openCreate}
        />
      ) : filtered.length === 0 ? (
        <div className="paper-card p-8 sm:p-10 text-center text-xs sm:text-sm text-[#7C82A6] dark:text-[#858CB2]">
          {isEn ? 'No goals match the selected filter.' : 'Tidak ada tujuan yang sesuai filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-stretch">
          {filtered.map((goal, idx) => {
            const hasStages = goal.milestones && goal.milestones.length > 0;
            const palette = GOAL_CARD_ACCENTS[idx % GOAL_CARD_ACCENTS.length];
            const cardTone = idx % 2 === 0 ? 'paper-card' : 'card-tasks-vibrant';
            return (
              <article
                key={goal.id}
                className={`${cardTone} paper-card-hover p-4 sm:p-6 flex flex-col justify-between gap-4 h-full min-w-0 ${
                  goal.pinned ? 'ring-1 ring-[#746DF0]/45 dark:ring-[#9C96FB]/45 border-[#746DF0]/40 dark:border-[#9C96FB]/40' : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${palette.wrap} text-[#14162D] dark:text-[#F0F2FF]`}>
                        {goal.term === 'jangka_pendek' ? (isEn ? 'Short Term' : 'Jangka Pendek') : isEn ? 'Long Term' : 'Jangka Panjang'} · {translateStoredCategory(goal.category, resolvedLanguage)} · {STATUS_TEXT[goal.status]}
                      </span>
                      <h3 className="font-display text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mt-2">
                        {goal.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePin(goal)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                          goal.pinned
                            ? 'text-[#746DF0] bg-[#ECEAFF] dark:bg-[#22244A] dark:text-[#9C96FB]'
                            : 'text-[#7C82A6] hover:text-[#746DF0] hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B]'
                        }`}
                        title={goal.pinned ? (isEn ? 'Unpin' : 'Lepas sematan') : isEn ? 'Pin' : 'Sematkan'}
                        aria-label={goal.pinned ? (isEn ? 'Unpin goal' : 'Lepas sematan tujuan') : isEn ? 'Pin goal' : 'Sematkan tujuan'}
                      >
                        <Pin className={`w-3.5 h-3.5 ${goal.pinned ? 'fill-current' : '-rotate-45'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryGoal(goal)}
                        className="btn-restore-soft w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-all active:scale-90"
                        title={isEn ? 'Progress history' : 'Riwayat perkembangan'}
                        aria-label={isEn ? 'Progress history' : 'Riwayat perkembangan'}
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(goal)}
                        className="btn-edit-icon w-8 h-8 cursor-pointer"
                        aria-label={isEn ? 'Edit goal' : 'Ubah tujuan'}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteGoal(goal)}
                        className="btn-danger-ghost w-8 h-8 cursor-pointer"
                        aria-label={isEn ? 'Delete goal' : 'Hapus tujuan'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {goal.description && (
                    <p className="text-sm text-[#4B5174] dark:text-[#BFC4E2] whitespace-pre-line leading-relaxed">
                      {goal.description}
                    </p>
                  )}

                  <AttachmentListPreview attachments={goal.attachments} compact />

                  {/* Progress Bar + Direct Numeric Edit */}
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                      <span className="text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                        {goal.targetDate ? `${isEn ? 'Target' : 'Target'}: ${formatDate(goal.targetDate, data.settings.dateFormat, resolvedLanguage)}` : isEn ? 'No deadline' : 'Tanpa batas waktu'}
                      </span>
                      {hasStages ? (
                        <span className="font-mono font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                          {goal.progress}%
                        </span>
                      ) : (
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5174] dark:text-[#BFC4E2]">
                          <span className="text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Progress:' : 'Capaian:'}</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={goal.progress}
                            onChange={(e) => updateInlineProgress(goal, e.target.value)}
                            className="editorial-input w-14 sm:w-16 px-2 py-1 text-right font-mono font-bold text-xs tabular-nums"
                            aria-label={isEn ? `Update progress % for ${goal.title}` : `Ubah persen capaian ${goal.title}`}
                          />
                          <span className="font-mono font-bold">%</span>
                        </label>
                      )}
                    </div>
                    <div className="w-full h-2 bg-[#F3F5FF] dark:bg-[#1D223B] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${palette.bar}`}
                        style={{ width: `${goal.progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Tahap Pencapaian */}
                  {hasStages && (
                    <div className="pt-1 space-y-1.5 sm:space-y-2">
                      <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF]">
                        {isEn ? 'Milestones' : 'Tahap Pencapaian'} ({goal.milestones.filter((m) => m.done).length}/{goal.milestones.length})
                      </p>
                      <div className="space-y-1.5">
                        {goal.milestones.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => toggleMilestoneInline(goal, m.id)}
                            className="interactive-row w-full rounded-xl border border-[#DCE1F7] dark:border-[#293052] flex items-center gap-2.5 text-left text-xs px-3.5 py-2 sm:py-2.5 bg-[#F3F5FF] dark:bg-[#1D223B] cursor-pointer"
                          >
                            <span
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                                m.done
                                  ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] border-transparent text-white shadow-xs'
                                  : 'border-[#BFC7EC] dark:border-[#3B4470] bg-white dark:bg-[#161A2E]'
                              }`}
                            >
                              {m.done && <Check className="w-3 h-3" />}
                            </span>
                            <span className={m.done ? 'line-through text-[#7C82A6] dark:text-[#858CB2]' : 'text-[#14162D] dark:text-[#F0F2FF] font-semibold'}>
                              {m.title}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {(goal.reason || goal.nextStep) && (
                  <div className="paper-well px-3.5 py-2.5 rounded-2xl text-xs text-[#4B5174] dark:text-[#BFC4E2] space-y-1">
                    {goal.reason && (
                      <p>
                        <span className="font-semibold text-[#14162D] dark:text-[#F0F2FF]">{isEn ? 'Why:' : 'Alasan:'}</span> {goal.reason}
                      </p>
                    )}
                    {goal.nextStep && (
                      <p>
                        <span className="font-semibold text-[#14162D] dark:text-[#F0F2FF]">{isEn ? 'Next step:' : 'Langkah berikutnya:'}</span> {goal.nextStep}
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? (isEn ? 'Edit Goal' : 'Ubah Tujuan') : isEn ? 'Add New Goal' : 'Tambah Tujuan Baru'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Title *' : 'Judul *'}
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={isEn ? 'Goal title...' : 'Judul tujuan...'}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Status' : 'Status'}
              </label>
              <DropdownSelect
                value={form.status}
                onChange={(val) => setForm({ ...form, status: val as Goal['status'] })}
                ariaLabel={isEn ? 'Status' : 'Status'}
                className="w-full px-3 py-2.5 text-sm"
                options={[
                  { value: 'aktif', label: isEn ? 'Active' : 'Aktif' },
                  { value: 'tercapai', label: isEn ? 'Achieved' : 'Tercapai' },
                  { value: 'ditunda', label: isEn ? 'Paused' : 'Ditunda' },
                ]}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2]">
                {isEn ? 'Content / Description' : 'Isi / Deskripsi'}
              </label>
              <span className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                {form.description.trim() ? form.description.trim().split(/\s+/).length : 0} {isEn ? 'words' : 'kata'}
              </span>
            </div>
            <textarea
              rows={5}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={isEn ? 'Write what you want to achieve, context, or plan...' : 'Tulis detail tujuan, rencana, atau catatan pendukung...'}
              className="editorial-input w-full px-3.5 py-2.5 text-sm leading-relaxed"
            />
          </div>

          <div className={`grid grid-cols-1 ${milestoneInputs.length === 0 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Timeframe' : 'Jangka Waktu'}
              </label>
              <DropdownSelect
                value={form.term}
                onChange={(val) => setForm({ ...form, term: val as Goal['term'] })}
                ariaLabel={isEn ? 'Timeframe' : 'Jangka Waktu'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'jangka_pendek', label: isEn ? 'Short Term' : 'Jangka Pendek' },
                  { value: 'jangka_panjang', label: isEn ? 'Long Term' : 'Jangka Panjang' },
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Target Date' : 'Target Tanggal'}
              </label>
              <input
                type="date"
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            {milestoneInputs.length === 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                  {isEn ? 'Progress (%)' : 'Capaian (%)'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.progress}
                    onChange={(e) => setForm({ ...form, progress: e.target.value })}
                    className="editorial-input w-full px-3 py-2.5 pr-7 text-sm font-mono tabular-nums"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#7C82A6] dark:text-[#858CB2]">%</span>
                </div>
              </div>
            )}
          </div>

          <details className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF]/70 dark:bg-[#1D223B]/70 p-3.5 space-y-3">
            <summary className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer select-none">
              {isEn ? 'More options (category, reason, milestones)' : 'Opsi tambahan (kategori, alasan, tahapan)'}
            </summary>
            <div className="pt-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Category' : 'Kategori'}</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="editorial-input w-full px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Next Step' : 'Langkah Berikutnya'}</label>
                  <input
                    type="text"
                    value={form.nextStep}
                    onChange={(e) => setForm({ ...form, nextStep: e.target.value })}
                    placeholder={isEn ? 'Immediate next step...' : 'Langkah terdekat...'}
                    className="editorial-input w-full px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Reason' : 'Alasan'}</label>
                  <input
                    type="text"
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    placeholder={isEn ? 'Why does this goal matter?' : 'Mengapa tujuan ini penting?'}
                    className="editorial-input w-full px-3.5 py-2 text-sm"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-[#4B5174] dark:text-[#BFC4E2] sm:pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.pinned}
                    onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                    className="rounded accent-[#746DF0] dark:accent-[#9C96FB]"
                  />
                  <span>{isEn ? 'Pin this goal' : 'Sematkan tujuan'}</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                  {isEn ? 'Milestones (auto-calculates %)' : 'Tahap Pencapaian (otomatis hitung %)'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMilestoneText}
                    onChange={(e) => setNewMilestoneText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addMilestoneDraft();
                      }
                    }}
                    placeholder={isEn ? 'Add milestone...' : 'Tambah tahap...'}
                    className="editorial-input flex-1 px-3.5 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={addMilestoneDraft}
                    className="editorial-btn editorial-secondary px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    {isEn ? 'Add' : 'Tambah'}
                  </button>
                </div>
                {milestoneInputs.length > 0 && (
                  <div className="mt-2.5 rounded-2xl border border-[#DCE1F7] dark:border-[#293052] divide-y divide-[#DCE1F7] dark:divide-[#293052] overflow-hidden">
                    {milestoneInputs.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs bg-white dark:bg-[#161A2E]"
                      >
                        <label className="flex items-center gap-2 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={m.done}
                            onChange={() =>
                              setMilestoneInputs((prev) =>
                                prev.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x))
                              )
                            }
                            className="accent-[#746DF0] dark:accent-[#9C96FB]"
                          />
                          <span className={m.done ? 'line-through text-[#7C82A6]' : 'text-[#14162D] dark:text-[#F0F2FF]'}>
                            {m.title}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setMilestoneInputs((prev) => prev.filter((x) => x.id !== m.id))}
                          className="text-[#7C82A6] hover:text-[#E24A72] font-medium cursor-pointer"
                        >
                          {isEn ? 'Delete' : 'Hapus'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {editingGoal && (
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Progress Note' : 'Catatan Perkembangan'}
                  </label>
                  <input
                    type="text"
                    value={form.progressNote}
                    onChange={(e) => setForm({ ...form, progressNote: e.target.value })}
                    placeholder={isEn ? 'Short update note...' : 'Catatan singkat...'}
                    className="editorial-input w-full px-3.5 py-2 text-sm"
                  />
                </div>
              )}
            </div>
          </details>

          <AttachmentManager attachments={goalAttachments} onChange={setGoalAttachments} />

          <ReminderFields
            value={goalReminder}
            onChange={setGoalReminder}
            lang={resolvedLanguage}
            fallbackDate={form.targetDate || getTodayISO()}
            fallbackTime="09:00"
          />

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer"
            >
              {editingGoal ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : isEn ? 'Save Goal' : 'Simpan Tujuan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* History Modal */}
      <Modal
        open={!!historyGoal}
        onClose={() => setHistoryGoal(null)}
        title={historyGoal ? `${isEn ? 'History' : 'Riwayat'}: ${historyGoal.title}` : ''}
      >
        {historyGoal && (
          <div>
            {(!historyGoal.history || historyGoal.history.length === 0) ? (
              <p className="text-sm text-[#7C82A6] dark:text-[#858CB2] text-center py-6">{isEn ? 'No history entries yet.' : 'Belum ada catatan riwayat.'}</p>
            ) : (
              <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                {historyGoal.history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-start justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#14162D] dark:text-[#F0F2FF]">{h.note}</p>
                      <p className="text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums">
                        {formatDate(h.date.slice(0, 10), data.settings.dateFormat, resolvedLanguage)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums shrink-0">
                      {h.progress}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
