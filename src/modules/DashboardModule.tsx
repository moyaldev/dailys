import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Camera,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Crop,
  Droplets,
  Edit2,
  Image as ImageIcon,
  NotebookPen,
  Play,
  Plus,
  Repeat,
  Settings2,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLifeSync } from '../context/LifeSyncContext';
import { SimpleBarChart } from '../components/ui/Charts';
import { FocusTimerWidget } from '../components/ui/FocusTimerWidget';
import { HeroImageCropperModal } from '../components/ui/HeroImageCropperModal';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import {
  addDaysISO,
  addSuppressionKeys,
  calculateHabitCompletionRate,
  createTrashItem,
  formatCurrency,
  formatDate,
  formatFullToday,
  formatRelativeTimeID,
  formatThousandDots,
  generateId,
  getActivitySuppressionKeys,
  getBirthdayOccurrenceInfo,
  getCurrentMonthISO,
  getGreeting,
  getTodayISO,
  isHabitDueOnDate,
  isTaskOverdue,
  nextRecurringDateISO,
  parseFormattedNumber,
  pruneActivities,
  pruneSuppressionKeysForRefDate,
  syncActivityTitles,
} from '../utils/storage';
import {
  buildSuppressedActivityLookup,
  collectActivitiesForDate,
  isRecordActivitySuppressed,
  translateActivityAction,
  translateStoredCategory,
} from '../utils/activitySync';
import {
  ActivityEntry,
  CalendarEvent,
  EisenhowerQuadrant,
  ModuleId,
  NoteItem,
  ParaType,
  SubTask,
  Task,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
  Transaction,
} from '../types/lifesync';

const SECTION_LABELS_ID: { id: ParaType; label: string }[] = [
  { id: 'projects', label: 'Kerja & Proyek' },
  { id: 'areas', label: 'Sehari-hari' },
  { id: 'resources', label: 'Belajar & Ide' },
  { id: 'archives', label: 'Catatan Lama' },
];

const SECTION_LABELS_EN: { id: ParaType; label: string }[] = [
  { id: 'projects', label: 'Work & Projects' },
  { id: 'areas', label: 'Daily Life' },
  { id: 'resources', label: 'Learning & Ideas' },
  { id: 'archives', label: 'Old Notes' },
];

const EXPENSE_CATS = [
  'Makanan & Minuman',
  'Transportasi',
  'Tagihan & Utilitas',
  'Belanja',
  'Kesehatan',
  'Hiburan',
  'Pendidikan',
  'Tabungan',
  'Lainnya',
];
const INCOME_CATS = ['Gaji', 'Freelance', 'Usaha', 'Investasi', 'Hadiah', 'Lainnya'];

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type DayPhase = 'pagi' | 'siang' | 'sore' | 'malam';

