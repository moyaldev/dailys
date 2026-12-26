import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Droplets,
  Edit2,
  Flame,
  Moon,
  Pin,
  Plus,
  Repeat,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import { ReminderFields } from '../components/ui/ReminderFields';
import { AttachmentListPreview, AttachmentManager } from '../components/ui/AttachmentManager';
import { AttachmentItem, ExerciseLog, Habit, ReminderConfig, SleepLog, WaterLog } from '../types/lifesync';
import { translateStoredCategory } from '../utils/activitySync';
import { createDefaultReminder, normalizeReminderForSave } from '../utils/reminders';
import {
  addDaysISO,
  calculateHabitCompletionRate,
  calculateHabitStreak,
  createTrashItem,
  formatDate,
  generateId,
  getTodayISO,
  isHabitDueOnDate,
  partitionActivities,
  pruneActivities,
  pruneSuppressionKeysForRefDate,
  syncActivityTitles,
} from '../utils/storage';

const DAY_LABELS_META = [
  { val: 1, id: 'Sen', en: 'Mon' },
  { val: 2, id: 'Sel', en: 'Tue' },
  { val: 3, id: 'Rab', en: 'Wed' },
  { val: 4, id: 'Kam', en: 'Thu' },
  { val: 5, id: 'Jum', en: 'Fri' },
  { val: 6, id: 'Sab', en: 'Sat' },
  { val: 0, id: 'Min', en: 'Sun' },
];

const CATEGORIES = ['Produktivitas', 'Kesehatan', 'Pembelajaran', 'Pengembangan Diri'];

export const HabitsModule: React.FC = () => {
  const { data, updateData, showToast, requestConfirm, quickCreate, setQuickCreate, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const today = getTodayISO();

  const DAY_LABELS = useMemo(
    () => DAY_LABELS_META.map((d) => ({ val: d.val, short: isEn ? d.en : d.id })),
    [isEn]
  );

  const [tab, setTab] = useState<'habits' | 'health'>('habits');
  const [selectedDate, setSelectedDate] = useState(today);
  const [filterCat, setFilterCat] = useState('semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    cue: '',
    category: 'Produktivitas',
    frequency: 'harian' as 'harian' | 'mingguan',
    targetCount: '3',
    activeDays: [1, 2, 3, 4, 5, 6, 0] as number[],
  });
  const [habitReminder, setHabitReminder] = useState<ReminderConfig>(() =>
    createDefaultReminder(today, '08:00', 'daily', false)
  );
  const [habitAttachments, setHabitAttachments] = useState<AttachmentItem[]>([]);
  const [formError, setFormError] = useState('');

  const [targetModal, setTargetModal] = useState(false);
  const [targetForm, setTargetForm] = useState({
    waterMl: String(data.health.targets.waterMl),
    sleepHours: String(data.health.targets.sleepHours),
    exerciseMinutes: String(data.health.targets.exerciseMinutes),
  });

  const [waterModal, setWaterModal] = useState(false);
  const [editingWater, setEditingWater] = useState<WaterLog | null>(null);
  const [waterForm, setWaterForm] = useState({
    date: today,
    amountMl: '250',
  });

  const [sleepModal, setSleepModal] = useState(false);
  const [editingSleep, setEditingSleep] = useState<SleepLog | null>(null);
  const [sleepForm, setSleepForm] = useState({
    date: today,
    hours: '7.5',
    bedtime: '22:30',
    wakeTime: '06:00',
  });

  const [exerciseModal, setExerciseModal] = useState(false);
  const [editingExercise, setEditingExercise] = useState<ExerciseLog | null>(null);
  const [exerciseForm, setExerciseForm] = useState({
    date: today,
    activity: '',
    durationMinutes: '30',
    intensity: 'sedang' as ExerciseLog['intensity'],
  });

  useEffect(() => {
    if (quickCreate === 'habit') {
      setTab('habits');
      openCreate();
      setQuickCreate(null);
    }
  }, [quickCreate, setQuickCreate]);

  const openCreate = () => {
    setEditingHabit(null);
    setForm({
      name: '',
      description: '',
      cue: '',
      category: 'Produktivitas',
      frequency: 'harian',
      targetCount: '3',
      activeDays: [1, 2, 3, 4, 5, 6, 0],
    });
    setHabitReminder(createDefaultReminder(today, '08:00', 'daily', false));
    setHabitAttachments([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (h: Habit) => {
    setEditingHabit(h);
    setForm({
      name: h.name,
      description: h.description,
      cue: h.cue || '',
      category: h.category,
      frequency: h.frequency,
      targetCount: String(h.targetCount || 1),
      activeDays: h.activeDays?.length ? h.activeDays : [1, 2, 3, 4, 5, 6, 0],
    });
    setHabitReminder(
      h.reminder
        ? { ...h.reminder }
        : createDefaultReminder(
            today,
            '08:00',
            h.frequency === 'mingguan' || (h.activeDays?.length && h.activeDays.length < 7)
              ? 'weekly'
              : 'daily',
            false,
            h.activeDays
          )
    );
    setHabitAttachments(h.attachments ? [...h.attachments] : []);
    setFormError('');
    setModalOpen(true);
  };

  const installStarterHabits = () => {
    const now = new Date().toISOString();
    const templates: Habit[] = isEn
      ? [
          {
            id: generateId(),
            name: 'Drink 1 glass of water',
            description: 'Refresh your body after waking up to stay focused.',
            cue: 'Right after waking up',
            category: 'Kesehatan',
            frequency: 'harian',
            targetCount: 1,
            activeDays: [1, 2, 3, 4, 5, 6, 0],
            completedDates: [],
            createdAt: now,
            updatedAt: now,
          },
          {
            id: generateId(),
            name: 'Read for 15 minutes',
            description: 'Build knowledge bit by bit every day.',
            cue: 'After morning tea or coffee',
            category: 'Pembelajaran',
            frequency: 'harian',
            targetCount: 1,
            activeDays: [1, 2, 3, 4, 5, 6, 0],
            completedDates: [],
            createdAt: now,
            updatedAt: now,
          },
          {
            id: generateId(),
            name: 'Write top 3 priorities for tomorrow',
            description: 'End the day with a clear plan ahead.',
            cue: 'After finishing work in the afternoon',
            category: 'Produktivitas',
            frequency: 'harian',
            targetCount: 1,
            activeDays: [1, 2, 3, 4, 5],
            completedDates: [],
            createdAt: now,
            updatedAt: now,
          },
        ]
      : [
          {
            id: generateId(),
            name: 'Minum 1 gelas air putih',
            description: 'Menyegarkan tubuh setelah bangun tidur agar lebih fokus.',
            cue: 'Setelah bangun tidur',
            category: 'Kesehatan',
            frequency: 'harian',
            targetCount: 1,
            activeDays: [1, 2, 3, 4, 5, 6, 0],
            completedDates: [],
            createdAt: now,
            updatedAt: now,
          },
          {
            id: generateId(),
            name: 'Membaca 15 menit',
            description: 'Menambah wawasan sedikit demi sedikit setiap hari.',
            cue: 'Setelah minum teh atau kopi pagi',
            category: 'Pembelajaran',
            frequency: 'harian',
            targetCount: 1,
            activeDays: [1, 2, 3, 4, 5, 6, 0],
            completedDates: [],
            createdAt: now,
            updatedAt: now,
          },
          {
            id: generateId(),
            name: 'Catat 3 hal utama untuk besok',
            description: 'Menutup hari dengan rencana kegiatan yang jelas.',
            cue: 'Setelah selesai bekerja sore hari',
            category: 'Produktivitas',
            frequency: 'harian',
            targetCount: 1,
            activeDays: [1, 2, 3, 4, 5],
            completedDates: [],
            createdAt: now,
            updatedAt: now,
          },
        ];
    updateData(
      (prev) => ({ ...prev, habits: [...prev.habits, ...templates] }),
      {
        module: 'habits',
        action: 'Memasang contoh kebiasaan',
        title: isEn ? '3 Morning Routines' : '3 Rutinitas Pagi',
      }
    );
    showToast(isEn ? '3 starter morning routines added.' : '3 contoh rutinitas pagi berhasil ditambahkan.');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError(isEn ? 'Habit name is required.' : 'Nama kebiasaan wajib diisi.');
      return;
    }
    if (form.frequency === 'harian' && form.activeDays.length === 0) {
      setFormError(isEn ? 'Select at least one active day.' : 'Pilih minimal satu hari aktif.');
      return;
    }
    const targetCount = Math.max(1, Number(form.targetCount) || 1);
    const now = new Date().toISOString();
    const normalizedReminder = normalizeReminderForSave(habitReminder, today, '08:00');

    if (editingHabit) {
      const nextName = form.name.trim();
      updateData(
        (prev) => ({
          ...prev,
          habits: prev.habits.map((h) =>
            h.id === editingHabit.id
              ? {
                  ...h,
                  name: nextName,
                  description: form.description.trim(),
                  cue: form.cue.trim(),
                  category: form.category,
                  frequency: form.frequency,
                  targetCount: form.frequency === 'harian' ? 1 : targetCount,
                  activeDays: form.activeDays,
                  attachments: habitAttachments,
                  reminder: normalizedReminder,
                  updatedAt: now,
                }
              : h
          ),
          activities: syncActivityTitles(prev.activities, editingHabit.id, nextName, editingHabit.name, 'habits'),
        }),
        { module: 'habits', action: 'Memperbarui kebiasaan', title: nextName, refId: editingHabit.id, refType: 'habit' }
      );
      showToast(isEn ? 'Habit updated.' : 'Kebiasaan diperbarui.');
    } else {
      const newHabit: Habit = {
        id: generateId(),
        name: form.name.trim(),
        description: form.description.trim(),
        cue: form.cue.trim(),
        category: form.category,
        frequency: form.frequency,
        targetCount: form.frequency === 'harian' ? 1 : targetCount,
        activeDays: form.activeDays,
        completedDates: [],
        attachments: habitAttachments,
        reminder: normalizedReminder,
        createdAt: now,
        updatedAt: now,
      };
      updateData(
        (prev) => ({ ...prev, habits: [...prev.habits, newHabit] }),
        { module: 'habits', action: 'Membuat kebiasaan', title: newHabit.name, refId: newHabit.id, refType: 'habit' }
      );
      showToast(isEn ? 'New habit added.' : 'Kebiasaan baru ditambahkan.');
    }
    setModalOpen(false);
  };

  const toggleDateCompletion = (habit: Habit, dateISO: string) => {
    const exists = habit.completedDates.includes(dateISO);
    const nextDates = exists
      ? habit.completedDates.filter((d) => d !== dateISO)
      : [...habit.completedDates, dateISO].sort();
    updateData(
      (prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === habit.id
            ? { ...h, completedDates: nextDates, updatedAt: new Date().toISOString() }
            : h
        ),
        activities: exists
          ? pruneActivities(prev.activities, {
              refIds: [habit.id],
              module: 'habits',
              title: habit.name,
              actionPrefixes: ['Menandai kebiasaan', 'Tandai kebiasaan'],
            })
          : prev.activities,
        suppressedActivities: !exists
          ? pruneSuppressionKeysForRefDate(prev.suppressedActivities, habit.id, selectedDate)
          : prev.suppressedActivities,
      }),
      !exists
        ? {
            module: 'habits',
            action: 'Menandai kebiasaan selesai',
            title: habit.name,
            refId: habit.id,
            refType: 'habit',
          }
        : undefined
    );
  };

  const togglePin = (habit: Habit) => {
    updateData((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === habit.id ? { ...h, pinned: !h.pinned } : h
      ),
    }));
  };

  const deleteHabit = (habit: Habit) => {
    requestConfirm({
      title: isEn ? 'Delete Habit' : 'Hapus Kebiasaan',
      message: isEn
        ? `Delete habit "${habit.name}" and all its logs?`
        : `Hapus kebiasaan "${habit.name}" beserta seluruh catatannya?`,
      onConfirm: () => {
        updateData((prev) => {
          const { kept, removed } = partitionActivities(prev.activities, {
            refIds: [habit.id],
            module: 'habits',
            title: habit.name,
          });
          const trashItem = createTrashItem({
            type: 'habit',
            module: 'habits',
            title: habit.name,
            subtitle: isEn
              ? `Habit · ${translateStoredCategory(habit.category, resolvedLanguage)}`
              : `Kebiasaan · ${habit.category}`,
            payload: habit,
            related: { activities: removed },
          });
          return {
            ...prev,
            habits: prev.habits.filter((h) => h.id !== habit.id),
            activities: kept,
            trash: [trashItem, ...(prev.trash || [])],
          };
        });
      },
    });
  };

  const addWater = (amountMl: number) => {
    const entry: WaterLog = {
      id: generateId(),
      date: selectedDate,
      amountMl,
      createdAt: new Date().toISOString(),
    };
    updateData(
      (prev) => ({
        ...prev,
        health: { ...prev.health, waterLogs: [entry, ...prev.health.waterLogs] },
      }),
      { module: 'habits', action: 'Minum air', title: `+${amountMl} ml`, refId: entry.id, refType: 'water' }
    );
    showToast(isEn ? `+${amountMl} ml water logged.` : `+${amountMl} ml air dicatat.`);
  };

  const openWaterCreate = () => {
    setEditingWater(null);
    setWaterForm({ date: selectedDate, amountMl: '250' });
    setWaterModal(true);
  };

  const openWaterEdit = (w: WaterLog) => {
    setEditingWater(w);
    setWaterForm({ date: w.date, amountMl: String(w.amountMl) });
    setWaterModal(true);
  };

  const saveWater = (e: React.FormEvent) => {
    e.preventDefault();
    const amountMl = Math.max(10, Number(waterForm.amountMl) || 0);
    if (editingWater) {
      updateData(
        (prev) => ({
          ...prev,
          health: {
            ...prev.health,
            waterLogs: prev.health.waterLogs.map((w) =>
              w.id === editingWater.id ? { ...w, date: waterForm.date, amountMl } : w
            ),
          },
          activities: syncActivityTitles(prev.activities, editingWater.id, `${amountMl} ml`, `${editingWater.amountMl} ml`, 'habits'),
        }),
        { module: 'habits', action: 'Memperbarui catatan air minum', title: `${amountMl} ml`, refId: editingWater.id, refType: 'water' }
      );
      showToast(isEn ? 'Water log updated.' : 'Catatan air minum diperbarui.');
    } else {
      const entry: WaterLog = {
        id: generateId(),
        date: waterForm.date,
        amountMl,
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          health: { ...prev.health, waterLogs: [entry, ...prev.health.waterLogs] },
        }),
        { module: 'habits', action: 'Mencatat air minum', title: `${amountMl} ml`, refId: entry.id, refType: 'water' }
      );
      showToast(isEn ? 'Water log saved.' : 'Catatan air minum tersimpan.');
    }
    setWaterModal(false);
  };

  const deleteWater = (w: WaterLog) => {
    requestConfirm({
      title: isEn ? 'Delete Water Log' : 'Hapus Catatan Air Minum',
      message: isEn
        ? `Delete ${w.amountMl} ml water log on ${formatDate(w.date, data.settings.dateFormat, resolvedLanguage)}?`
        : `Hapus catatan minum ${w.amountMl} ml pada ${formatDate(w.date, data.settings.dateFormat, resolvedLanguage)}?`,
      onConfirm: () => {
        updateData((prev) => {
          const { kept, removed } = partitionActivities(prev.activities, {
            refIds: [w.id],
            module: 'habits',
            title: `${w.amountMl} ml`,
          });
          const trashItem = createTrashItem({
            type: 'water',
            module: 'habits',
            title: `${w.amountMl} ml`,
            subtitle: isEn
              ? `Water Intake · ${formatDate(w.date, data.settings.dateFormat, resolvedLanguage)}`
              : `Air Minum · ${formatDate(w.date, data.settings.dateFormat, resolvedLanguage)}`,
            payload: w,
            related: { activities: removed },
          });
          return {
            ...prev,
            health: {
              ...prev.health,
              waterLogs: prev.health.waterLogs.filter((x) => x.id !== w.id),
            },
            activities: kept,
            trash: [trashItem, ...(prev.trash || [])],
          };
        });
      },
    });
  };

  const saveTargets = (e: React.FormEvent) => {
    e.preventDefault();
    const waterMl = Math.max(500, Number(targetForm.waterMl) || 2000);
    const sleepHours = Math.max(4, Math.min(14, Number(targetForm.sleepHours) || 8));
    const exerciseMinutes = Math.max(5, Number(targetForm.exerciseMinutes) || 30);
    updateData(
      (prev) => ({
        ...prev,
        health: { ...prev.health, targets: { waterMl, sleepHours, exerciseMinutes } },
      }),
      { module: 'habits', action: 'Memperbarui target kesehatan', title: `${waterMl}ml / ${sleepHours}${isEn ? 'h' : 'j'}` }
    );
    setTargetModal(false);
    showToast(isEn ? 'Health targets updated.' : 'Target kesehatan diperbarui.');
  };

  const openSleepCreate = () => {
    setEditingSleep(null);
    setSleepForm({ date: selectedDate, hours: '7.5', bedtime: '22:30', wakeTime: '06:00' });
    setSleepModal(true);
  };

  const openSleepEdit = (s: SleepLog) => {
    setEditingSleep(s);
    setSleepForm({
      date: s.date,
      hours: String(s.hours),
      bedtime: s.bedtime,
      wakeTime: s.wakeTime,
    });
    setSleepModal(true);
  };

  const saveSleep = (e: React.FormEvent) => {
    e.preventDefault();
    const hours = Math.max(0.5, Math.min(24, Number(sleepForm.hours) || 0));
    if (editingSleep) {
      updateData(
        (prev) => ({
          ...prev,
          health: {
            ...prev.health,
            sleepLogs: prev.health.sleepLogs.map((s) =>
              s.id === editingSleep.id
                ? { ...s, date: sleepForm.date, hours, bedtime: sleepForm.bedtime, wakeTime: sleepForm.wakeTime }
                : s
            ),
          },
          activities: syncActivityTitles(prev.activities, editingSleep.id, `${hours} jam`, `${editingSleep.hours} jam`, 'habits'),
        }),
        { module: 'habits', action: 'Memperbarui catatan tidur', title: `${hours} jam`, refId: editingSleep.id, refType: 'sleep' }
      );
      showToast(isEn ? 'Sleep log updated.' : 'Catatan tidur diperbarui.');
    } else {
      const entry: SleepLog = {
        id: generateId(),
        date: sleepForm.date,
        hours,
        bedtime: sleepForm.bedtime,
        wakeTime: sleepForm.wakeTime,
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          health: { ...prev.health, sleepLogs: [entry, ...prev.health.sleepLogs] },
        }),
        { module: 'habits', action: 'Mencatat tidur', title: `${hours} jam`, refId: entry.id, refType: 'sleep' }
      );
      showToast(isEn ? 'Sleep log saved.' : 'Catatan tidur tersimpan.');
    }
    setSleepModal(false);
  };

  const deleteSleep = (s: SleepLog) => {
    requestConfirm({
      title: isEn ? 'Delete Sleep Log' : 'Hapus Catatan Tidur',
      message: isEn
        ? `Delete ${s.hours} hrs sleep log on ${formatDate(s.date, data.settings.dateFormat, resolvedLanguage)}?`
        : `Hapus catatan tidur ${s.hours} jam pada ${formatDate(s.date, data.settings.dateFormat, resolvedLanguage)}?`,
      onConfirm: () => {
        updateData((prev) => {
          const { kept, removed } = partitionActivities(prev.activities, {
            refIds: [s.id],
            module: 'habits',
            title: `${s.hours} jam`,
          });
          const trashItem = createTrashItem({
            type: 'sleep',
            module: 'habits',
            title: `${s.hours} ${isEn ? 'hrs' : 'jam'}`,
            subtitle: isEn
              ? `Sleep · ${formatDate(s.date, data.settings.dateFormat, resolvedLanguage)}`
              : `Tidur · ${formatDate(s.date, data.settings.dateFormat, resolvedLanguage)}`,
            payload: s,
            related: { activities: removed },
          });
          return {
            ...prev,
            health: { ...prev.health, sleepLogs: prev.health.sleepLogs.filter((x) => x.id !== s.id) },
            activities: kept,
            trash: [trashItem, ...(prev.trash || [])],
          };
        });
      },
    });
  };

  const openExerciseCreate = () => {
    setEditingExercise(null);
    setExerciseForm({ date: selectedDate, activity: '', durationMinutes: '30', intensity: 'sedang' });
    setExerciseModal(true);
  };

  const openExerciseEdit = (ex: ExerciseLog) => {
    setEditingExercise(ex);
    setExerciseForm({
      date: ex.date,
      activity: ex.activity,
      durationMinutes: String(ex.durationMinutes),
      intensity: ex.intensity,
    });
    setExerciseModal(true);
  };

  const saveExercise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exerciseForm.activity.trim()) return;
    const durationMinutes = Math.max(1, Number(exerciseForm.durationMinutes) || 15);
    const nextLabel = `${exerciseForm.activity.trim()} (${durationMinutes} mnt)`;
    if (editingExercise) {
      updateData(
        (prev) => ({
          ...prev,
          health: {
            ...prev.health,
            exerciseLogs: prev.health.exerciseLogs.map((ex) =>
              ex.id === editingExercise.id
                ? {
                    ...ex,
                    date: exerciseForm.date,
                    activity: exerciseForm.activity.trim(),
                    durationMinutes,
                    intensity: exerciseForm.intensity,
                  }
                : ex
            ),
          },
          activities: syncActivityTitles(
            prev.activities,
            editingExercise.id,
            nextLabel,
            `${editingExercise.activity} (${editingExercise.durationMinutes} mnt)`,
            'habits'
          ),
        }),
        { module: 'habits', action: 'Memperbarui catatan olahraga', title: nextLabel, refId: editingExercise.id, refType: 'exercise' }
      );
      showToast(isEn ? 'Workout log updated.' : 'Catatan olahraga diperbarui.');
    } else {
      const entry: ExerciseLog = {
        id: generateId(),
        date: exerciseForm.date,
        activity: exerciseForm.activity.trim(),
        durationMinutes,
        intensity: exerciseForm.intensity,
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          health: { ...prev.health, exerciseLogs: [entry, ...prev.health.exerciseLogs] },
        }),
        { module: 'habits', action: 'Mencatat olahraga', title: `${entry.activity} (${durationMinutes} mnt)`, refId: entry.id, refType: 'exercise' }
      );
      showToast(isEn ? 'Workout activity logged.' : 'Aktivitas olahraga tercatat.');
    }
    setExerciseModal(false);
  };

  const deleteExercise = (ex: ExerciseLog) => {
    requestConfirm({
      title: isEn ? 'Delete Workout Log' : 'Hapus Catatan Olahraga',
      message: isEn
        ? `Delete "${ex.activity}" (${ex.durationMinutes} min)?`
        : `Hapus aktivitas "${ex.activity}" (${ex.durationMinutes} menit)?`,
      onConfirm: () => {
        updateData((prev) => {
          const label = `${ex.activity} (${ex.durationMinutes} mnt)`;
          const { kept, removed } = partitionActivities(prev.activities, {
            refIds: [ex.id],
            module: 'habits',
            title: label,
          });
          const trashItem = createTrashItem({
            type: 'exercise',
            module: 'habits',
            title: `${ex.activity} (${ex.durationMinutes} ${isEn ? 'min' : 'mnt'})`,
            subtitle: isEn
              ? `Workout · ${formatDate(ex.date, data.settings.dateFormat, resolvedLanguage)}`
              : `Olahraga · ${formatDate(ex.date, data.settings.dateFormat, resolvedLanguage)}`,
            payload: ex,
            related: { activities: removed },
          });
          return {
            ...prev,
            health: {
              ...prev.health,
              exerciseLogs: prev.health.exerciseLogs.filter((x) => x.id !== ex.id),
            },
            activities: kept,
            trash: [trashItem, ...(prev.trash || [])],
          };
        });
      },
    });
  };

  const filteredHabits = useMemo(() => {
    return data.habits
      .filter((h) => filterCat === 'semua' || h.category === filterCat)
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [data.habits, filterCat]);

  const last30Days = useMemo(() => {
    return Array.from({ length: 30 }, (_, idx) => addDaysISO(today, idx - 29));
  }, [today]);

  const overallTodayDone = data.habits.filter(
    (h) => isHabitDueOnDate(h, selectedDate) && h.completedDates.includes(selectedDate)
  ).length;
  const overallTodayDue = data.habits.filter((h) => isHabitDueOnDate(h, selectedDate)).length;

  const waterSelected = data.health.waterLogs
    .filter((w) => w.date === selectedDate)
    .reduce((a, w) => a + w.amountMl, 0);
  const sleepSelected = data.health.sleepLogs.find((s) => s.date === selectedDate);
  const exerciseSelected = data.health.exerciseLogs
    .filter((ex) => ex.date === selectedDate)
    .reduce((a, ex) => a + ex.durationMinutes, 0);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF]">
            {isEn ? 'Habits' : 'Kebiasaan'}
          </h2>
          <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums truncate">
            {overallTodayDone}/{overallTodayDue} · {waterSelected} ml
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            type="date"
            value={selectedDate}
            max={today}
            onChange={(e) => setSelectedDate(e.target.value || today)}
            className="editorial-input min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs"
            aria-label={isEn ? 'Select date' : 'Pilih tanggal'}
          />
          {tab === 'habits' ? (
            <button
              type="button"
              onClick={openCreate}
              className="editorial-btn editorial-primary w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer shrink-0"
              title={isEn ? 'New Habit' : 'Kebiasaan Baru'}
              aria-label={isEn ? 'New Habit' : 'Kebiasaan Baru'}
            >
              <Plus className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTargetForm({
                  waterMl: String(data.health.targets.waterMl),
                  sleepHours: String(data.health.targets.sleepHours),
                  exerciseMinutes: String(data.health.targets.exerciseMinutes),
                });
                setTargetModal(true);
              }}
              className="editorial-btn btn-edit w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer shrink-0"
              title={isEn ? 'Set Targets' : 'Atur Target'}
              aria-label={isEn ? 'Set Targets' : 'Atur Target'}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className={tab === 'habits' ? 'grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:justify-between sm:gap-3' : 'flex items-center justify-between gap-2.5'}>
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
          <label htmlFor="habits-tab-select" className="text-[11px] sm:text-xs font-semibold text-[#7C82A6] dark:text-[#858CB2] shrink-0">
            {isEn ? 'Section' : 'Bagian'}
          </label>
          <DropdownSelect
            id="habits-tab-select"
            value={tab}
            onChange={(val) => setTab(val as 'habits' | 'health')}
            ariaLabel={isEn ? 'Section' : 'Bagian'}
            className="w-full sm:w-auto px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold"
            options={[
              { value: 'habits', label: isEn ? 'Daily Habits' : 'Kebiasaan' },
              { value: 'health', label: isEn ? 'Health & Hydration' : 'Kesehatan' },
            ]}
          />
        </div>

        {tab === 'habits' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
            <span className="text-[11px] sm:hidden font-semibold text-[#7C82A6] dark:text-[#858CB2]">
              {isEn ? 'Category' : 'Kategori'}
            </span>
            <DropdownSelect
              value={filterCat}
              onChange={(val) => setFilterCat(val)}
              ariaLabel={isEn ? 'Filter category' : 'Filter kategori'}
              className="w-full sm:w-auto px-3 sm:px-3.5 py-2 text-xs sm:text-sm"
              options={[
                { value: 'semua', label: isEn ? 'All Categories' : 'Semua Kategori' },
                ...CATEGORIES.map((c) => ({
                  value: c,
                  label: translateStoredCategory(c, resolvedLanguage),
                })),
              ]}
            />
          </div>
        )}
      </div>

      {tab === 'habits' ? (
        <div className="space-y-4">
          {data.habits.length === 0 ? (
            <div className="space-y-4">
              <EmptyState
                icon={Repeat}
                title={isEn ? 'No habits yet' : 'Belum ada kebiasaan'}
                description={isEn ? 'Start with 1 small daily routine.' : 'Mulai dari 1 rutinitas kecil setiap hari.'}
                actionLabel={isEn ? 'Add Habit' : 'Tambah Kebiasaan'}
                onAction={openCreate}
              />
              <div className="text-center">
                <button
                  type="button"
                  onClick={installStarterHabits}
                  className="editorial-btn btn-restore-soft px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  {isEn ? 'Add 3 Starter Routines' : 'Pasang 3 Contoh Rutinitas'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
                {filteredHabits.map((habit) => {
                  const streak = calculateHabitStreak(habit);
                  const rate30 = calculateHabitCompletionRate(habit, 30);
                  const isDone = habit.completedDates.includes(selectedDate);
                  const dueSelected = isHabitDueOnDate(habit, selectedDate);
                  const last7 = Array.from({ length: 7 }, (_, i) => addDaysISO(today, i - 6));
                  const totalCompleted = habit.completedDates.length;
                  const auto66Pct = Math.min(100, Math.round((totalCompleted / 66) * 100));

                  return (
                    <div
                      key={habit.id}
                      className={`paper-card paper-card-hover p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 h-full min-w-0 ${
                        habit.pinned ? 'ring-1 ring-[#746DF0]/45 dark:ring-[#9C96FB]/45 border-[#746DF0]/40 dark:border-[#9C96FB]/40' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
                        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleDateCompletion(habit, selectedDate)}
                            className={`mt-0.5 w-6 h-6 rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-all active:scale-90 cursor-pointer ${
                              isDone
                                ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] border-transparent text-white shadow-xs'
                                : 'border-[#BFC7EC] dark:border-[#3B4470] hover:border-[#746DF0] dark:hover:border-[#9C96FB]'
                            }`}
                            aria-label={isEn ? `Mark ${habit.name}` : `Tandai ${habit.name}`}
                          >
                            {isDone ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <span className="w-2 h-2 rounded-full bg-[#BFC7EC] dark:bg-[#3B4470]" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                              {habit.name}
                            </h3>
                            <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5">
                              {translateStoredCategory(habit.category, resolvedLanguage)} ·{' '}
                              {habit.frequency === 'harian'
                                ? isEn ? 'Daily' : 'Harian'
                                : isEn ? `Weekly (${habit.targetCount}x/wk)` : `Mingguan (${habit.targetCount}x/mgg)`}
                              {!dueSelected && (isEn ? ' · Off today' : ' · Libur hari ini')}
                            </p>
                            {habit.cue && (
                              <p className="text-xs font-medium text-[#746DF0] dark:text-[#9C96FB] mt-1">
                                {isEn ? 'Cue' : 'Pemicu'}: {habit.cue}
                              </p>
                            )}
                            {habit.description && (
                              <p className="text-xs text-[#4B5174] dark:text-[#BFC4E2] mt-1">
                                {habit.description}
                              </p>
                            )}
                            <AttachmentListPreview attachments={habit.attachments} compact />
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePin(habit)}
                            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                              habit.pinned
                                ? 'text-[#746DF0] bg-[#ECEAFF] dark:bg-[#22244A] dark:text-[#9C96FB]'
                                : 'text-[#7C82A6] hover:text-[#746DF0] hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B]'
                            }`}
                            title={habit.pinned ? (isEn ? 'Unpin' : 'Lepas sematan') : isEn ? 'Pin' : 'Sematkan'}
                            aria-label={habit.pinned ? (isEn ? 'Unpin habit' : 'Lepas sematan kebiasaan') : isEn ? 'Pin habit' : 'Sematkan kebiasaan'}
                          >
                            <Pin className={`w-3.5 h-3.5 ${habit.pinned ? 'fill-current' : '-rotate-45'}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(habit)}
                            className="btn-edit-icon w-8 h-8 cursor-pointer"
                            aria-label={isEn ? 'Edit habit' : 'Ubah kebiasaan'}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteHabit(habit)}
                            className="btn-danger-ghost w-8 h-8 cursor-pointer"
                            aria-label={isEn ? 'Delete habit' : 'Hapus kebiasaan'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* 66-Day Habit Formation Progress */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                          <span>{isEn ? '66-day target' : 'Target 66 hari'}</span>
                          <span className="font-mono font-semibold text-[#14162D] dark:text-[#F0F2FF]">
                            {Math.min(66, totalCompleted)}/66 ({auto66Pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2 bg-[#F3F5FF] dark:bg-[#1D223B] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#746DF0] to-[#4FB4D6] rounded-full transition-all duration-300"
                            style={{ width: `${auto66Pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="pt-3 sm:pt-4 border-t border-[#DCE1F7] dark:border-[#293052] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                        <div className="flex items-center gap-1 sm:gap-1.5">
                          {last7.map((dISO) => {
                            const checked = habit.completedDates.includes(dISO);
                            const dayLetter = new Date(dISO + 'T00:00:00').toLocaleDateString(isEn ? 'en-US' : 'id-ID', {
                              weekday: 'narrow',
                            });
                            return (
                              <button
                                key={dISO}
                                type="button"
                                onClick={() => toggleDateCompletion(habit, dISO)}
                                title={formatDate(dISO, data.settings.dateFormat, resolvedLanguage)}
                                className={`w-7 h-7 rounded-full text-[11px] font-semibold flex items-center justify-center transition-all hover:scale-105 active:scale-90 cursor-pointer ${
                                  checked
                                    ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] text-white shadow-xs'
                                    : 'bg-[#F3F5FF] dark:bg-[#1D223B] text-[#7C82A6] dark:text-[#858CB2] hover:bg-[#ECEAFF] dark:hover:bg-[#22244A]'
                                }`}
                              >
                                {dayLetter}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-2.5 sm:gap-3 text-xs tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#E08724] dark:text-[#F2C179]">
                            <Flame className="w-3.5 h-3.5" />
                            {streak}{isEn ? 'd' : 'h'}
                          </span>
                          <span className="font-mono text-[#4B5174] dark:text-[#BFC4E2]">
                            {rate30}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Kalender Konsistensi 30 Hari */}
              <div className="card-habits-vibrant p-5 sm:p-6">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mb-3.5 sm:mb-4">
                  {isEn ? '30-Day Consistency' : 'Konsistensi 30 Hari'}
                </h3>
                <div className="grid grid-cols-6 sm:grid-cols-10 gap-2 sm:gap-2.5 w-full">
                  {last30Days.map((dISO) => {
                    const due = data.habits.filter((h) => isHabitDueOnDate(h, dISO));
                    const done = due.filter((h) => h.completedDates.includes(dISO));
                    const ratio = due.length > 0 ? done.length / due.length : 0;
                    const dayNumber = new Date(dISO + 'T00:00:00').getDate();
                    const cellClass =
                      ratio === 0
                        ? 'bg-[#F3F5FF] dark:bg-[#1D223B] text-[#7C82A6] dark:text-[#858CB2]'
                        : ratio < 0.4
                        ? 'bg-[#FFE6EE] dark:bg-[#311A28] text-[#B83259] dark:text-[#F69AB6]'
                        : ratio < 0.8
                        ? 'bg-[#DFECFE] dark:bg-[#192842] text-[#285B8E] dark:text-[#87BAFA]'
                        : 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] text-white shadow-xs';
                    return (
                      <button
                        key={dISO}
                        type="button"
                        onClick={() => setSelectedDate(dISO)}
                        title={`${formatDate(dISO, data.settings.dateFormat, resolvedLanguage)}: ${done.length}/${due.length} ${isEn ? 'done' : 'selesai'}`}
                        className={`interactive-tile h-8 sm:h-9 w-full rounded-xl text-xs font-mono font-semibold flex items-center justify-center tabular-nums cursor-pointer ${cellClass} ${
                          selectedDate === dISO ? 'ring-2 ring-[#746DF0] dark:ring-[#9C96FB] ring-offset-1 dark:ring-offset-[#161A2E]' : ''
                        }`}
                        aria-label={`${dISO}: ${done.length} ${isEn ? 'of' : 'dari'} ${due.length}`}
                      >
                        {dayNumber}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        /* TAB: Cek Kesehatan Harian */
        <div className="space-y-5 sm:space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
            {/* Air Minum */}
            <div className="pastel-sky p-4 sm:p-6 flex flex-col justify-between gap-4 h-full min-w-0">
              <div>
                <div className="flex items-center justify-between text-xs text-[#285B8E] dark:text-[#87BAFA]">
                  <span className="font-semibold">{isEn ? 'Daily Water Intake' : 'Air Minum Harian'}</span>
                  <span className="w-8 h-8 rounded-full bg-white/85 dark:bg-[#161A2E]/80 text-[#3B9EE8] dark:text-[#74D2F5] flex items-center justify-center shadow-xs">
                    <Droplets className="w-4 h-4" />
                  </span>
                </div>
                <p className="text-xl sm:text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2 tabular-nums">
                  {waterSelected} ml
                </p>
                <p className="text-xs text-[#4B5174] dark:text-[#BFC4E2] tabular-nums">
                  {isEn ? 'Target' : 'Target'}: {data.health.targets.waterMl} ml
                </p>
              <div className="w-full h-1.5 bg-white/65 dark:bg-black/25 rounded-full mt-2.5 sm:mt-3 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#4FB4D6] to-[#746DF0] rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round((waterSelected / data.health.targets.waterMl) * 100))}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => addWater(250)}
                  className="editorial-btn btn-water flex-1 py-2 text-xs font-semibold cursor-pointer"
                >
                  +250 ml
                </button>
                <button
                  type="button"
                  onClick={() => addWater(500)}
                  className="editorial-btn btn-water flex-1 py-2 text-xs font-semibold cursor-pointer"
                >
                  +500 ml
                </button>
                <button
                  type="button"
                  onClick={openWaterCreate}
                  className="editorial-btn editorial-secondary px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {isEn ? 'Custom' : 'Manual'}
                </button>
              </div>
            </div>

            {/* Tidur */}
            <div className="pastel-amber p-4 sm:p-6 flex flex-col justify-between gap-4 h-full min-w-0">
              <div>
                <div className="flex items-center justify-between text-xs text-[#7D4B16] dark:text-[#F2C179]">
                  <span className="font-semibold">{isEn ? 'Sleep' : 'Tidur'}</span>
                  <span className="w-8 h-8 rounded-full bg-white/85 dark:bg-[#161A2E]/80 text-[#E08724] dark:text-[#F2C179] flex items-center justify-center shadow-xs">
                    <Moon className="w-4 h-4" />
                  </span>
                </div>
                <p className="text-xl sm:text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2 tabular-nums">
                  {sleepSelected ? `${sleepSelected.hours} ${isEn ? 'hrs' : 'jam'}` : '—'}
                </p>
                <p className="text-xs text-[#4B5174] dark:text-[#BFC4E2] tabular-nums">
                  {sleepSelected
                    ? `${sleepSelected.bedtime} – ${sleepSelected.wakeTime}`
                    : `${isEn ? 'Target' : 'Target'} ${data.health.targets.sleepHours} ${isEn ? 'hrs' : 'jam'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={openSleepCreate}
                className="editorial-btn editorial-primary w-full py-2 text-xs font-semibold cursor-pointer"
              >
                {isEn ? 'Log Sleep' : 'Catat Tidur'}
              </button>
            </div>

            {/* Olahraga */}
            <div className="pastel-sage p-4 sm:p-6 flex flex-col justify-between gap-4 h-full min-w-0">
              <div>
                <div className="flex items-center justify-between text-xs text-[#0B6E64] dark:text-[#6DE2D5]">
                  <span className="font-semibold">{isEn ? 'Workout' : 'Olahraga'}</span>
                  <span className="w-8 h-8 rounded-full bg-white/85 dark:bg-[#161A2E]/80 text-[#0D9D8E] dark:text-[#6DE2D5] flex items-center justify-center shadow-xs">
                    <Activity className="w-4 h-4" />
                  </span>
                </div>
                <p className="text-xl sm:text-2xl font-bold font-mono text-[#14162D] dark:text-[#F0F2FF] mt-1.5 sm:mt-2 tabular-nums">
                  {exerciseSelected} {isEn ? 'min' : 'menit'}
                </p>
                <p className="text-xs text-[#4B5174] dark:text-[#BFC4E2] tabular-nums">
                  {isEn ? 'Target' : 'Target'} {data.health.targets.exerciseMinutes} {isEn ? 'min' : 'menit'}
                </p>
                <div className="w-full h-1.5 bg-white/65 dark:bg-black/25 rounded-full mt-2.5 sm:mt-3 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#0D9D8E] to-[#4FB4D6] rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round((exerciseSelected / data.health.targets.exerciseMinutes) * 100))}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={openExerciseCreate}
                className="editorial-btn editorial-primary w-full py-2 text-xs font-semibold cursor-pointer"
              >
                {isEn ? 'Log Workout' : 'Catat Olahraga'}
              </button>
            </div>
          </div>

          {/* Riwayat Kesehatan */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
            {/* Riwayat Air Minum */}
            <div className="paper-card p-4 sm:p-6 space-y-3.5 h-full min-w-0">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'Water History' : 'Riwayat Air Minum'}
                </h3>
                <button
                  type="button"
                  onClick={openWaterCreate}
                  className="text-xs font-semibold text-[#3B9EE8] dark:text-[#74D2F5] hover:underline cursor-pointer"
                >
                  {isEn ? '+ Add' : '+ Tambah'}
                </button>
              </div>
              {data.health.waterLogs.length === 0 ? (
                <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-6 text-center">
                  {isEn ? 'No water logs yet.' : 'Belum ada catatan air minum.'}
                </p>
              ) : (
                <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                  {data.health.waterLogs.slice(0, 8).map((w) => (
                    <div key={w.id} className="py-3 flex items-center justify-between text-xs gap-2">
                      <div>
                        <p className="font-semibold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                          {formatDate(w.date, data.settings.dateFormat, resolvedLanguage)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono font-semibold text-[#3B9EE8] dark:text-[#74D2F5] tabular-nums mr-1">
                          {w.amountMl} ml
                        </span>
                        <button
                          type="button"
                          onClick={() => openWaterEdit(w)}
                          className="btn-edit-icon w-7 h-7 cursor-pointer"
                          aria-label={isEn ? 'Edit water log' : 'Ubah catatan air minum'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteWater(w)}
                          className="btn-danger-ghost w-7 h-7 cursor-pointer"
                          aria-label={isEn ? 'Delete water log' : 'Hapus catatan air minum'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Riwayat Tidur */}
            <div className="paper-card p-4 sm:p-6 space-y-3.5 h-full min-w-0">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'Sleep History' : 'Riwayat Tidur'}
                </h3>
                <button
                  type="button"
                  onClick={openSleepCreate}
                  className="text-xs font-semibold text-[#E08724] dark:text-[#F2C179] hover:underline cursor-pointer"
                >
                  {isEn ? '+ Add' : '+ Tambah'}
                </button>
              </div>
              {data.health.sleepLogs.length === 0 ? (
                <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-6 text-center">
                  {isEn ? 'No sleep logs yet.' : 'Belum ada catatan tidur.'}
                </p>
              ) : (
                <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                  {data.health.sleepLogs.slice(0, 8).map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between text-xs gap-2">
                      <div>
                        <p className="font-semibold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                          {formatDate(s.date, data.settings.dateFormat, resolvedLanguage)}
                        </p>
                        <p className="text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                          {s.bedtime} – {s.wakeTime}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono font-semibold text-[#E08724] dark:text-[#F2C179] tabular-nums mr-1">
                          {s.hours} {isEn ? 'hrs' : 'jam'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openSleepEdit(s)}
                          className="btn-edit-icon w-7 h-7 cursor-pointer"
                          aria-label={isEn ? 'Edit sleep log' : 'Ubah catatan tidur'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSleep(s)}
                          className="btn-danger-ghost w-7 h-7 cursor-pointer"
                          aria-label={isEn ? 'Delete sleep log' : 'Hapus catatan tidur'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Riwayat Olahraga */}
            <div className="paper-card p-4 sm:p-6 space-y-3.5 h-full min-w-0">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'Workout History' : 'Riwayat Olahraga'}
                </h3>
                <button
                  type="button"
                  onClick={openExerciseCreate}
                  className="text-xs font-semibold text-[#0D9D8E] dark:text-[#6DE2D5] hover:underline cursor-pointer"
                >
                  {isEn ? '+ Add' : '+ Tambah'}
                </button>
              </div>
              {data.health.exerciseLogs.length === 0 ? (
                <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-6 text-center">
                  {isEn ? 'No workout logs yet.' : 'Belum ada catatan olahraga.'}
                </p>
              ) : (
                <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                  {data.health.exerciseLogs.slice(0, 8).map((ex) => (
                    <div key={ex.id} className="py-3 flex items-center justify-between text-xs gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">{ex.activity}</p>
                        <p className="text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                          {formatDate(ex.date, data.settings.dateFormat, resolvedLanguage)} · {translateStoredCategory(ex.intensity, resolvedLanguage)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono font-semibold text-[#0D9D8E] dark:text-[#6DE2D5] tabular-nums mr-1">
                          {ex.durationMinutes} {isEn ? 'min' : 'mnt'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openExerciseEdit(ex)}
                          className="btn-edit-icon w-7 h-7 cursor-pointer"
                          aria-label={isEn ? 'Edit workout log' : 'Ubah catatan olahraga'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteExercise(ex)}
                          className="btn-danger-ghost w-7 h-7 cursor-pointer"
                          aria-label={isEn ? 'Delete workout log' : 'Hapus catatan olahraga'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Habit */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHabit ? (isEn ? 'Edit Habit' : 'Ubah Kebiasaan') : (isEn ? 'Add New Habit' : 'Tambah Kebiasaan Baru')}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-lg">
              {formError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Habit Name *' : 'Nama Kebiasaan *'}
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={isEn ? 'e.g. Read a book for 20 minutes' : 'Contoh: Membaca buku 20 menit'}
              className="editorial-input w-full px-3 py-2 text-sm"
              required
            />
          </div>
          <details className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF]/70 dark:bg-[#1D223B]/70 p-3.5 space-y-3">
            <summary className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer select-none">
              {isEn ? 'Extra details (cue & notes)' : 'Detail tambahan (pengingat & keterangan)'}
            </summary>
            <div className="pt-3 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                  {isEn ? 'Trigger Cue' : 'Pengingat Pemicu'}
                </label>
                <input
                  type="text"
                  value={form.cue}
                  onChange={(e) => setForm({ ...form, cue: e.target.value })}
                  placeholder={isEn ? 'e.g. After waking up' : 'Contoh: Setelah bangun tidur'}
                  className="editorial-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                  {isEn ? 'Description' : 'Keterangan'}
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder={isEn ? 'Short details...' : 'Detail singkat...'}
                  className="editorial-input w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
          </details>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Category' : 'Kategori'}
              </label>
              <DropdownSelect
                value={form.category}
                onChange={(val) => setForm({ ...form, category: val })}
                ariaLabel={isEn ? 'Category' : 'Kategori'}
                className="w-full px-3 py-2 text-sm"
                options={CATEGORIES.map((c) => ({
                  value: c,
                  label: translateStoredCategory(c, resolvedLanguage),
                }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Frequency' : 'Frekuensi'}
              </label>
              <DropdownSelect
                value={form.frequency}
                onChange={(val) => setForm({ ...form, frequency: val as 'harian' | 'mingguan' })}
                ariaLabel={isEn ? 'Frequency' : 'Frekuensi'}
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: 'harian', label: isEn ? 'Daily' : 'Harian' },
                  { value: 'mingguan', label: isEn ? 'Weekly' : 'Mingguan' },
                ]}
              />
            </div>
          </div>

          {form.frequency === 'harian' ? (
            <div className="space-y-2">
              <label htmlFor="habit-days-preset" className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2]">
                {isEn ? 'Active Days' : 'Hari Aktif'}
              </label>
              <DropdownSelect
                id="habit-days-preset"
                value={
                  form.activeDays.length === 7
                    ? 'everyday'
                    : form.activeDays.length === 5 && [1, 2, 3, 4, 5].every((d) => form.activeDays.includes(d))
                    ? 'weekdays'
                    : form.activeDays.length === 2 && [0, 6].every((d) => form.activeDays.includes(d))
                    ? 'weekends'
                    : 'custom'
                }
                onChange={(v) => {
                  if (v === 'everyday') setForm({ ...form, activeDays: [0, 1, 2, 3, 4, 5, 6] });
                  else if (v === 'weekdays') setForm({ ...form, activeDays: [1, 2, 3, 4, 5] });
                  else if (v === 'weekends') setForm({ ...form, activeDays: [0, 6] });
                  else setForm({ ...form, activeDays: form.activeDays.length === 7 ? [1, 3, 5] : form.activeDays });
                }}
                ariaLabel={isEn ? 'Active Days' : 'Hari Aktif'}
                className="w-full px-3 py-2 text-xs sm:text-sm font-medium"
                options={[
                  { value: 'everyday', label: isEn ? 'Every Day (Sun–Sat)' : 'Setiap Hari (Min–Sab)' },
                  { value: 'weekdays', label: isEn ? 'Weekdays (Mon–Fri)' : 'Hari Kerja (Sen–Jum)' },
                  { value: 'weekends', label: isEn ? 'Weekends (Sat–Sun)' : 'Akhir Pekan (Sab–Min)' },
                  { value: 'custom', label: isEn ? 'Custom Days...' : 'Pilih Hari Tertentu...' },
                ]}
              />
              {!(
                form.activeDays.length === 7 ||
                (form.activeDays.length === 5 && [1, 2, 3, 4, 5].every((d) => form.activeDays.includes(d))) ||
                (form.activeDays.length === 2 && [0, 6].every((d) => form.activeDays.includes(d)))
              ) && (
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 pt-1">
                  {DAY_LABELS.map((d) => {
                    const selected = form.activeDays.includes(d.val);
                    return (
                      <label
                        key={d.val}
                        className="flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-xl border border-[#DCE1F7] dark:border-[#293052] text-[#14162D] dark:text-[#F0F2FF] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => {
                            setForm({
                              ...form,
                              activeDays: selected
                                ? form.activeDays.filter((x) => x !== d.val)
                                : [...form.activeDays, d.val],
                            });
                          }}
                          className="accent-[#746DF0] dark:accent-[#9C96FB]"
                        />
                        <span>{d.short}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Weekly Target (times)' : 'Target per Minggu (kali)'}
              </label>
              <input
                type="number"
                min="1"
                max="7"
                value={form.targetCount}
                onChange={(e) => setForm({ ...form, targetCount: e.target.value })}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
          )}

          <AttachmentManager attachments={habitAttachments} onChange={setHabitAttachments} />

          <ReminderFields
            value={habitReminder}
            onChange={setHabitReminder}
            lang={resolvedLanguage}
            fallbackDate={today}
            fallbackTime="08:00"
          />

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              className="editorial-btn editorial-primary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              {editingHabit ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save Habit' : 'Simpan Kebiasaan')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Targets */}
      <Modal open={targetModal} onClose={() => setTargetModal(false)} title={isEn ? 'Set Daily Health Targets' : 'Atur Target Kesehatan Harian'}>
        <form onSubmit={saveTargets} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Water Intake Target (ml)' : 'Target Air Minum (ml)'}
            </label>
            <input
              type="number"
              min="500"
              step="100"
              value={targetForm.waterMl}
              onChange={(e) => setTargetForm({ ...targetForm, waterMl: e.target.value })}
              className="editorial-input w-full px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Sleep Target (hours)' : 'Target Tidur (jam)'}
            </label>
            <input
              type="number"
              min="4"
              max="14"
              step="0.5"
              value={targetForm.sleepHours}
              onChange={(e) => setTargetForm({ ...targetForm, sleepHours: e.target.value })}
              className="editorial-input w-full px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Workout Target (minutes)' : 'Target Olahraga (menit)'}
            </label>
            <input
              type="number"
              min="5"
              step="5"
              value={targetForm.exerciseMinutes}
              onChange={(e) => setTargetForm({ ...targetForm, exerciseMinutes: e.target.value })}
              className="editorial-input w-full px-3 py-2 text-sm font-mono"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setTargetModal(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Save Targets' : 'Simpan Target'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Water CRUD */}
      <Modal
        open={waterModal}
        onClose={() => setWaterModal(false)}
        title={editingWater ? (isEn ? 'Edit Water Log' : 'Ubah Catatan Air Minum') : (isEn ? 'Log Water Intake' : 'Catat Air Minum')}
      >
        <form onSubmit={saveWater} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Date' : 'Tanggal'}
              </label>
              <input
                type="date"
                value={waterForm.date}
                onChange={(e) => setWaterForm({ ...waterForm, date: e.target.value })}
                className="editorial-input w-full px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Amount (ml)' : 'Jumlah (ml)'}
              </label>
              <input
                type="number"
                min="10"
                step="10"
                value={waterForm.amountMl}
                onChange={(e) => setWaterForm({ ...waterForm, amountMl: e.target.value })}
                className="editorial-input w-full px-3 py-2 text-sm font-mono"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setWaterModal(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {editingWater ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Sleep CRUD */}
      <Modal
        open={sleepModal}
        onClose={() => setSleepModal(false)}
        title={editingSleep ? (isEn ? 'Edit Sleep Log' : 'Ubah Catatan Tidur') : (isEn ? 'Log Sleep Duration' : 'Catat Durasi Tidur')}
      >
        <form onSubmit={saveSleep} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Date' : 'Tanggal'}
              </label>
              <input type="date" value={sleepForm.date} onChange={(e) => setSleepForm({ ...sleepForm, date: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Total Hours' : 'Total Jam'}
              </label>
              <input type="number" min="0.5" max="24" step="0.5" value={sleepForm.hours} onChange={(e) => setSleepForm({ ...sleepForm, hours: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm font-mono" required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Bedtime' : 'Jam Tidur'}
              </label>
              <input type="time" value={sleepForm.bedtime} onChange={(e) => setSleepForm({ ...sleepForm, bedtime: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Wake Time' : 'Jam Bangun'}
              </label>
              <input type="time" value={sleepForm.wakeTime} onChange={(e) => setSleepForm({ ...sleepForm, wakeTime: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setSleepModal(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {editingSleep ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Exercise CRUD */}
      <Modal
        open={exerciseModal}
        onClose={() => setExerciseModal(false)}
        title={editingExercise ? (isEn ? 'Edit Workout Log' : 'Ubah Catatan Olahraga') : (isEn ? 'Log Workout Activity' : 'Catat Aktivitas Olahraga')}
      >
        <form onSubmit={saveExercise} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Activity Type *' : 'Jenis Aktivitas *'}
            </label>
            <input type="text" value={exerciseForm.activity} onChange={(e) => setExerciseForm({ ...exerciseForm, activity: e.target.value })} placeholder={isEn ? 'e.g. Morning run / Yoga / Cycling' : 'Contoh: Lari pagi / Senam / Bersepeda'} className="editorial-input w-full px-3 py-2 text-sm" required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Date' : 'Tanggal'}
              </label>
              <input type="date" value={exerciseForm.date} onChange={(e) => setExerciseForm({ ...exerciseForm, date: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Duration (min)' : 'Durasi (mnt)'}
              </label>
              <input type="number" min="1" value={exerciseForm.durationMinutes} onChange={(e) => setExerciseForm({ ...exerciseForm, durationMinutes: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm font-mono" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Intensity' : 'Intensitas'}
              </label>
              <DropdownSelect
                value={exerciseForm.intensity}
                onChange={(val) => setExerciseForm({ ...exerciseForm, intensity: val as ExerciseLog['intensity'] })}
                ariaLabel={isEn ? 'Intensity' : 'Intensitas'}
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: 'ringan', label: translateStoredCategory('ringan', resolvedLanguage) },
                  { value: 'sedang', label: translateStoredCategory('sedang', resolvedLanguage) },
                  { value: 'berat', label: translateStoredCategory('berat', resolvedLanguage) },
                ]}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setExerciseModal(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {editingExercise ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save' : 'Simpan')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