function getDayPhase(hour: number): DayPhase {
  if (hour >= 5 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
}

const DAY_HERO_THEMES: Record<
  DayPhase,
  {
    bgClass: string;
    sky: [string, string, string, string];
    scrim: [string, string, string];
    water: [string, string, string, string];
    mountainBack: string;
    mountainFront: string;
    cloudFill: string;
    cloudOpacity: number;
    celestialX: number;
    celestialY: number;
    celestialR: number;
    celestialFill: string;
    glowColor: string;
    rippleColor: string;
    isNight: boolean;
    labelId: string;
    labelEn: string;
  }
> = {
  pagi: {
    bgClass: 'bg-[#5E7DF6] dark:bg-[#23295E]',
    sky: ['#5C80F8', '#8079F2', '#C9B3E9', '#FCE1C5'],
    scrim: ['#4F70F5', '#6F74F0', '#7C77EB'],
    water: ['#6374EB', '#8E86E8', '#D8C2E6', '#F7D5B9'],
    mountainBack: '#8C89C9',
    mountainFront: '#7371B2',
    cloudFill: '#FFF7EB',
    cloudOpacity: 0.22,
    celestialX: 556,
    celestialY: 234,
    celestialR: 44,
    celestialFill: '#FFFDF0',
    glowColor: '#FFE4A8',
    rippleColor: '#FFF8DC',
    isNight: false,
    labelId: 'Pagi',
    labelEn: 'Morning',
  },
  siang: {
    bgClass: 'bg-[#2B7AEF] dark:bg-[#193B7A]',
    sky: ['#2B7AEF', '#4AA4F8', '#87D5FC', '#DFF6FF'],
    scrim: ['#1F63D8', '#337EE8', '#529DF0'],
    water: ['#247AD6', '#3A9AE8', '#7AD1FA', '#BAEFFF'],
    mountainBack: '#6C97CF',
    mountainFront: '#4B74B0',
    cloudFill: '#FFFFFF',
    cloudOpacity: 0.34,
    celestialX: 596,
    celestialY: 108,
    celestialR: 36,
    celestialFill: '#FFFDE8',
    glowColor: '#FFF2A6',
    rippleColor: '#FFFFFF',
    isNight: false,
    labelId: 'Siang',
    labelEn: 'Midday',
  },
  sore: {
    bgClass: 'bg-[#4D47B5] dark:bg-[#2A2256]',
    sky: ['#4945B2', '#8D54C4', '#EA766B', '#FFD18A'],
    scrim: ['#3B3696', '#6746A8', '#994E94'],
    water: ['#49419E', '#834D8F', '#D46D7A', '#FFC47D'],
    mountainBack: '#74508A',
    mountainFront: '#533B6B',
    cloudFill: '#FFE4C4',
    cloudOpacity: 0.2,
    celestialX: 556,
    celestialY: 248,
    celestialR: 46,
    celestialFill: '#FFF2CC',
    glowColor: '#FFB366',
    rippleColor: '#FFDDA6',
    isNight: false,
    labelId: 'Sore',
    labelEn: 'Afternoon',
  },
  malam: {
    bgClass: 'bg-[#12193E] dark:bg-[#0D1330]',
    sky: ['#0D1333', '#182154', '#273575', '#424E96'],
    scrim: ['#090E29', '#141C47', '#1E2A61'],
    water: ['#0E153A', '#1B2861', '#314185', '#4C5DA6'],
    mountainBack: '#27326B',
    mountainFront: '#1B234E',
    cloudFill: '#A8B8F0',
    cloudOpacity: 0.09,
    celestialX: 590,
    celestialY: 112,
    celestialR: 32,
    celestialFill: '#FFFBE6',
    glowColor: '#C7D6FF',
    rippleColor: '#DCE6FF',
    isNight: true,
    labelId: 'Malam',
    labelEn: 'Night',
  },
};

export const DashboardModule: React.FC = () => {
  const { workspaceId } = useAuth();
  const {
    data,
    updateData,
    setActiveModule,
    setWeeklyReviewOpen,
    showToast,
    startFocusTimer,
    resolvedLanguage,
  } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const SECTION_LABELS = isEn ? SECTION_LABELS_EN : SECTION_LABELS_ID;
  const MONTH_NAMES_SHORT = isEn ? MONTH_NAMES_EN : MONTH_NAMES_ID;
  const today = getTodayISO();
  const currentMonth = getCurrentMonthISO();
  const userName = data.settings.userName.trim();
  const birthdayInfo = useMemo(
    () => getBirthdayOccurrenceInfo(data.settings.birthday, today),
    [data.settings.birthday, today]
  );
  const isBirthdayToday = Boolean(birthdayInfo?.isToday);

  const [miniMonthCursor, setMiniMonthCursor] = useState(today);
  const [selectedMiniDate, setSelectedMiniDate] = useState<string>(today);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditTitle, setInlineEditTitle] = useState('');
  const [selectedChartDay, setSelectedChartDay] = useState<{ index: number; dateISO: string } | null>(null);

  // Complete Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskSubtaskDrafts, setTaskSubtaskDrafts] = useState<SubTask[]>([]);
  const [newTaskSubtaskText, setNewTaskSubtaskText] = useState('');
  const [syncToCalendarEvent, setSyncToCalendarEvent] = useState(false);
  const [taskError, setTaskError] = useState('');
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    deadlineDate: today,
    deadlineTime: '',
    priority: 'sedang' as TaskPriority,
    eisenhower: 'q2' as EisenhowerQuadrant,
    recurrence: 'sekali' as TaskRecurrence,
    category: 'Pribadi',
    project: '',
    status: 'belum_dimulai' as TaskStatus,
    estimatedMinutes: '30',
  });

  // Complete Note / Journal Modal
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [noteForm, setNoteForm] = useState({
    title: '',
    content: '',
    type: 'catatan' as NoteItem['type'],
    paraType: 'resources' as ParaType,
    category: 'Umum',
    tagsText: '',
    date: today,
    favorite: false,
  });

  // Complete Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txError, setTxError] = useState('');
  const [txForm, setTxForm] = useState({
    type: 'pengeluaran' as Transaction['type'],
    amount: '',
    category: EXPENSE_CATS[0],
    walletId: '',
    date: today,
    note: '',
  });

  // Time-of-day dynamic artwork phase
  const [dayPhase, setDayPhase] = useState<DayPhase>(() => getDayPhase(new Date().getHours()));
  useEffect(() => {
    const id = window.setInterval(() => {
      setDayPhase(getDayPhase(new Date().getHours()));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);
  const activeDayTheme = DAY_HERO_THEMES[dayPhase];

  // Hero Banner Customization (persisted locally per account)
  const HERO_STORAGE_KEY = workspaceId ? `lifesync_hero_banner_v1_${workspaceId}` : 'lifesync_hero_banner_v1';
  const defaultHero = useMemo(
    () => ({
      title: isEn ? 'Focus & Productivity Space' : 'Ruang Fokus & Produktivitas',
      subtitle: isEn
        ? 'Manage your tasks, schedule, and habits in one place.'
        : 'Atur tugas, jadwal, dan kebiasaan harian dalam satu tempat.',
      quote: isEn
        ? 'Every small step today is the beginning of meaningful change.'
        : 'Setiap langkah kecil hari ini adalah awal dari perubahan besar.',
      author: '',
    }),
    [isEn]
  );

  const [heroBanner, setHeroBanner] = useState<{
    title: string;
    subtitle: string;
    quote: string;
    author: string;
    photoDataUrl: string;
  }>(() => {
    try {
      const raw = localStorage.getItem(HERO_STORAGE_KEY) || localStorage.getItem('lifesync_hero_banner_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          title: typeof parsed.title === 'string' ? parsed.title : '',
          subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : '',
          quote: typeof parsed.quote === 'string' ? parsed.quote : '',
          author: typeof parsed.author === 'string' ? parsed.author : '',
          photoDataUrl: typeof parsed.photoDataUrl === 'string' ? parsed.photoDataUrl : '',
        };
      }
    } catch {
      // ignore storage error
    }
    return { title: '', subtitle: '', quote: '', author: '', photoDataUrl: '' };
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HERO_STORAGE_KEY) || localStorage.getItem('lifesync_hero_banner_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        setHeroBanner({
          title: typeof parsed.title === 'string' ? parsed.title : '',
          subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : '',
          quote: typeof parsed.quote === 'string' ? parsed.quote : '',
          author: typeof parsed.author === 'string' ? parsed.author : '',
          photoDataUrl: typeof parsed.photoDataUrl === 'string' ? parsed.photoDataUrl : '',
        });
      }
    } catch {
      // ignore storage error
    }
  }, [HERO_STORAGE_KEY]);

  const [heroModalOpen, setHeroModalOpen] = useState(false);
  const [heroForm, setHeroForm] = useState({
    title: '',
    subtitle: '',
    quote: '',
    author: '',
    photoDataUrl: '',
  });
  const heroPhotoInputRef = useRef<HTMLInputElement>(null);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);

  const displayHeroTitle = heroBanner.title.trim() || defaultHero.title;
  const displayHeroSubtitle = heroBanner.subtitle.trim() || defaultHero.subtitle;
  const displayHeroQuote = heroBanner.quote.trim() || defaultHero.quote;
  const displayHeroAuthor = heroBanner.author.trim();

  const openHeroEdit = () => {
    setHeroForm({
      title: displayHeroTitle,
      subtitle: displayHeroSubtitle,
      quote: displayHeroQuote,
      author: displayHeroAuthor,
      photoDataUrl: heroBanner.photoDataUrl || '',
    });
    setHeroModalOpen(true);
  };

  const handleHeroPhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast(isEn ? 'Please select an image file.' : 'Pilih file gambar yang valid.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropSourceUrl(reader.result);
        setCropModalOpen(true);
      }
    };
    reader.readAsDataURL(file);
  };

  const saveHeroEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextHero = {
      title: heroForm.title.trim(),
      subtitle: heroForm.subtitle.trim(),
      quote: heroForm.quote.trim(),
      author: heroForm.author.trim(),
      photoDataUrl: heroForm.photoDataUrl || '',
    };
    setHeroBanner(nextHero);
    try {
      localStorage.setItem(HERO_STORAGE_KEY, JSON.stringify(nextHero));
    } catch {
      showToast(
        isEn
          ? 'Photo is too large for browser storage. Try a smaller image or reset to default.'
          : 'Ukuran foto terlalu besar untuk penyimpanan browser. Gunakan gambar lebih kecil.',
        'error'
      );
      return;
    }
    setHeroModalOpen(false);
    showToast(isEn ? 'Focus card updated.' : 'Kartu fokus diperbarui.');
  };

  const resetHeroDefaults = () => {
    const emptyHero = { title: '', subtitle: '', quote: '', author: '', photoDataUrl: '' };
    setHeroBanner(emptyHero);
    try {
      localStorage.removeItem(HERO_STORAGE_KEY);
      localStorage.removeItem('lifesync_hero_banner_v1');
    } catch {
      // ignore
    }
    setHeroModalOpen(false);
    showToast(isEn ? 'Focus card reset to default.' : 'Kartu fokus dikembalikan ke bawaan.', 'info');
  };

  // Activity Replace / Edit Modal
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<ActivityEntry | null>(null);
  const [activityForm, setActivityForm] = useState({
    action: '',
    title: '',
    module: 'tasks' as ModuleId,
  });

  const openTaskCreate = () => {
    setTaskSubtaskDrafts([]);
    setNewTaskSubtaskText('');
    setSyncToCalendarEvent(false);
    setTaskError('');
    setTaskForm({
      title: '',
      description: '',
      deadlineDate: today,
      deadlineTime: '',
      priority: 'sedang',
      eisenhower: 'q2',
      recurrence: 'sekali',
      category: 'Pribadi',
      project: '',
      status: 'belum_dimulai',
      estimatedMinutes: '30',
    });
    setTaskModalOpen(true);
  };

  const addTaskSubtaskDraft = () => {
    if (!newTaskSubtaskText.trim()) return;
    setTaskSubtaskDrafts((prev) => [...prev, { id: generateId(), title: newTaskSubtaskText.trim(), done: false }]);
    setNewTaskSubtaskText('');
  };

  const saveTaskCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim()) {
      setTaskError(isEn ? 'Task name is required.' : 'Nama tugas wajib diisi.');
      return;
    }
    const now = new Date().toISOString();
    const mins = Number(taskForm.estimatedMinutes) || 0;
    const newTask: Task = {
      id: generateId(),
      title: taskForm.title.trim(),
      description: taskForm.description.trim(),
      deadlineDate: taskForm.deadlineDate,
      deadlineTime: taskForm.deadlineTime,
      priority: taskForm.priority,
      eisenhower: taskForm.eisenhower,
      recurrence: taskForm.recurrence,
      category: taskForm.category.trim() || 'Umum',
      project: taskForm.project.trim(),
      status: taskForm.status,
      estimatedMinutes: mins,
      subtasks: taskSubtaskDrafts,
      completedAt: taskForm.status === 'selesai' ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    let linkedEvent: CalendarEvent | null = null;
    if (syncToCalendarEvent && taskForm.deadlineDate) {
      const startTime = taskForm.deadlineTime || '09:00';
      const hrNum = Number(startTime.slice(0, 2)) || 9;
      const endTime = `${String(Math.min(23, hrNum + 1)).padStart(2, '0')}:${startTime.slice(3, 5) || '00'}`;
      linkedEvent = {
        id: generateId(),
        title: newTask.title,
        date: taskForm.deadlineDate,
        startTime,
        endTime,
        description: newTask.description,
        category: newTask.category || 'Tugas',
        sourceTaskId: newTask.id,
        createdAt: now,
        updatedAt: now,
      };
    }
    updateData(
      (prev) => ({
        ...prev,
        tasks: [newTask, ...prev.tasks],
        events: linkedEvent ? [...prev.events, linkedEvent] : prev.events,
      }),
      { module: 'tasks', action: 'Menambah tugas', title: newTask.title, refId: newTask.id, refType: 'task' }
    );
    showToast(
      linkedEvent
        ? isEn
          ? 'Task added and synced to Calendar.'
          : 'Tugas ditambahkan dan masuk ke Jadwal Kalender.'
        : isEn
        ? 'New task added.'
        : 'Tugas baru ditambahkan.'
    );
    setTaskModalOpen(false);
  };

  const openNoteCreate = () => {
    setNoteError('');
    setNoteForm({
      title: '',
      content: '',
      type: 'catatan',
      paraType: 'resources',
      category: 'Umum',
      tagsText: '',
      date: today,
      favorite: false,
    });
    setNoteModalOpen(true);
  };

  const saveNoteCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteForm.title.trim() || !noteForm.content.trim()) {
      setNoteError(isEn ? 'Title and note content are required.' : 'Judul dan isi catatan wajib diisi.');
      return;
    }
    const tags = noteForm.tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const now = new Date().toISOString();
    const newNote: NoteItem = {
      id: generateId(),
      title: noteForm.title.trim(),
      content: noteForm.content.trim(),
      type: noteForm.type,
      paraType: noteForm.paraType,
      category: noteForm.category.trim() || 'Umum',
      tags,
      favorite: noteForm.favorite,
      date: noteForm.date || today,
      createdAt: now,
      updatedAt: now,
    };
    updateData(
      (prev) => ({ ...prev, notes: [newNote, ...prev.notes] }),
      { module: 'notes', action: `Menambah ${newNote.type}`, title: newNote.title, refId: newNote.id, refType: 'note' }
    );
    showToast(
      newNote.type === 'jurnal'
        ? isEn
          ? 'Journal saved.'
          : 'Jurnal berhasil disimpan.'
        : isEn
        ? 'Note saved.'
        : 'Catatan berhasil disimpan.'
    );
    setNoteModalOpen(false);
  };

  const openTxCreate = () => {
    setTxError('');
    setTxForm({
      type: 'pengeluaran',
      amount: '',
      category: EXPENSE_CATS[0],
      walletId: data.finance.wallets[0]?.id || '',
      date: today,
      note: '',
    });
    setTxModalOpen(true);
  };

  const saveTxCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFormattedNumber(txForm.amount);
    if (!amount || amount <= 0) {
      setTxError(isEn ? 'Transaction amount must be greater than 0.' : 'Nominal transaksi harus lebih dari 0.');
      return;
    }
    if (!txForm.date) {
      setTxError(isEn ? 'Transaction date is required.' : 'Tanggal transaksi wajib diisi.');
      return;
    }
    const now = new Date().toISOString();
    const newTx: Transaction = {
      id: generateId(),
      type: txForm.type,
      amount,
      category: txForm.category.trim() || 'Lainnya',
      walletId: txForm.walletId,
      date: txForm.date,
      note: txForm.note.trim(),
      createdAt: now,
    };
    updateData(
      (prev) => ({
        ...prev,
        finance: { ...prev.finance, transactions: [newTx, ...prev.finance.transactions] },
      }),
      {
        module: 'finance',
        action: txForm.type === 'pemasukan' ? 'Mencatat pemasukan' : 'Mencatat pengeluaran',
        title: `${newTx.category} (${formatCurrency(amount)})`,
        refId: newTx.id,
        refType: 'transaction',
      }
    );
    showToast(isEn ? 'Transaction recorded.' : 'Transaksi dicatat.');
    setTxModalOpen(false);
  };

  const stats = useMemo(() => {
    const todayTasks = data.tasks.filter(
      (t) => (t.deadlineDate === today || isTaskOverdue(t, today)) && t.status !== 'selesai'
    );
    const todayDone = data.tasks.filter((t) => t.deadlineDate === today && t.status === 'selesai').length;
    const totalDone = data.tasks.filter((t) => t.status === 'selesai').length;
    const totalPending = data.tasks.filter((t) => t.status !== 'selesai').length;
    const totalTasksAll = data.tasks.length;
    const taskCompletionPct = totalTasksAll > 0 ? Math.round((totalDone / totalTasksAll) * 100) : 0;
    const overdueCount = data.tasks.filter((t) => isTaskOverdue(t, today)).length;

    const dueHabitsToday = data.habits.filter((h) => isHabitDueOnDate(h, today));
    const doneHabitsToday = dueHabitsToday.filter((h) => h.completedDates.includes(today)).length;
    const habitRateToday =
      dueHabitsToday.length > 0 ? Math.round((doneHabitsToday / dueHabitsToday.length) * 100) : 0;
    const avgHabit30 =
      data.habits.length > 0
        ? Math.round(
            data.habits.reduce((acc, h) => acc + calculateHabitCompletionRate(h, 30), 0) /
              data.habits.length
          )
        : 0;

    const avgGoalProgress =
      data.goals.length > 0
        ? Math.round(data.goals.reduce((acc, g) => acc + g.progress, 0) / data.goals.length)
        : 0;

    const totalInitial = data.finance.wallets.reduce((acc, w) => acc + (w.initialBalance || 0), 0);
    const allIncome = data.finance.transactions
      .filter((tx) => tx.type === 'pemasukan')
      .reduce((acc, tx) => acc + tx.amount, 0);
    const allExpense = data.finance.transactions
      .filter((tx) => tx.type === 'pengeluaran')
      .reduce((acc, tx) => acc + tx.amount, 0);
    const totalBalance = totalInitial + allIncome - allExpense;

    const monthIncome = data.finance.transactions
      .filter((tx) => tx.type === 'pemasukan' && tx.date.startsWith(currentMonth))
      .reduce((acc, tx) => acc + tx.amount, 0);
    const monthExpense = data.finance.transactions
      .filter((tx) => tx.type === 'pengeluaran' && tx.date.startsWith(currentMonth))
      .reduce((acc, tx) => acc + tx.amount, 0);

    const [yr, mo] = currentMonth.split('-').map(Number);
    const daysInMonth = new Date(yr, mo, 0).getDate();
    const curDay = new Date().getDate();
    const daysLeft = Math.max(1, daysInMonth - curDay + 1);
    const monthlyBudgetTotal = data.finance.budgets
      .filter((b) => b.month === currentMonth)
      .reduce((a, b) => a + b.limitAmount, 0);
    const spendCap =
      monthlyBudgetTotal > 0
        ? monthlyBudgetTotal
        : monthIncome > 0
        ? Math.round(monthIncome * 0.8)
        : 0;
    const safeToSpendToday = spendCap > 0 ? Math.max(0, Math.round((spendCap - monthExpense) / daysLeft)) : null;

    const waterToday = data.health.waterLogs
      .filter((w) => w.date === today)
      .reduce((a, w) => a + w.amountMl, 0);

    const focusTodayMin = data.focusSessions
      .filter((f) => f.date === today)
      .reduce((a, f) => a + f.durationMinutes, 0);

    return {
      todayTasks,
      todayDone,
      totalDone,
      totalPending,
      taskCompletionPct,
      overdueCount,
      dueHabitsToday,
      doneHabitsToday,
      habitRateToday,
      avgHabit30,
      avgGoalProgress,
      totalBalance,
      monthIncome,
      monthExpense,
      safeToSpendToday,
      waterToday,
      focusTodayMin,
    };
  }, [data, today, currentMonth]);

  const suppressedLookup = useMemo(() => buildSuppressedActivityLookup(data), [data]);

  const productivity7Days = useMemo(() => {
    const days: {
      dateISO: string;
      label: string;
      fullLabel: string;
      values: { name: string; value: number; color: string }[];
    }[] = [];
    for (let i = 6; i >= 0; i--) {
      const dStr = addDaysISO(today, -i);
      const tasksCompleted = data.tasks.filter(
        (t) =>
          t.status === 'selesai' &&
          t.completedAt &&
          t.completedAt.slice(0, 10) === dStr &&
          !isRecordActivitySuppressed(suppressedLookup, 'task', t.id, dStr) &&
          !isRecordActivitySuppressed(suppressedLookup, 'task-done', t.id, dStr)
      ).length;
      const habitsCompleted = data.habits.filter(
        (h) =>
          h.completedDates.includes(dStr) &&
          !isRecordActivitySuppressed(suppressedLookup, 'habit', h.id, dStr)
      ).length;
      const dt = new Date(dStr + 'T00:00:00');
      const label = dt.toLocaleDateString(isEn ? 'en-US' : 'id-ID', { weekday: 'short' });
      days.push({
        dateISO: dStr,
        label,
        fullLabel: `${label}, ${formatDate(dStr, data.settings.dateFormat, resolvedLanguage)}`,
        values: [
          { name: isEn ? 'Tasks Completed' : 'Tugas Selesai', value: tasksCompleted, color: '#746DF0' },
          { name: isEn ? 'Habits' : 'Kebiasaan', value: habitsCompleted, color: '#4FB4D6' },
        ],
      });
    }
    return days;
  }, [data.tasks, data.habits, data.settings.dateFormat, isEn, resolvedLanguage, suppressedLookup, today]);

  const selectedChartActivities = useMemo(() => {
    if (!selectedChartDay) return [];
    return collectActivitiesForDate(data, selectedChartDay.dateISO, resolvedLanguage);
  }, [data, selectedChartDay, resolvedLanguage]);

  const upcomingSchedule = useMemo(() => {
    type ScheduleItem = { id: string; date: string; time: string; title: string; kind: 'event' | 'task'; category: string };
    const items: ScheduleItem[] = [];
    if (birthdayInfo && birthdayInfo.daysUntil <= 60) {
      items.push({
        id: 'birthday-upcoming',
        date: birthdayInfo.nextDateISO,
        time: isEn ? 'Birthday' : 'Ulang Tahun',
        title: userName
          ? isEn
            ? `${userName}'s Birthday`
            : `Ulang Tahun ${userName}`
          : isEn
          ? 'Birthday'
          : 'Hari Ulang Tahun',
        kind: 'event',
        category: isEn ? 'Birthday' : 'Ulang Tahun',
      });
    }
    data.events
      .filter((e) => e.date >= today)
      .forEach((e) => {
        items.push({
          id: `ev-${e.id}`,
          date: e.date,
          time: e.startTime || (isEn ? 'All day' : 'Sepanjang hari'),
          title: e.title,
          kind: 'event',
          category: e.category || 'Acara',
        });
      });
    data.tasks
      .filter((t) => t.status !== 'selesai' && t.deadlineDate >= today)
      .forEach((t) => {
        items.push({
          id: `tk-${t.id}`,
          date: t.deadlineDate,
          time: t.deadlineTime || (isEn ? 'Due' : 'Tenggat'),
          title: t.title,
          kind: 'task',
          category: t.project || t.category || 'Tugas',
        });
      });
    return items
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .slice(0, 5);
  }, [birthdayInfo, userName, data.events, data.tasks, today, isEn]);

  const latestNotes = useMemo(() => {
    return [...data.notes]
      .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))
      .slice(0, 4);
  }, [data.notes]);

  // Mini Calendar Days (matching reference bottom-middle tile grid)
  const [miniYear, miniMonth] = miniMonthCursor.split('-').map(Number);
  const miniCalCells = useMemo(() => {
    const first = new Date(miniYear, miniMonth - 1, 1);
    const startOffset = first.getDay();
    const daysTotal = new Date(miniYear, miniMonth, 0).getDate();
    const bdayMD =
      data.settings.birthday && /^\d{4}-\d{2}-\d{2}$/.test(data.settings.birthday)
        ? data.settings.birthday.slice(5)
        : '';
    const cells: {
      dateISO: string | null;
      dayNum: number | null;
      kind: 'empty' | 'today' | 'birthday' | 'event' | 'task' | 'habit' | 'plain';
    }[] = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateISO: null, dayNum: null, kind: 'empty' });
    }
    for (let d = 1; d <= daysTotal; d++) {
      const iso = `${miniYear}-${String(miniMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isBday = Boolean(bdayMD && iso.slice(5) === bdayMD);
      const isImp = data.personal.importantDates.some((imp) =>
        imp.recurringYearly ? imp.date.slice(5) === iso.slice(5) : imp.date === iso
      );
      const hasEv = data.events.some((e) => e.date === iso);
      const hasTask = data.tasks.some((t) => t.deadlineDate === iso && t.status !== 'selesai');
      const hasHabit = data.habits.some((h) => h.completedDates.includes(iso));
      const kind =
        iso === today
          ? 'today'
          : isBday || isImp
          ? 'birthday'
          : hasEv
          ? 'event'
          : hasTask
          ? 'task'
          : hasHabit
          ? 'habit'
          : 'plain';
      cells.push({ dateISO: iso, dayNum: d, kind });
    }
    return cells;
  }, [miniYear, miniMonth, data.settings.birthday, data.personal.importantDates, data.events, data.tasks, data.habits, today]);

  const shiftMiniMonth = (delta: number) => {
    const dt = new Date(miniYear, miniMonth - 1 + delta, 1);
    setMiniMonthCursor(
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`
    );
  };

  const selectedMiniSummary = useMemo(() => {
    const events = data.events.filter((e) => e.date === selectedMiniDate);
    const tasks = data.tasks.filter((t) => t.deadlineDate === selectedMiniDate && t.status !== 'selesai');
    const habitsDone = data.habits.filter((h) => h.completedDates.includes(selectedMiniDate)).length;
    const isBirthday =
      Boolean(data.settings.birthday) &&
      /^\d{4}-\d{2}-\d{2}$/.test(data.settings.birthday!) &&
      data.settings.birthday!.slice(5) === selectedMiniDate.slice(5);
    const importantDates = data.personal.importantDates.filter((d) =>
      d.recurringYearly ? d.date.slice(5) === selectedMiniDate.slice(5) : d.date === selectedMiniDate
    );
    return { events, tasks, habitsDone, isBirthday, importantDates };
  }, [data.settings.birthday, data.personal.importantDates, data.events, data.tasks, data.habits, selectedMiniDate]);

  const quickAddWater = (ml: number) => {
    const now = new Date().toISOString();
    const waterEntry = { id: generateId(), date: today, amountMl: ml, createdAt: now };
    updateData(
      (prev) => ({
        ...prev,
        health: {
          ...prev.health,
          waterLogs: [waterEntry, ...prev.health.waterLogs],
        },
      }),
      {
        module: 'habits',
        action: 'Mencatat minum',
        title: `+${ml} ml`,
        refId: waterEntry.id,
        refType: 'water',
      }
    );
    showToast(isEn ? `+${ml} ml water logged!` : `+${ml} ml air tercatat!`);
  };

  const toggleTaskQuick = (taskId: string) => {
    const now = new Date().toISOString();
    const target = data.tasks.find((t) => t.id === taskId);
    if (!target) return;
    const nextStatus: Task['status'] = target.status === 'selesai' ? 'belum_dimulai' : 'selesai';
    const rec = target.recurrence && target.recurrence !== 'sekali' ? target.recurrence : null;

    updateData(
      (prev) => {
        const updatedTasks = prev.tasks.map((t) =>
          t.id === taskId
            ? { ...t, status: nextStatus, completedAt: nextStatus === 'selesai' ? now : null, updatedAt: now }
            : t
        );
        const nextActivities =
          nextStatus !== 'selesai'
            ? pruneActivities(prev.activities, {
                refIds: [taskId],
                module: 'tasks',
                title: target.title,
                actionPrefixes: ['Menyelesaikan tugas'],
              })
            : prev.activities;
        const nextSuppressed =
          nextStatus === 'selesai'
            ? pruneSuppressionKeysForRefDate(prev.suppressedActivities, taskId, today)
            : prev.suppressedActivities;
        if (nextStatus === 'selesai' && rec) {
          const nextTask: Task = {
            ...target,
            id: generateId(),
            deadlineDate: nextRecurringDateISO(target.deadlineDate || today, rec),
            status: 'belum_dimulai',
            completedAt: null,
            subtasks: (target.subtasks || []).map((s) => ({ ...s, done: false })),
            createdAt: now,
            updatedAt: now,
          };
          return {
            ...prev,
            tasks: [nextTask, ...updatedTasks],
            activities: nextActivities,
            suppressedActivities: nextSuppressed,
          };
        }
        return {
          ...prev,
          tasks: updatedTasks,
          activities: nextActivities,
          suppressedActivities: nextSuppressed,
        };
      },
      nextStatus === 'selesai'
        ? {
            module: 'tasks',
            action: 'Menyelesaikan tugas',
            title: target.title,
            refId: taskId,
            refType: 'task',
          }
        : undefined
    );
    if (nextStatus === 'selesai' && rec) {
      const recLabel = translateStoredCategory(rec, resolvedLanguage);
      showToast(
        isEn
          ? `Recurring task (${recLabel}) automatically scheduled for the next cycle.`
          : `Tugas berulang (${rec}) otomatis dijadwalkan untuk siklus berikutnya.`
      );
    }
  };

  const saveInlineTitle = (task: Task) => {
    const trimmed = inlineEditTitle.trim();
    setInlineEditId(null);
    if (!trimmed || trimmed === task.title) return;
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, title: trimmed, updatedAt: now } : t)),
      events: prev.events.map((ev) => (ev.sourceTaskId === task.id ? { ...ev, title: trimmed, updatedAt: now } : ev)),
      focusSessions: prev.focusSessions.map((fs) => (fs.taskId === task.id ? { ...fs, label: trimmed } : fs)),
      activities: syncActivityTitles(prev.activities, task.id, trimmed, task.title, 'tasks'),
    }));
    showToast(isEn ? 'Task title updated.' : 'Judul tugas diperbarui.');
  };

  const toggleHabitQuick = (habitId: string) => {
    const target = data.habits.find((h) => h.id === habitId);
    if (!target) return;
    const exists = target.completedDates.includes(today);
    const nextDates = exists
      ? target.completedDates.filter((d) => d !== today)
      : [...target.completedDates, today].sort();
    updateData(
      (prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === habitId ? { ...h, completedDates: nextDates, updatedAt: new Date().toISOString() } : h
        ),
        activities: exists
          ? pruneActivities(prev.activities, {
              refIds: [habitId],
              module: 'habits',
              title: target.name,
              actionPrefixes: ['Tandai kebiasaan', 'Menandai kebiasaan'],
            })
          : prev.activities,
        suppressedActivities: !exists
          ? pruneSuppressionKeysForRefDate(prev.suppressedActivities, habitId, today)
          : prev.suppressedActivities,
      }),
      !exists
        ? { module: 'habits', action: 'Tandai kebiasaan', title: target.name, refId: habitId, refType: 'habit' }
        : undefined
    );
  };

  const openActivityReplace = (act: ActivityEntry) => {
    setEditingActivity(act);
    setActivityForm({
      action: act.action,
      title: act.title,
      module: act.module,
    });
    setActivityModalOpen(true);
  };

  const saveActivityReplace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingActivity) return;
    const nextAction = activityForm.action.trim() || (isEn ? 'Activity' : 'Aktivitas');
    const nextTitle = activityForm.title.trim();
    if (!nextTitle) return;
    const now = new Date().toISOString();
    updateData((prev) => {
      let nextTasks = prev.tasks;
      let nextHabits = prev.habits;
      let nextNotes = prev.notes;
      let nextGoals = prev.goals;
      let nextEvents = prev.events;
      let nextFocus = prev.focusSessions;

      if (editingActivity.refId) {
        if (editingActivity.refType === 'task') {
          nextTasks = prev.tasks.map((t) => (t.id === editingActivity.refId ? { ...t, title: nextTitle, updatedAt: now } : t));
          nextEvents = prev.events.map((ev) => (ev.sourceTaskId === editingActivity.refId ? { ...ev, title: nextTitle, updatedAt: now } : ev));
          nextFocus = prev.focusSessions.map((fs) => (fs.taskId === editingActivity.refId ? { ...fs, label: nextTitle } : fs));
        } else if (editingActivity.refType === 'habit') {
          nextHabits = prev.habits.map((h) => (h.id === editingActivity.refId ? { ...h, name: nextTitle, updatedAt: now } : h));
        } else if (editingActivity.refType === 'note') {
          nextNotes = prev.notes.map((n) => (n.id === editingActivity.refId ? { ...n, title: nextTitle, updatedAt: now } : n));
        } else if (editingActivity.refType === 'goal') {
          nextGoals = prev.goals.map((g) => (g.id === editingActivity.refId ? { ...g, title: nextTitle, updatedAt: now } : g));
        } else if (editingActivity.refType === 'event') {
          nextEvents = prev.events.map((ev) => (ev.id === editingActivity.refId ? { ...ev, title: nextTitle, updatedAt: now } : ev));
        } else if (editingActivity.refType === 'focus') {
          nextFocus = prev.focusSessions.map((fs) => (fs.id === editingActivity.refId ? { ...fs, label: nextTitle } : fs));
        }
      }

      return {
        ...prev,
        tasks: nextTasks,
        habits: nextHabits,
        notes: nextNotes,
        goals: nextGoals,
        events: nextEvents,
        focusSessions: nextFocus,
        activities: prev.activities.map((a) =>
          a.id === editingActivity.id
            ? { ...a, action: nextAction, title: nextTitle, module: activityForm.module, timestamp: now }
            : a
        ),
      };
    });
    showToast(isEn ? 'History updated.' : 'Riwayat diperbarui.');
    setActivityModalOpen(false);
  };

  const deleteActivityEntry = (act: ActivityEntry) => {
    const trashItem = createTrashItem({
      type: 'activity',
      module: act.module || 'dashboard',
      title: act.title || act.action,
      subtitle: `${isEn ? 'History' : 'Riwayat'} · ${translateActivityAction(act.action, resolvedLanguage)}`,
      payload: act,
    });
    const keys = getActivitySuppressionKeys(act);
    updateData((prev) => ({
      ...prev,
      activities: prev.activities.filter((a) => a.id !== act.id),
      suppressedActivities: addSuppressionKeys(prev.suppressedActivities, keys),
      trash: [trashItem, ...(prev.trash || [])],
    }));
  };

  const shortTodayLabel = useMemo(() => {
    const d = new Date(today + 'T00:00:00');
    return d.toLocaleDateString(isEn ? 'en-US' : 'id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, [today, isEn]);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Top Row Greeting + Evaluasi Button */}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#14162D] dark:text-[#F0F2FF] truncate">
            {getGreeting(resolvedLanguage)}{userName ? `, ${userName}` : ''}
          </h2>
          <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#5E658C] dark:text-[#8E95BD] mt-1 tabular-nums truncate">
            <CalendarDays className="w-4 h-4 shrink-0 text-[#666E96] dark:text-[#8E95BD]" />
            <span>
              {formatFullToday(resolvedLanguage)}
              {isBirthdayToday ? ` · ${isEn ? 'Happy Birthday!' : 'Selamat Ulang Tahun!'}` : ''}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setWeeklyReviewOpen(true)}
          className="editorial-btn editorial-primary min-h-[40px] px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold rounded-2xl cursor-pointer shrink-0 whitespace-nowrap"
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>{isEn ? 'Review' : 'Evaluasi'}</span>
        </button>
      </div>

      {/* Hero Section: Focus & Productivity Adaptive Landscape / Custom Photo Card + Quick Shortcuts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Left: Adaptive Time-of-Day or Custom Photo Focus Hero Card */}
        <div
          className={`lg:col-span-7 min-w-0 relative overflow-hidden rounded-[26px] p-6 sm:p-8 min-h-[295px] sm:min-h-[330px] flex flex-col justify-between gap-6 border border-white/65 dark:border-white/15 shadow-[0_22px_48px_-18px_rgba(74,90,190,0.34)] ${
            heroBanner.photoDataUrl ? 'bg-[#14162D]' : activeDayTheme.bgClass
          }`}
        >
          {heroBanner.photoDataUrl ? (
            <>
              <img
                src={heroBanner.photoDataUrl}
                alt={displayHeroTitle}
                className="pointer-events-none absolute inset-0 w-full h-full object-cover select-none"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#14162D]/80 via-[#14162D]/45 to-[#14162D]/15"
              />
            </>
          ) : (
            <>
              {/* Dynamic Pagi / Siang / Sore / Malam Lake Landscape SVG */}
              <svg
                aria-hidden="true"
                viewBox="0 0 800 440"
                preserveAspectRatio="xMidYMid slice"
                className="pointer-events-none absolute inset-0 w-full h-full select-none"
              >
                <defs>
                  <linearGradient id="lsHeroSky" x1="0%" y1="0%" x2="100%" y2="85%">
                    <stop offset="0%" stopColor={activeDayTheme.sky[0]} />
                    <stop offset="38%" stopColor={activeDayTheme.sky[1]} />
                    <stop offset="68%" stopColor={activeDayTheme.sky[2]} />
                    <stop offset="100%" stopColor={activeDayTheme.sky[3]} />
                  </linearGradient>
                  <radialGradient
                    id="lsHeroSunGlow"
                    cx={`${Math.round((activeDayTheme.celestialX / 800) * 100)}%`}
                    cy={`${Math.round((activeDayTheme.celestialY / 440) * 100)}%`}
                    r="42%"
                  >
                    <stop offset="0%" stopColor={activeDayTheme.celestialFill} stopOpacity="0.95" />
                    <stop offset="30%" stopColor={activeDayTheme.glowColor} stopOpacity="0.64" />
                    <stop offset="68%" stopColor={activeDayTheme.sky[2]} stopOpacity="0.22" />
                    <stop offset="100%" stopColor={activeDayTheme.sky[1]} stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="lsHeroWater" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={activeDayTheme.water[0]} stopOpacity="0.92" />
                    <stop offset="48%" stopColor={activeDayTheme.water[1]} stopOpacity="0.78" />
                    <stop offset="76%" stopColor={activeDayTheme.water[2]} stopOpacity="0.74" />
                    <stop offset="100%" stopColor={activeDayTheme.water[3]} stopOpacity="0.88" />
                  </linearGradient>
                  <linearGradient id="lsHeroLeftScrim" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={activeDayTheme.scrim[0]} stopOpacity="0.92" />
                    <stop offset="42%" stopColor={activeDayTheme.scrim[1]} stopOpacity="0.72" />
                    <stop offset="75%" stopColor={activeDayTheme.scrim[2]} stopOpacity="0.14" />
                    <stop offset="100%" stopColor={activeDayTheme.scrim[2]} stopOpacity="0" />
                  </linearGradient>
                </defs>

                <rect width="800" height="440" fill="url(#lsHeroSky)" />
                <rect width="800" height="440" fill="url(#lsHeroSunGlow)" />

                {/* Twinkling Stars during Night phase */}
                {activeDayTheme.isNight && (
                  <g fill="#FFFFFF">
                    <circle cx="430" cy="48" r="1.6" opacity="0.85" />
                    <circle cx="482" cy="78" r="1.2" opacity="0.65" />
                    <circle cx="525" cy="42" r="2" opacity="0.9" />
                    <circle cx="655" cy="56" r="1.5" opacity="0.8" />
                    <circle cx="715" cy="84" r="1.8" opacity="0.75" />
                    <circle cx="755" cy="45" r="1.3" opacity="0.7" />
                    <circle cx="465" cy="128" r="1.2" opacity="0.55" />
                    <circle cx="672" cy="135" r="1.4" opacity="0.6" />
                    <circle cx="745" cy="148" r="1.6" opacity="0.7" />
                  </g>
                )}

                {/* Soft Clouds */}
                <path
                  d="M360,125 Q430,85 520,118 Q600,72 705,112 Q760,96 810,120 L810,0 L360,0 Z"
                  fill="#FFFFFF"
                  opacity={activeDayTheme.cloudOpacity * 0.65}
                />
                <path
                  d="M440,168 Q515,135 585,158 Q660,124 755,155 Q785,146 810,158 L810,205 L440,205 Z"
                  fill={activeDayTheme.cloudFill}
                  opacity={activeDayTheme.cloudOpacity}
                />

                {/* Sun or Crescent Moon */}
                <circle
                  cx={activeDayTheme.celestialX}
                  cy={activeDayTheme.celestialY}
                  r={activeDayTheme.celestialR * 1.68}
                  fill={activeDayTheme.glowColor}
                  opacity={activeDayTheme.isNight ? 0.2 : 0.34}
                />
                <circle
                  cx={activeDayTheme.celestialX}
                  cy={activeDayTheme.celestialY}
                  r={activeDayTheme.celestialR}
                  fill={activeDayTheme.celestialFill}
                  opacity="0.95"
                />
                {activeDayTheme.isNight && (
                  <circle
                    cx={activeDayTheme.celestialX + 11}
                    cy={activeDayTheme.celestialY - 6}
                    r={activeDayTheme.celestialR * 0.84}
                    fill={activeDayTheme.sky[1]}
                  />
                )}

                {/* Distant Layered Mountains */}
                <path
                  d="M180,256 Q285,222 390,248 Q475,214 555,244 Q645,198 730,224 Q770,210 805,222 L805,264 L180,264 Z"
                  fill={activeDayTheme.mountainBack}
                  opacity="0.46"
                />
                <path
                  d="M310,262 Q410,236 495,254 Q585,232 675,242 Q745,212 805,236 L805,268 L310,268 Z"
                  fill={activeDayTheme.mountainFront}
                  opacity="0.52"
                />

                {/* Tranquil Water Surface & Ripples */}
                <rect x="0" y="260" width="800" height="180" fill="url(#lsHeroWater)" />
                <ellipse cx={activeDayTheme.celestialX} cy="276" rx="54" ry="8" fill={activeDayTheme.rippleColor} opacity="0.55" />
                <ellipse cx={activeDayTheme.celestialX - 2} cy="296" rx="44" ry="6" fill={activeDayTheme.rippleColor} opacity="0.42" />
                <ellipse cx={activeDayTheme.celestialX} cy="316" rx="64" ry="7" fill={activeDayTheme.rippleColor} opacity="0.32" />
                <ellipse cx={activeDayTheme.celestialX - 4} cy="340" rx="48" ry="6" fill={activeDayTheme.rippleColor} opacity="0.22" />
                <ellipse cx={activeDayTheme.celestialX} cy="368" rx="72" ry="7" fill={activeDayTheme.rippleColor} opacity="0.16" />
                <path
                  d="M0,342 Q180,322 360,348 T720,336 L800,340 L800,440 L0,440 Z"
                  fill={activeDayTheme.water[0]}
                  opacity="0.2"
                />

                {/* Left Readability Scrim */}
                <rect width="800" height="440" fill="url(#lsHeroLeftScrim)" />
              </svg>

              {/* Dark Mode Atmospheric Scrim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 hidden dark:block bg-gradient-to-r from-[#121636]/75 via-[#1C2150]/45 to-transparent"
              />
            </>
          )}

          {/* Top Content: Title + Subtitle + Top-Right Edit Button */}
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="min-w-0 max-w-[360px] pt-1">
              <h3 className="font-display text-2xl sm:text-[28px] font-bold text-white leading-[1.18] tracking-tight drop-shadow-2xs">
                {displayHeroTitle}
              </h3>
              <p className="text-xs sm:text-sm text-white/90 mt-3 leading-relaxed">
                {displayHeroSubtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={openHeroEdit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/90 hover:bg-white dark:bg-[#191E36]/85 dark:hover:bg-[#23294A] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold border border-white/90 dark:border-white/15 shadow-[0_8px_20px_-6px_rgba(32,42,102,0.28)] transition-all duration-150 cursor-pointer active:scale-95 shrink-0"
              aria-label={isEn ? 'Edit banner text and quote' : 'Edit judul dan kutipan'}
            >
              <Settings2 className="w-3.5 h-3.5 text-[#5E55E8] dark:text-[#9C96FB]" />
              <span>Edit</span>
            </button>
          </div>

          {/* Bottom-Left Frosted Glass Quote Card */}
          <div className="relative z-10 max-w-[345px]">
            <div className="rounded-[20px] bg-white/18 dark:bg-black/25 backdrop-blur-md border border-white/30 dark:border-white/15 px-4 sm:px-5 py-3.5 shadow-[0_10px_28px_-10px_rgba(24,32,90,0.3)]">
              <p className="text-xs sm:text-[13px] font-medium text-white leading-relaxed">
                &ldquo;{displayHeroQuote}&rdquo;
              </p>
              {displayHeroAuthor && (
                <p className="text-[11px] font-semibold text-white/80 mt-1.5">
                  &mdash; {displayHeroAuthor}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right: Quick Action Cloud Rows */}
        <div className="lg:col-span-5 min-w-0 paper-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
              {isEn ? 'Quick Shortcuts' : 'Pintasan Cepat'}
            </h3>
            <span className="text-xs font-medium text-[#6A7198] dark:text-[#8E95BD] tabular-nums">
              {shortTodayLabel}
            </span>
          </div>

          <div className="space-y-3 flex-1 flex flex-col justify-center">
            <button
              type="button"
              onClick={openTaskCreate}
              className="interactive-row w-full rounded-[18px] border border-white/90 dark:border-white/10 bg-white/92 dark:bg-[#191E36]/90 px-4 py-3 flex items-center justify-between gap-3 text-left shadow-[0_6px_18px_-10px_rgba(74,84,160,0.16)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#635CF0] to-[#4A7FF7] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Plus className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                    {isEn ? 'Add Task' : 'Tambah Tugas'}
                  </p>
                  <p className="text-[11px] text-[#6A7198] dark:text-[#8E95BD] truncate tabular-nums">
                    {stats.todayTasks.length} {isEn ? 'pending today' : 'belum selesai'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#858CB2] shrink-0" />
            </button>

            <button
              type="button"
              onClick={openNoteCreate}
              className="interactive-row w-full rounded-[18px] border border-white/90 dark:border-white/10 bg-white/92 dark:bg-[#191E36]/90 px-4 py-3 flex items-center justify-between gap-3 text-left shadow-[0_6px_18px_-10px_rgba(74,84,160,0.16)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#F45B69] to-[#FB7185] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <NotebookPen className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                    {isEn ? 'Write Note' : 'Tulis Catatan'}
                  </p>
                  <p className="text-[11px] text-[#6A7198] dark:text-[#8E95BD] truncate tabular-nums">
                    {data.notes.length} {isEn ? 'saved notes' : 'catatan'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#858CB2] shrink-0" />
            </button>

            <button
              type="button"
              onClick={openTxCreate}
              className="interactive-row w-full rounded-[18px] border border-white/90 dark:border-white/10 bg-white/92 dark:bg-[#191E36]/90 px-4 py-3 flex items-center justify-between gap-3 text-left shadow-[0_6px_18px_-10px_rgba(74,84,160,0.16)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0FB4A3] to-[#2DD4BF] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Wallet className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                    {isEn ? 'Log Money' : 'Catat Keuangan'}
                  </p>
                  <p className="text-[11px] text-[#6A7198] dark:text-[#8E95BD] truncate tabular-nums font-mono">
                    {isEn ? 'Balance:' : 'Saldo:'} {formatCurrency(stats.totalBalance)}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#858CB2] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => quickAddWater(250)}
              className="interactive-row w-full rounded-[18px] border border-white/90 dark:border-white/10 bg-white/92 dark:bg-[#191E36]/90 px-4 py-3 flex items-center justify-between gap-3 text-left shadow-[0_6px_18px_-10px_rgba(74,84,160,0.16)] cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#2B8EF2] to-[#56CCF2] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Droplets className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                    {isEn ? 'Log Water (+250 ml)' : 'Catat Minum (+250 ml)'}
                  </p>
                  <p className="text-[11px] text-[#6A7198] dark:text-[#8E95BD] truncate tabular-nums">
                    {isEn ? 'Today:' : 'Hari ini:'} {stats.waterToday} ml
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#858CB2] shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* Today's Summary Trio */}
      <section className="card-summary-vibrant p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
            {isEn ? "Today's Summary" : 'Ringkasan Hari Ini'}
          </h3>
          <button
            type="button"
            onClick={() => setActiveModule('analytics')}
            className="text-[11px] sm:text-xs font-semibold text-[#625BE2] dark:text-[#9C96FB] hover:underline cursor-pointer"
          >
            {isEn ? 'View Analytics' : 'Lihat Statistik'} &rarr;
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-stretch">
          {/* Pastel Card 1: Tasks */}
          <button
            type="button"
            onClick={() => setActiveModule('tasks')}
            className="pastel-amber p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#9A5811] dark:text-[#F6C87E] truncate">
                {isEn ? 'Tasks' : 'Tugas'}
              </span>
              <span className="w-7 h-7 rounded-full bg-white/80 dark:bg-black/25 text-[#D97706] dark:text-[#F6C87E] flex items-center justify-center shrink-0 shadow-2xs">
                <CheckSquare className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="flex items-end justify-between gap-1.5 min-w-0">
              <div className="min-w-0">
                <p className="font-display text-xl sm:text-2xl font-bold text-[#14162D] dark:text-[#FFF3D6] tabular-nums leading-tight">
                  {stats.totalPending}
                  <span className="text-xs sm:text-sm font-semibold"> {isEn ? 'left' : 'tersisa'}</span>
                </p>
                <p className="text-[11px] text-[#7A5428] dark:text-[#DFC48E] mt-0.5 tabular-nums truncate">
                  {stats.totalDone} {isEn ? 'done' : 'selesai'}
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-[#B45309] dark:text-[#F6C87E] tabular-nums shrink-0">
                {stats.taskCompletionPct}%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#14162D]/10 dark:bg-white/15 overflow-hidden">
              <div className="h-full rounded-full bg-[#E08724] dark:bg-[#F59E0B] transition-all duration-300" style={{ width: `${stats.taskCompletionPct}%` }} />
            </div>
          </button>

          {/* Pastel Card 2: Habits */}
          <button
            type="button"
            onClick={() => setActiveModule('habits')}
            className="pastel-sky p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1D5EA8] dark:text-[#84C2FA] truncate">
                {isEn ? 'Habits' : 'Kebiasaan'}
              </span>
              <span className="w-7 h-7 rounded-full bg-white/80 dark:bg-black/25 text-[#2B7DE0] dark:text-[#84C2FA] flex items-center justify-center shrink-0 shadow-2xs">
                <Repeat className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="flex items-end justify-between gap-1.5 min-w-0">
              <div className="min-w-0">
                <p className="font-display text-xl sm:text-2xl font-bold text-[#14162D] dark:text-[#E2EEFD] tabular-nums leading-tight">
                  {stats.doneHabitsToday}/{stats.dueHabitsToday.length}
                </p>
                <p className="text-[11px] text-[#355E8C] dark:text-[#A5C6EE] mt-0.5 tabular-nums truncate">
                  {isEn ? 'Water' : 'Air'} {stats.waterToday} ml
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-[#1D5EA8] dark:text-[#84C2FA] tabular-nums shrink-0">
                {stats.habitRateToday}%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#14162D]/10 dark:bg-white/15 overflow-hidden">
              <div className="h-full rounded-full bg-[#3A95E8] dark:bg-[#60A5FA] transition-all duration-300" style={{ width: `${stats.habitRateToday}%` }} />
            </div>
          </button>

          {/* Pastel Card 3: Finance */}
          <button
            type="button"
            onClick={() => setActiveModule('finance')}
            className="pastel-rose p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#A62B50] dark:text-[#F69AB6] truncate">
                {stats.safeToSpendToday !== null ? (isEn ? 'Daily Limit' : 'Batas Harian') : isEn ? 'Balance' : 'Saldo'}
              </span>
              <span className="w-7 h-7 rounded-full bg-white/80 dark:bg-black/25 text-[#D63F6A] dark:text-[#F69AB6] flex items-center justify-center shrink-0 shadow-2xs">
                <Wallet className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-mono text-base sm:text-xl font-bold text-[#14162D] dark:text-[#FDE3E7] truncate tabular-nums">
                {stats.safeToSpendToday !== null
                  ? formatCurrency(stats.safeToSpendToday)
                  : formatCurrency(stats.totalBalance)}
              </p>
              <p className="text-[11px] text-[#7D364E] dark:text-[#E7A9B1] mt-0.5 truncate tabular-nums">
                -{formatCurrency(stats.monthExpense)}
              </p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#14162D]/10 dark:bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#E24A72] dark:bg-[#EC6473] transition-all duration-300"
                style={{
                  width: `${
                    stats.monthIncome > 0
                      ? Math.min(100, Math.round((stats.monthExpense / stats.monthIncome) * 100))
                      : stats.avgGoalProgress
                  }%`,
                }}
              />
            </div>
          </button>
        </div>
      </section>

      {/* Symmetric 3-Column Bento Grid: Tugas Hari Ini | Kalender | Catatan & Jadwal */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Column 1: Solid Cloud-White Task Focus Card */}
        <div className="xl:col-span-4 min-w-0 card-tasks-vibrant p-5 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 h-full">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? 'Today’s Tasks' : 'Tugas Hari Ini'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule('tasks')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E55E8] dark:text-[#9C96FB] hover:underline cursor-pointer shrink-0"
              >
                <span>{isEn ? 'All' : 'Semua'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {stats.todayTasks.length === 0 ? (
              <div className="py-8 sm:py-10 text-center text-xs text-[#6A7198] dark:text-[#8E95BD] paper-well px-4">
                {isEn
                  ? 'No tasks left for today.'
                  : 'Semua tugas hari ini sudah beres.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {stats.todayTasks.slice(0, 5).map((t) => {
                  const overdue = isTaskOverdue(t, today);
                  const isEditing = inlineEditId === t.id;
                  return (
                    <div
                      key={t.id}
                      className="interactive-row rounded-2xl border border-[#E4E8FA] dark:border-[#2C3358] bg-[#F8F9FF] dark:bg-[#191E36] px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 group"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleTaskQuick(t.id)}
                          className="w-6 h-6 rounded-full border border-[#C6CDF0] dark:border-[#3D4570] hover:border-[#665DF0] dark:hover:border-[#8B84F8] hover:scale-105 active:scale-90 flex items-center justify-center shrink-0 cursor-pointer transition-all"
                          aria-label={isEn ? `Complete ${t.title}` : `Selesaikan ${t.title}`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              overdue
                                ? 'bg-[#E24A72]'
                                : t.priority === 'tinggi'
                                ? 'bg-[#F59E0B]'
                                : 'bg-[#665DF0]/80'
                            }`}
                          />
                        </button>
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={inlineEditTitle}
                              onChange={(e) => setInlineEditTitle(e.target.value)}
                              onBlur={() => saveInlineTitle(t)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveInlineTitle(t);
                                if (e.key === 'Escape') setInlineEditId(null);
                              }}
                              className="editorial-input w-full px-2.5 py-1 text-xs sm:text-sm"
                            />
                          ) : (
                            <p
                              onClick={() => {
                                setInlineEditId(t.id);
                                setInlineEditTitle(t.title);
                              }}
                              className="text-xs sm:text-sm font-semibold truncate text-[#14162D] dark:text-[#F0F2FF] cursor-text"
                              title={isEn ? 'Click to rename' : 'Klik untuk ubah nama'}
                            >
                              {t.title}
                            </p>
                          )}
                          <p className="text-[11px] text-[#6A7198] dark:text-[#8E95BD] mt-0.5 truncate">
                            {overdue ? (
                              <span className="text-[#E24A72] dark:text-[#F69AB6] font-semibold">
                                {isEn ? 'Overdue · ' : 'Terlambat · '}
                              </span>
                            ) : (
                              ''
                            )}
                            {translateStoredCategory(t.priority, resolvedLanguage)}
                            {t.project ? ` · ${t.project}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setInlineEditId(t.id);
                            setInlineEditTitle(t.title);
                          }}
                          className="btn-edit-icon w-7 h-7 sm:w-8 sm:h-8 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                          aria-label={isEn ? 'Quick edit' : 'Edit cepat'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            startFocusTimer({
                              taskId: t.id,
                              label: t.title,
                              minutes: t.estimatedMinutes || 25,
                              mode: 'pomodoro',
                            })
                          }
                          className="btn-focus-soft w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center cursor-pointer transition-all active:scale-90"
                          title={isEn ? 'Start 25-min focus session' : 'Mulai sesi fokus 25 menit'}
                          aria-label={isEn ? 'Start Focus' : 'Mulai Fokus'}
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-3 sm:pt-4 border-t border-[#DCE1F7] dark:border-[#293052] text-[11px] sm:text-xs text-[#4B5174] dark:text-[#BFC4E2] tabular-nums">
            <span>
              {stats.todayDone} {isEn ? 'tasks completed today' : 'tugas selesai hari ini'}
            </span>
          </div>
        </div>

        {/* Column 2: Interactive Mini Calendar */}
        <div className="xl:col-span-4 min-w-0 card-calendar-vibrant p-5 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 h-full">
          <div className="space-y-3.5 sm:space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? 'Calendar' : 'Kalender'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule('calendar')}
                className="text-[11px] sm:text-xs font-semibold text-[#625BE2] dark:text-[#9C96FB] hover:underline cursor-pointer"
              >
                {isEn ? 'View full' : 'Lihat penuh'} &rarr;
              </button>
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => shiftMiniMonth(-1)}
                className="editorial-btn editorial-secondary w-7 h-7 sm:w-8 sm:h-8 p-0 cursor-pointer"
                aria-label={isEn ? 'Previous month' : 'Bulan sebelumnya'}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-display text-xs sm:text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                {MONTH_NAMES_SHORT[miniMonth - 1]} {miniYear}
              </span>
              <button
                type="button"
                onClick={() => shiftMiniMonth(1)}
                className="editorial-btn editorial-secondary w-7 h-7 sm:w-8 sm:h-8 p-0 cursor-pointer"
                aria-label={isEn ? 'Next month' : 'Bulan berikutnya'}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
              {(isEn ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']).map((d) => (
                <span key={d} className="text-[10px] font-bold uppercase tracking-wider text-[#7C82A6] dark:text-[#858CB2]">
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {miniCalCells.map((c, idx) => {
                if (!c.dateISO || !c.dayNum) {
                  return <div key={`empty-${idx}`} className="h-8 sm:h-9" />;
                }
                const isSelected = selectedMiniDate === c.dateISO;
                const tileClass =
                  c.kind === 'today'
                    ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] text-white font-bold shadow-xs'
                    : c.kind === 'birthday'
                    ? 'bg-[#FFE0EB] text-[#A62B50] font-bold dark:bg-[#4A1E2E] dark:text-[#F9A8C9]'
                    : c.kind === 'event'
                    ? 'bg-[#3B9EE8] text-white font-semibold'
                    : c.kind === 'task'
                    ? 'bg-[#FFEBD4] text-[#9A5811] font-semibold dark:bg-[#4A361C] dark:text-[#F8CC84]'
                    : c.kind === 'habit'
                    ? 'bg-[#0D9D8E] text-white font-semibold'
                    : 'bg-[#F3F5FF] dark:bg-[#1D2440] text-[#4B5174] dark:text-[#BFC4E2] hover:bg-[#E7EBFF] dark:hover:bg-[#283154]';
                return (
                  <button
                    key={c.dateISO}
                    type="button"
                    onClick={() => setSelectedMiniDate(c.dateISO!)}
                    title={formatDate(c.dateISO, data.settings.dateFormat, resolvedLanguage)}
                    className={`interactive-tile h-8 sm:h-9 rounded-xl text-[11px] sm:text-xs font-mono flex items-center justify-center cursor-pointer tabular-nums ${tileClass} ${
                      isSelected ? 'ring-2 ring-[#746DF0] dark:ring-[#9C96FB] ring-offset-1 ring-offset-white dark:ring-offset-[#162038]' : ''
                    }`}
                  >
                    {c.dayNum}
                  </button>
                );
              })}
            </div>

            {/* Inline Interactive Selected Date Preview */}
            <div className="paper-well px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0">
                <p className="font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums truncate">
                  {formatDate(selectedMiniDate, data.settings.dateFormat, resolvedLanguage)}
                  {selectedMiniSummary.isBirthday && (
                    <span className="ml-1.5 font-semibold text-[#A62B50] dark:text-[#F9A8C9]">
                      · {isEn ? 'Birthday' : 'Ulang Tahun'}
                    </span>
                  )}
                </p>
                <p className="text-[#7C82A6] dark:text-[#858CB2] truncate tabular-nums">
                  {selectedMiniSummary.importantDates.length > 0
                    ? `${selectedMiniSummary.importantDates[0].title} · `
                    : ''}
                  {selectedMiniSummary.events.length} {isEn ? 'events' : 'acara'} · {selectedMiniSummary.tasks.length} {isEn ? 'tasks' : 'tugas'} · {selectedMiniSummary.habitsDone} {isEn ? 'habits' : 'kebiasaan'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('calendar')}
                className="editorial-btn btn-focus-soft px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                {isEn ? 'Open' : 'Buka'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 pt-3 sm:pt-4 border-t border-[#CBE0F9] dark:border-[#283A61] text-[10px] sm:text-[11px] text-[#4B5174] dark:text-[#BFC4E2]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#746DF0]" /> {isEn ? 'Today' : 'Hari Ini'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#E24A72]" /> {isEn ? 'Birthday' : 'Ultah'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#3B9EE8]" /> {isEn ? 'Event' : 'Acara'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#E08724]" /> {isEn ? 'Task' : 'Tugas'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#0D9D8E]" /> {isEn ? 'Habit' : 'Kebiasaan'}
            </span>
          </div>
        </div>

        {/* Column 3: Catatan & Agenda Spotlight */}
        <div className="md:col-span-2 xl:col-span-4 min-w-0 card-notes-vibrant p-5 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 h-full">
          <div className="space-y-3.5 sm:space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? 'Notes & Schedule' : 'Catatan & Jadwal'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModule('notes')}
                className="text-[11px] sm:text-xs font-semibold text-[#625BE2] dark:text-[#9C96FB] hover:underline cursor-pointer"
              >
                {isEn ? 'All' : 'Semua'}
              </button>
            </div>

            {upcomingSchedule.length === 0 && latestNotes.length === 0 ? (
              <div className="py-8 sm:py-10 text-center text-xs text-[#7C82A6] dark:text-[#858CB2] paper-well px-4">
                {isEn ? 'No upcoming notes or schedule yet.' : 'Belum ada catatan atau jadwal terdekat.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingSchedule.slice(0, 2).map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveModule(item.kind === 'event' ? 'calendar' : 'tasks')}
                    className={`w-full text-left p-3.5 sm:p-4 cursor-pointer ${
                      idx === 0
                        ? 'obs-row shadow-xs hover:brightness-105 active:scale-[0.99] transition-all'
                        : 'interactive-row rounded-2xl border border-[#DCE1F7] dark:border-[#2C3358] bg-white/95 dark:bg-[#191E36]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold truncate ${
                          idx === 0 ? 'text-white dark:text-[#0E1124]' : 'text-[#14162D] dark:text-[#F0F2FF]'
                        }`}
                      >
                        {item.title}
                      </span>
                      <CalendarClock
                        className={`w-3.5 h-3.5 shrink-0 ${
                          idx === 0 ? 'text-white/85 dark:text-[#0E1124]/80' : 'text-[#746DF0] dark:text-[#9C96FB]'
                        }`}
                      />
                    </div>
                    <p
                      className={`text-[11px] mt-0.5 tabular-nums ${
                        idx === 0 ? 'text-white/85 dark:text-[#0E1124]/80' : 'text-[#7C82A6] dark:text-[#858CB2]'
                      }`}
                    >
                      {formatDate(item.date, data.settings.dateFormat, resolvedLanguage)} · {item.time}
                    </p>
                  </button>
                ))}

                {latestNotes.slice(0, 2).map((nt) => (
                  <button
                    key={nt.id}
                    type="button"
                    onClick={() => setActiveModule('notes')}
                    className="interactive-row w-full text-left rounded-2xl border border-[#DCE1F7] dark:border-[#2C3358] bg-white/95 dark:bg-[#191E36] p-3.5 sm:p-4 cursor-pointer"
                  >
                    <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                      {nt.title}
                    </p>
                    <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] line-clamp-2 mt-0.5">
                      {nt.content}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 sm:pt-4 border-t border-[#DAD2FA] dark:border-[#342F5E] text-[11px] sm:text-xs text-[#4B5174] dark:text-[#C4B5E8] tabular-nums">
            <span>
              {data.notes.length} {isEn ? 'saved notes' : 'catatan tersimpan'}
            </span>
          </div>
        </div>
      </section>

      {/* Focus Timer & Daily Habits Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        <div className="lg:col-span-5 min-w-0">
          <FocusTimerWidget className="h-full flex flex-col justify-between" />
        </div>

        <div className="lg:col-span-7 min-w-0 card-habits-vibrant p-5 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5 h-full">
          <div className="space-y-3.5 sm:space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? "Today's Habits" : 'Kebiasaan Hari Ini'}
                </h3>
                <p className="text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums">
                  {stats.doneHabitsToday}/{stats.dueHabitsToday.length} {isEn ? 'done' : 'selesai'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModule('habits')}
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#625BE2] dark:text-[#9C96FB] hover:underline cursor-pointer shrink-0"
              >
                <span>{isEn ? 'All' : 'Semua'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {stats.dueHabitsToday.length === 0 ? (
              <div className="py-7 sm:py-10 text-center text-xs text-[#7C82A6] dark:text-[#858CB2] paper-well px-4">
                {isEn ? 'No habits scheduled for today.' : 'Belum ada kebiasaan hari ini.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {stats.dueHabitsToday.slice(0, 6).map((h) => {
                  const done = h.completedDates.includes(today);
                  return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => toggleHabitQuick(h.id)}
                        className={`interactive-row w-full rounded-2xl border px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 text-left cursor-pointer ${
                          done
                            ? 'bg-[#ECEBFF] dark:bg-[#222449] border-[#C5C1FA] dark:border-[#3E3D78]'
                            : 'border-[#DCE1F7] dark:border-[#2C3358] bg-white/95 dark:bg-[#191E36]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                              done
                                ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] border-transparent text-white shadow-xs'
                                : 'border-[#C6CDF0] dark:border-[#3D4570]'
                            }`}
                          >
                            {done && <Check className="w-3 h-3" />}
                          </span>
                          <span className={`text-xs font-semibold truncate ${done ? 'line-through text-[#7C82A6] dark:text-[#858CB2]' : 'text-[#14162D] dark:text-[#F0F2FF]'}`}>
                            {h.name}
                          </span>
                        </span>
                        <span className="text-[10px] sm:text-[11px] text-[#7C82A6] dark:text-[#858CB2] shrink-0">
                          {translateStoredCategory(h.category, resolvedLanguage)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 sm:pt-4 border-t border-[#C4E8F1] dark:border-[#26415E] flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#4B5174] dark:text-[#BFC4E2] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5 text-[#0E698C] dark:text-[#74D2F5]" />
                <span>
                  {isEn ? 'Drinking water:' : 'Air minum:'}{' '}
                  <strong className="text-[#14162D] dark:text-[#F0F2FF]">{stats.waterToday} ml</strong>
                </span>
              </span>
              <button
                type="button"
                onClick={() => quickAddWater(250)}
                className="editorial-btn btn-water px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>+250 ml</span>
              </button>
            </div>
          </div>
        </section>

        {/* Productivity Chart & Recent Activities */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
          <div className="lg:col-span-8 min-w-0 paper-card p-5 sm:p-6 flex flex-col justify-between h-full">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 sm:mb-4">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? '7-Day Activity' : 'Aktivitas 7 Hari'}
              </h3>
              <div className="flex items-center gap-3.5 text-[11px] sm:text-xs text-[#4B5174] dark:text-[#BFC4E2]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#665DF0] inline-block" />
                  {isEn ? 'Tasks' : 'Tugas'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3EAAD0] inline-block" />
                  {isEn ? 'Habits' : 'Kebiasaan'}
                </span>
              </div>
            </div>
            <SimpleBarChart
              data={productivity7Days}
              height={190}
              emptyText={isEn ? 'No data this week yet.' : 'Belum ada data minggu ini.'}
              lang={resolvedLanguage}
              selectedIndex={selectedChartDay?.index ?? null}
              onBarClick={(_, idx) => {
                const target = productivity7Days[idx];
                if (target) setSelectedChartDay({ index: idx, dateISO: target.dateISO });
              }}
            />
          </div>

          <div className="lg:col-span-4 min-w-0 card-tasks-vibrant p-5 sm:p-6 flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between mb-3.5 sm:mb-4">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'Recent Activity' : 'Aktivitas Terbaru'}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveModule('analytics')}
                  className="text-xs font-semibold text-[#5E55E8] dark:text-[#9C96FB] hover:underline cursor-pointer"
                >
                  {isEn ? 'Stats' : 'Statistik'} &rarr;
                </button>
              </div>
              {data.activities.length === 0 ? (
                <p className="text-xs text-[#6A7198] dark:text-[#8E95BD] py-6 sm:py-8 text-center">
                  {isEn ? 'No activity yet.' : 'Belum ada aktivitas.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.activities.slice(0, 5).map((act) => (
                    <div key={act.id} className="interactive-row rounded-2xl border border-[#E4E8FA] dark:border-[#2C3358] bg-[#F8F9FF] dark:bg-[#191E36] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="text-[#4B5174] dark:text-[#BFC4E2] truncate">
                          <span className="font-semibold text-[#14162D] dark:text-[#F0F2FF]">
                            {translateActivityAction(act.action, resolvedLanguage)}:
                          </span>{' '}
                          {act.title}
                        </p>
                        <p className="text-[#7C82A6] dark:text-[#858CB2] tabular-nums font-mono text-[10px]">
                          {formatRelativeTimeID(act.timestamp, resolvedLanguage)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openActivityReplace(act)}
                          className="btn-edit-icon w-7 h-7 cursor-pointer"
                          title={isEn ? 'Replace history' : 'Ganti riwayat'}
                          aria-label={isEn ? 'Replace history' : 'Ganti riwayat'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteActivityEntry(act)}
                          className="btn-danger-ghost w-7 h-7 cursor-pointer"
                          title={isEn ? 'Delete history' : 'Hapus riwayat'}
                          aria-label={isEn ? 'Delete history' : 'Hapus riwayat'}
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
        </section>

      {/* Complete Task Modal */}
      <Modal open={taskModalOpen} onClose={() => setTaskModalOpen(false)} title={isEn ? 'Add Task' : 'Tambah Tugas'}>
        <form onSubmit={saveTaskCreate} className="space-y-4">
          {taskError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-xl">
              {taskError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Task Name *' : 'Nama Tugas *'}
            </label>
            <input
              type="text"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder={isEn ? 'e.g. Prepare presentation slides' : 'Contoh: Siapkan bahan presentasi'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Notes' : 'Catatan'}
            </label>
            <textarea
              rows={2}
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
              className="editorial-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Date' : 'Tanggal'}
              </label>
              <input
                type="date"
                value={taskForm.deadlineDate}
                onChange={(e) => setTaskForm({ ...taskForm, deadlineDate: e.target.value })}
                className="editorial-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Time' : 'Jam'}
              </label>
              <input
                type="time"
                value={taskForm.deadlineTime}
                onChange={(e) => setTaskForm({ ...taskForm, deadlineTime: e.target.value })}
                className="editorial-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Priority' : 'Prioritas'}
              </label>
              <DropdownSelect
                value={taskForm.priority}
                onChange={(val) => setTaskForm({ ...taskForm, priority: val as TaskPriority })}
                ariaLabel={isEn ? 'Priority' : 'Prioritas'}
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: 'rendah', label: isEn ? 'Low' : 'Rendah' },
                  { value: 'sedang', label: isEn ? 'Medium' : 'Sedang' },
                  { value: 'tinggi', label: isEn ? 'High' : 'Tinggi' },
                ]}
              />
            </div>
          </div>

          <details className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF]/70 dark:bg-[#1D223B]/70 p-3.5 space-y-3">
            <summary className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer select-none">
              {isEn ? 'Additional options (category, repeat, subtasks)' : 'Opsi tambahan (kategori, ulangi, langkah kecil)'}
            </summary>
            <div className="pt-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Priority Box' : 'Kotak Prioritas'}
                  </label>
                  <DropdownSelect
                    value={taskForm.eisenhower}
                    onChange={(val) => setTaskForm({ ...taskForm, eisenhower: val as EisenhowerQuadrant })}
                    ariaLabel={isEn ? 'Priority Box' : 'Kotak Prioritas'}
                    className="w-full px-3 py-2 text-sm"
                    options={[
                      { value: 'q1', label: isEn ? '1. Do Now' : '1. Kerjakan Sekarang' },
                      { value: 'q2', label: isEn ? '2. Schedule' : '2. Jadwalkan' },
                      { value: 'q3', label: isEn ? '3. Delegate / Simplify' : '3. Alihkan / Ringkas' },
                      { value: 'q4', label: isEn ? '4. Relax / Later' : '4. Santai / Nanti' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Repeat' : 'Ulangi'}
                  </label>
                  <DropdownSelect
                    value={taskForm.recurrence}
                    onChange={(val) => setTaskForm({ ...taskForm, recurrence: val as TaskRecurrence })}
                    ariaLabel={isEn ? 'Repeat' : 'Ulangi'}
                    className="w-full px-3 py-2 text-sm"
                    options={[
                      { value: 'sekali', label: isEn ? 'Once' : 'Sekali' },
                      { value: 'harian', label: isEn ? 'Daily' : 'Harian' },
                      { value: 'mingguan', label: isEn ? 'Weekly' : 'Mingguan' },
                      { value: 'bulanan', label: isEn ? 'Monthly' : 'Bulanan' },
                    ]}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Category' : 'Kategori'}
                  </label>
                  <input
                    type="text"
                    value={taskForm.category}
                    onChange={(e) => setTaskForm({ ...taskForm, category: e.target.value })}
                    className="editorial-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Project' : 'Proyek'}
                  </label>
                  <input
                    type="text"
                    value={taskForm.project}
                    onChange={(e) => setTaskForm({ ...taskForm, project: e.target.value })}
                    placeholder={isEn ? 'Optional' : 'Opsional'}
                    className="editorial-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Estimate (min)' : 'Perkiraan (mnt)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={taskForm.estimatedMinutes}
                    onChange={(e) => setTaskForm({ ...taskForm, estimatedMinutes: e.target.value })}
                    className="editorial-input w-full px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              {taskForm.deadlineDate && (
                <label className="inline-flex items-center gap-2 text-xs text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToCalendarEvent}
                    onChange={(e) => setSyncToCalendarEvent(e.target.checked)}
                    className="accent-[#746DF0] dark:accent-[#827BF5]"
                  />
                  <span>{isEn ? 'Also show on Calendar' : 'Tampilkan juga di Kalender'}</span>
                </label>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                  {isEn ? 'Subtasks' : 'Langkah Kecil'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTaskSubtaskText}
                    onChange={(e) => setNewTaskSubtaskText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTaskSubtaskDraft();
                      }
                    }}
                    placeholder={isEn ? 'Add step...' : 'Tambah langkah...'}
                    className="editorial-input flex-1 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={addTaskSubtaskDraft}
                    className="editorial-btn editorial-secondary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    {isEn ? 'Add' : 'Tambah'}
                  </button>
                </div>
                {taskSubtaskDrafts.length > 0 && (
                  <div className="mt-2 rounded-2xl border border-[#DCE1F7] dark:border-[#293052] divide-y divide-[#DCE1F7] dark:divide-[#293052] overflow-hidden">
                    {taskSubtaskDrafts.map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between text-xs px-3.5 py-2 bg-white dark:bg-[#161A2E]"
                      >
                        <span>{st.title}</span>
                        <button
                          type="button"
                          onClick={() => setTaskSubtaskDrafts((prev) => prev.filter((x) => x.id !== st.id))}
                          className="text-[#7C82A6] dark:text-[#858CB2] hover:text-[#E24A72] dark:hover:text-[#F69AB6] cursor-pointer"
                        >
                          {isEn ? 'Delete' : 'Hapus'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </details>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTaskModalOpen(false)}
              className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Save Task' : 'Simpan Tugas'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete Note / Journal Modal */}
      <Modal
        open={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        title={isEn ? 'Write Note' : 'Tulis Catatan'}
        maxWidth="lg"
      >
        <form onSubmit={saveNoteCreate} className="space-y-4">
          {noteError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-xl">
              {noteError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Title *' : 'Judul *'}
            </label>
            <input
              type="text"
              value={noteForm.title}
              onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
              placeholder={isEn ? 'Note title...' : 'Judul catatan...'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Content *' : 'Isi Catatan *'}
            </label>
            <textarea
              rows={5}
              value={noteForm.content}
              onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
              placeholder={isEn ? 'Write your note here...' : 'Tulis catatan di sini...'}
              className="editorial-input w-full px-3.5 py-2.5 text-sm leading-relaxed"
              required
            />
          </div>

          <details className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF]/70 dark:bg-[#1D223B]/70 p-3.5 space-y-3">
            <summary className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer select-none">
              {isEn ? 'Additional options (type, section, date, tags)' : 'Opsi tambahan (jenis, kelompok, tanggal, label)'}
            </summary>
            <div className="pt-3 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Type' : 'Jenis'}
                  </label>
                  <DropdownSelect
                    value={noteForm.type}
                    onChange={(val) => setNoteForm({ ...noteForm, type: val as NoteItem['type'] })}
                    ariaLabel={isEn ? 'Type' : 'Jenis'}
                    className="w-full px-3 py-2 text-sm"
                    options={[
                      { value: 'catatan', label: isEn ? 'Note' : 'Catatan' },
                      { value: 'jurnal', label: isEn ? 'Daily Journal' : 'Jurnal Harian' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Section' : 'Kelompok'}
                  </label>
                  <DropdownSelect
                    value={noteForm.paraType}
                    onChange={(val) => setNoteForm({ ...noteForm, paraType: val as ParaType })}
                    ariaLabel={isEn ? 'Section' : 'Kelompok'}
                    className="w-full px-3 py-2 text-sm"
                    options={SECTION_LABELS.map((p) => ({
                      value: p.id,
                      label: p.label,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Category' : 'Kategori'}
                  </label>
                  <input
                    type="text"
                    value={noteForm.category}
                    onChange={(e) => setNoteForm({ ...noteForm, category: e.target.value })}
                    className="editorial-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Date' : 'Tanggal'}
                  </label>
                  <input
                    type="date"
                    value={noteForm.date}
                    onChange={(e) => setNoteForm({ ...noteForm, date: e.target.value })}
                    className="editorial-input w-full px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Tags (comma separated)' : 'Label (pisahkan dengan koma)'}
                  </label>
                  <input
                    type="text"
                    value={noteForm.tagsText}
                    onChange={(e) => setNoteForm({ ...noteForm, tagsText: e.target.value })}
                    placeholder={isEn ? 'ideas, reflection, project' : 'ide, refleksi, proyek'}
                    className="editorial-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-sm text-[#4B5174] dark:text-[#BFC4E2] pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noteForm.favorite}
                    onChange={(e) => setNoteForm({ ...noteForm, favorite: e.target.checked })}
                    className="accent-[#746DF0] dark:accent-[#827BF5]"
                  />
                  <span>{isEn ? 'Mark as favorite' : 'Tandai favorit'}</span>
                </label>
              </div>
            </div>
          </details>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setNoteModalOpen(false)}
              className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Save Note' : 'Simpan Catatan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete Transaction Modal */}
      <Modal open={txModalOpen} onClose={() => setTxModalOpen(false)} title={isEn ? 'Record Transaction' : 'Catat Transaksi'}>
        <form onSubmit={saveTxCreate} className="space-y-4">
          {txError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-xl">
              {txError}
            </p>
          )}
          <div>
            <label htmlFor="dash-tx-type" className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Transaction Type' : 'Jenis Transaksi'}
            </label>
            <DropdownSelect
              id="dash-tx-type"
              value={txForm.type}
              onChange={(val) => {
                const tp = val as 'pengeluaran' | 'pemasukan';
                setTxForm({
                  ...txForm,
                  type: tp,
                  category: tp === 'pengeluaran' ? EXPENSE_CATS[0] : INCOME_CATS[0],
                });
              }}
              ariaLabel={isEn ? 'Transaction Type' : 'Jenis Transaksi'}
              className="w-full px-3.5 py-2 text-sm font-semibold"
              options={[
                { value: 'pengeluaran', label: isEn ? 'Expense' : 'Pengeluaran' },
                { value: 'pemasukan', label: isEn ? 'Income' : 'Pemasukan' },
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Amount (Rp) *' : 'Nominal (Rp) *'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={txForm.amount}
              onChange={(e) => setTxForm({ ...txForm, amount: formatThousandDots(e.target.value) })}
              placeholder="0"
              className="editorial-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Category' : 'Kategori'}
              </label>
              <DropdownSelect
                value={txForm.category}
                onChange={(val) => setTxForm({ ...txForm, category: val })}
                ariaLabel={isEn ? 'Category' : 'Kategori'}
                className="w-full px-3 py-2 text-sm"
                options={(txForm.type === 'pengeluaran' ? EXPENSE_CATS : INCOME_CATS).map((c) => ({
                  value: c,
                  label: translateStoredCategory(c, resolvedLanguage),
                }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Wallet / Account' : 'Dompet / Rekening'}
              </label>
              <DropdownSelect
                value={txForm.walletId}
                onChange={(val) => setTxForm({ ...txForm, walletId: val })}
                ariaLabel={isEn ? 'Wallet / Account' : 'Dompet / Rekening'}
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: '', label: isEn ? 'No Wallet' : 'Tanpa Dompet' },
                  ...data.finance.wallets.map((w) => ({
                    value: w.id,
                    label: w.name,
                  })),
                ]}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Date *' : 'Tanggal *'}
              </label>
              <input
                type="date"
                value={txForm.date}
                onChange={(e) => setTxForm({ ...txForm, date: e.target.value })}
                className="editorial-input w-full px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Note' : 'Catatan'}
              </label>
              <input
                type="text"
                value={txForm.note}
                onChange={(e) => setTxForm({ ...txForm, note: e.target.value })}
                placeholder={isEn ? 'Short note...' : 'Keterangan singkat...'}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTxModalOpen(false)}
              className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              className={`editorial-btn min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer ${
                txForm.type === 'pengeluaran' ? 'btn-expense' : 'btn-income'
              }`}
            >
              {isEn ? 'Save' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Replace / Edit Activity Modal */}
      <Modal open={activityModalOpen} onClose={() => setActivityModalOpen(false)} title={isEn ? 'Replace History' : 'Ganti Riwayat'}>
        <form onSubmit={saveActivityReplace} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Action *' : 'Aksi *'}
            </label>
            <input
              type="text"
              value={activityForm.action}
              onChange={(e) => setActivityForm({ ...activityForm, action: e.target.value })}
              placeholder={isEn ? 'e.g. Added task' : 'Contoh: Menambah tugas'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Title / Description *' : 'Judul / Keterangan *'}
            </label>
            <input
              type="text"
              value={activityForm.title}
              onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })}
              placeholder={isEn ? 'History note...' : 'Keterangan riwayat...'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Menu' : 'Menu'}
            </label>
            <DropdownSelect
              value={activityForm.module}
              onChange={(val) => setActivityForm({ ...activityForm, module: val as ModuleId })}
              ariaLabel={isEn ? 'Menu' : 'Menu'}
              className="w-full px-3 py-2 text-sm"
              options={[
                { value: 'tasks', label: isEn ? 'Tasks' : 'Tugas' },
                { value: 'calendar', label: isEn ? 'Calendar' : 'Kalender' },
                { value: 'habits', label: isEn ? 'Habits' : 'Kebiasaan' },
                { value: 'goals', label: isEn ? 'Goals' : 'Tujuan' },
                { value: 'notes', label: isEn ? 'Notes' : 'Catatan' },
                { value: 'finance', label: isEn ? 'Finance' : 'Keuangan' },
                { value: 'dashboard', label: isEn ? 'Dashboard' : 'Ringkasan' },
                { value: 'settings', label: isEn ? 'Settings' : 'Pengaturan' },
              ]}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setActivityModalOpen(false)}
              className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer"
            >
              {isEn ? 'Save Changes' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Activity Candle Drill-down Modal */}
      <Modal
        open={Boolean(selectedChartDay)}
        onClose={() => setSelectedChartDay(null)}
        title={
          selectedChartDay
            ? `${isEn ? 'Activity' : 'Aktivitas'} · ${formatDate(selectedChartDay.dateISO, data.settings.dateFormat, resolvedLanguage)}`
            : isEn
            ? 'Activity Details'
            : 'Rincian Aktivitas'
        }
      >
        <div className="space-y-4">
          {selectedChartActivities.length === 0 ? (
            <div className="paper-well p-6 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
              {isEn ? 'No activity recorded on this date.' : 'Belum ada aktivitas yang tercatat pada tanggal ini.'}
            </div>
          ) : (
            <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052] max-h-[55vh] overflow-y-auto pr-1">
              {selectedChartActivities.map((item) => (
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
                    onClick={() => {
                      setSelectedChartDay(null);
                      setActiveModule(item.module);
                    }}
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
      </Modal>

      {/* Edit Hero Banner Modal */}
      <Modal
        open={heroModalOpen}
        onClose={() => setHeroModalOpen(false)}
        title={isEn ? 'Customize Focus Card' : 'Atur Kartu Fokus'}
      >
        <form onSubmit={saveHeroEdit} className="space-y-4">
          {/* Background Photo Upload & Crop Controls */}
          <div className="paper-well p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#665DF0]" />
                {isEn ? 'Background Image' : 'Foto / Gambar Latar'}
              </span>
              {!heroForm.photoDataUrl && (
                <span className="text-[11px] font-medium text-[#6A7198] dark:text-[#8E95BD]">
                  {isEn
                    ? `Auto (${activeDayTheme.labelEn})`
                    : `Bawaan (${activeDayTheme.labelId})`}
                </span>
              )}
            </div>

            {heroForm.photoDataUrl ? (
              <div className="relative rounded-xl overflow-hidden aspect-[16/9] max-h-40 w-full border border-[#DCE1F7] dark:border-[#2C3358]">
                <img
                  src={heroForm.photoDataUrl}
                  alt={isEn ? 'Custom focus card preview' : 'Pratinjau foto kartu fokus'}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <p className="text-[11px] text-[#6A7198] dark:text-[#8E95BD]">
                {isEn
                  ? 'Default background automatically adapts to morning, midday, afternoon, and night.'
                  : 'Gambar bawaan otomatis berubah warna mengikuti waktu pagi, siang, sore, dan malam.'}
              </p>
            )}

            <input
              ref={heroPhotoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleHeroPhotoFileChange}
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => heroPhotoInputRef.current?.click()}
                className="editorial-btn editorial-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {heroForm.photoDataUrl
                    ? isEn
                      ? 'Change Photo'
                      : 'Ganti Foto'
                    : isEn
                    ? 'Upload Photo'
                    : 'Pilih Foto'}
                </span>
              </button>

              {heroForm.photoDataUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setCropSourceUrl(heroForm.photoDataUrl);
                      setCropModalOpen(true);
                    }}
                    className="editorial-btn btn-edit px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Adjust Crop' : 'Atur Crop'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroForm({ ...heroForm, photoDataUrl: '' })}
                    className="editorial-btn btn-danger-soft px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    {isEn ? 'Use Time-of-Day Art' : 'Pakai Gambar Bawaan'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Headline' : 'Judul Utama'}
            </label>
            <input
              type="text"
              value={heroForm.title}
              onChange={(e) => setHeroForm({ ...heroForm, title: e.target.value })}
              placeholder={defaultHero.title}
              className="editorial-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Subtitle' : 'Subjudul Singkat'}
            </label>
            <input
              type="text"
              value={heroForm.subtitle}
              onChange={(e) => setHeroForm({ ...heroForm, subtitle: e.target.value })}
              placeholder={defaultHero.subtitle}
              className="editorial-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Daily Quote' : 'Kutipan Semangat'}
            </label>
            <textarea
              rows={2}
              value={heroForm.quote}
              onChange={(e) => setHeroForm({ ...heroForm, quote: e.target.value })}
              placeholder={defaultHero.quote}
              className="editorial-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Quote Author (optional)' : 'Sumber / Penulis (opsional)'}
            </label>
            <input
              type="text"
              value={heroForm.author}
              onChange={(e) => setHeroForm({ ...heroForm, author: e.target.value })}
              placeholder={isEn ? 'e.g. Daily Note' : 'Contoh: Catatan Pribadi'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={resetHeroDefaults}
              className="editorial-btn editorial-secondary min-h-[38px] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              {isEn ? 'Reset Default' : 'Reset Bawaan'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHeroModalOpen(false)}
                className="editorial-btn editorial-secondary min-h-[38px] px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="submit"
                className="editorial-btn editorial-primary min-h-[38px] px-5 py-1.5 text-xs font-semibold cursor-pointer"
              >
                {isEn ? 'Save' : 'Simpan'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Interactive Crop Modal for Hero Photo */}
      <HeroImageCropperModal
        open={cropModalOpen}
        imageSrc={cropSourceUrl}
        isEn={isEn}
        onCancel={() => {
          setCropModalOpen(false);
          setCropSourceUrl(null);
        }}
        onApply={(croppedDataUrl) => {
          setHeroForm((prev) => ({ ...prev, photoDataUrl: croppedDataUrl }));
          setCropModalOpen(false);
          setCropSourceUrl(null);
        }}
      />
    </div>
  );
};
