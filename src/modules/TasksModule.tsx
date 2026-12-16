import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  Home,
  Kanban,
  LayoutGrid,
  List,
  Play,
  Plus,
  Repeat,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { EmptyState } from '../components/ui/EmptyState';
import { FocusTimerWidget } from '../components/ui/FocusTimerWidget';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import {
  CalendarEvent,
  ChoreItem,
  EisenhowerQuadrant,
  FocusSession,
  ShoppingItem,
  SubTask,
  Task,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
} from '../types/lifesync';
import {
  addDaysISO,
  createTrashItem,
  formatCurrency,
  formatDate,
  generateId,
  getTodayISO,
  isTaskOverdue,
  nextRecurringDateISO,
  partitionActivities,
  pruneActivities,
  pruneSuppressionKeysForRefDate,
  syncActivityTitles,
} from '../utils/storage';
import { translateStoredCategory } from '../utils/activitySync';

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type SmartScope = 'hari_ini' | 'kalender' | 'semua' | 'selesai' | 'belanja_rumah';

export const TasksModule: React.FC = () => {
  const { data, updateData, showToast, requestConfirm, quickCreate, setQuickCreate, startFocusTimer, setActiveModule, resolvedLanguage } =
    useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const today = getTodayISO();

  const PRIORITY_LABEL: Record<TaskPriority, string> = {
    rendah: isEn ? 'Low' : 'Rendah',
    sedang: isEn ? 'Medium' : 'Sedang',
    tinggi: isEn ? 'High' : 'Tinggi',
  };

  const STATUS_LABEL: Record<TaskStatus, string> = {
    belum_dimulai: isEn ? 'To Do' : 'Belum Dimulai',
    sedang_dikerjakan: isEn ? 'In Progress' : 'Sedang Dikerjakan',
    selesai: isEn ? 'Done' : 'Selesai',
  };

  const RECURRENCE_LABEL: Record<TaskRecurrence, string> = {
    sekali: isEn ? 'Once' : 'Sekali',
    harian: isEn ? 'Daily' : 'Harian',
    mingguan: isEn ? 'Weekly' : 'Mingguan',
    bulanan: isEn ? 'Monthly' : 'Bulanan',
  };

  const CHORE_FREQ_LABEL: Record<ChoreItem['frequency'], string> = {
    harian: isEn ? 'Daily' : 'Harian',
    mingguan: isEn ? 'Weekly' : 'Mingguan',
    bulanan: isEn ? 'Monthly' : 'Bulanan',
    sekali: isEn ? 'Once' : 'Sekali',
  };

  const QUADRANT_META: {
    id: EisenhowerQuadrant;
    title: string;
    subtitle: string;
    accent: string;
    tint: string;
  }[] = [
    { id: 'q1', title: isEn ? '1. Do Now' : '1. Kerjakan Sekarang', subtitle: isEn ? 'Important & Urgent' : 'Penting & Mendesak', accent: 'text-[#8E2D3A] dark:text-[#E899A3]', tint: 'pastel-rose' },
    { id: 'q2', title: isEn ? '2. Schedule' : '2. Jadwalkan', subtitle: isEn ? 'Important, Can Schedule' : 'Penting, Bisa Dijadwalkan', accent: 'text-[#274D7A] dark:text-[#8BB5E6]', tint: 'pastel-sky' },
    { id: 'q3', title: isEn ? '3. Delegate / Simplify' : '3. Alihkan / Ringkas', subtitle: isEn ? 'Urgent, Can Be Assisted' : 'Mendesak, Bisa Dibantu Orang Lain', accent: 'text-[#7A5114] dark:text-[#DFBD7D]', tint: 'pastel-amber' },
    { id: 'q4', title: isEn ? '4. Relax / Later' : '4. Santai / Nanti', subtitle: isEn ? 'Not Urgent' : 'Tidak Mendesak', accent: 'text-[#707872] dark:text-[#8B958F]', tint: 'bg-[#EFF2EF] dark:bg-[#1E2421]' },
  ];

  const MONTH_NAMES = isEn ? MONTH_NAMES_EN : MONTH_NAMES_ID;

  const [scope, setScope] = useState<SmartScope>('hari_ini');
  const [viewMode, setViewMode] = useState<'list' | 'matrix' | 'kanban'>('list');
  const [search, setSearch] = useState('');
  const [filterPriority, setFilterPriority] = useState<string>('semua');
  const [filterProject, setFilterProject] = useState<string>('semua');

  const [calendarCursor, setCalendarCursor] = useState(today);
  const [selectedCalDate, setSelectedCalDate] = useState(today);

  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditText, setInlineEditText] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [subtaskDrafts, setSubtaskDrafts] = useState<SubTask[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [syncToCalendarEvent, setSyncToCalendarEvent] = useState(false);
  const [form, setForm] = useState({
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
  const [formError, setFormError] = useState('');

  const [shopModal, setShopModal] = useState(false);
  const [editingShop, setEditingShop] = useState<ShoppingItem | null>(null);
  const [shopForm, setShopForm] = useState({ name: '', quantity: '1', estimatedPrice: '', category: 'Belanja' });

  const [choreModal, setChoreModal] = useState(false);
  const [editingChore, setEditingChore] = useState<ChoreItem | null>(null);
  const [choreForm, setChoreForm] = useState({
    title: '',
    room: 'Rumah',
    frequency: 'mingguan' as ChoreItem['frequency'],
  });

  const [focusLogModal, setFocusLogModal] = useState(false);
  const [editingFocusLog, setEditingFocusLog] = useState<FocusSession | null>(null);
  const [focusLogForm, setFocusLogForm] = useState({ label: '', durationMinutes: '25', date: today });

  useEffect(() => {
    if (quickCreate === 'task') {
      openCreateModal();
      setQuickCreate(null);
    }
  }, [quickCreate, setQuickCreate]);

  const openCreateModal = (defaultDate?: string, defaultQuadrant?: EisenhowerQuadrant) => {
    const chosenDate = defaultDate ?? (scope === 'kalender' ? selectedCalDate : today);
    const chosenQuad = defaultQuadrant ?? 'q2';
    const chosenPriority: TaskPriority = chosenQuad === 'q1' ? 'tinggi' : chosenQuad === 'q2' ? 'sedang' : 'rendah';
    setEditingTask(null);
    setSubtaskDrafts([]);
    setNewSubtaskText('');
    setSyncToCalendarEvent(false);
    setForm({
      title: '',
      description: '',
      deadlineDate: chosenDate,
      deadlineTime: '',
      priority: chosenPriority,
      eisenhower: chosenQuad,
      recurrence: 'sekali',
      category: 'Pribadi',
      project: '',
      status: 'belum_dimulai',
      estimatedMinutes: '30',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setSubtaskDrafts(task.subtasks ? [...task.subtasks] : []);
    setNewSubtaskText('');
    setSyncToCalendarEvent(false);
    setForm({
      title: task.title,
      description: task.description,
      deadlineDate: task.deadlineDate,
      deadlineTime: task.deadlineTime,
      priority: task.priority,
      eisenhower: task.eisenhower || (task.priority === 'tinggi' ? 'q1' : task.priority === 'sedang' ? 'q2' : 'q3'),
      recurrence: task.recurrence || 'sekali',
      category: task.category,
      project: task.project,
      status: task.status,
      estimatedMinutes: String(task.estimatedMinutes || ''),
    });
    setFormError('');
    setModalOpen(true);
  };

  const addSubtaskDraft = () => {
    if (!newSubtaskText.trim()) return;
    setSubtaskDrafts((prev) => [...prev, { id: generateId(), title: newSubtaskText.trim(), done: false }]);
    setNewSubtaskText('');
  };

  const projects = useMemo(() => {
    const set = new Set<string>();
    data.tasks.forEach((t) => {
      if (t.project.trim()) set.add(t.project.trim());
    });
    return Array.from(set).sort();
  }, [data.tasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.tasks
      .filter((t) => {
        if (scope === 'hari_ini') {
          if (t.status === 'selesai') return false;
          if (t.deadlineDate !== today && !isTaskOverdue(t, today)) return false;
        } else if (scope === 'kalender') {
          if (t.deadlineDate !== selectedCalDate) return false;
        } else if (scope === 'selesai') {
          if (t.status !== 'selesai') return false;
        }
        if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q) && !t.project.toLowerCase().includes(q)) {
          return false;
        }
        if (filterPriority !== 'semua' && t.priority !== filterPriority) return false;
        if (filterProject !== 'semua' && t.project !== filterProject) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'selesai' && b.status !== 'selesai') return 1;
        if (a.status !== 'selesai' && b.status === 'selesai') return -1;
        return (a.deadlineDate || '9999-99-99').localeCompare(b.deadlineDate || '9999-99-99');
      });
  }, [data.tasks, scope, search, filterPriority, filterProject, today, selectedCalDate]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError(isEn ? 'Task name is required.' : 'Nama tugas wajib diisi.');
      return;
    }
    const mins = Number(form.estimatedMinutes) || 0;
    const now = new Date().toISOString();

    if (editingTask) {
      const nextCompletedAt = form.status === 'selesai' ? editingTask.completedAt || now : null;
      const nextTitle = form.title.trim();
      const nextCat = form.category.trim() || 'Umum';
      updateData(
        (prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === editingTask.id
              ? {
                  ...t,
                  title: nextTitle,
                  description: form.description.trim(),
                  deadlineDate: form.deadlineDate,
                  deadlineTime: form.deadlineTime,
                  priority: form.priority,
                  eisenhower: form.eisenhower,
                  recurrence: form.recurrence,
                  category: nextCat,
                  project: form.project.trim(),
                  status: form.status,
                  estimatedMinutes: mins,
                  subtasks: subtaskDrafts,
                  completedAt: nextCompletedAt,
                  updatedAt: now,
                }
              : t
          ),
          events: prev.events.map((ev) =>
            ev.sourceTaskId === editingTask.id
              ? {
                  ...ev,
                  title: nextTitle,
                  date: form.deadlineDate || ev.date,
                  startTime: form.deadlineTime || ev.startTime,
                  description: form.description.trim(),
                  category: nextCat,
                  updatedAt: now,
                }
              : ev
          ),
          focusSessions: prev.focusSessions.map((fs) =>
            fs.taskId === editingTask.id ? { ...fs, label: nextTitle } : fs
          ),
          activities:
            form.status !== 'selesai'
              ? pruneActivities(
                  syncActivityTitles(prev.activities, editingTask.id, nextTitle, editingTask.title, 'tasks'),
                  {
                    refIds: [editingTask.id],
                    module: 'tasks',
                    title: nextTitle,
                    actionPrefixes: ['Menyelesaikan tugas', 'Selesai saat review'],
                  }
                )
              : syncActivityTitles(prev.activities, editingTask.id, nextTitle, editingTask.title, 'tasks'),
          suppressedActivities:
            form.status === 'selesai'
              ? pruneSuppressionKeysForRefDate(
                  prev.suppressedActivities,
                  editingTask.id,
                  (nextCompletedAt || now).slice(0, 10)
                )
              : prev.suppressedActivities,
        }),
        {
          module: 'tasks',
          action: form.status === 'selesai' && editingTask.status !== 'selesai' ? 'Menyelesaikan tugas' : 'Memperbarui tugas',
          title: nextTitle,
          refId: editingTask.id,
          refType: 'task',
        }
      );
      showToast(isEn ? 'Task updated.' : 'Tugas diperbarui.');
    } else {
      const newTask: Task = {
        id: generateId(),
        title: form.title.trim(),
        description: form.description.trim(),
        deadlineDate: form.deadlineDate,
        deadlineTime: form.deadlineTime,
        priority: form.priority,
        eisenhower: form.eisenhower,
        recurrence: form.recurrence,
        category: form.category.trim() || 'Umum',
        project: form.project.trim(),
        status: form.status,
        estimatedMinutes: mins,
        subtasks: subtaskDrafts,
        completedAt: form.status === 'selesai' ? now : null,
        createdAt: now,
        updatedAt: now,
      };
      let linkedEvent: CalendarEvent | null = null;
      if (syncToCalendarEvent && form.deadlineDate) {
        const startTime = form.deadlineTime || '09:00';
        const hrNum = Number(startTime.slice(0, 2)) || 9;
        const endTime = `${String(Math.min(23, hrNum + 1)).padStart(2, '0')}:${startTime.slice(3, 5) || '00'}`;
        linkedEvent = {
          id: generateId(),
          title: newTask.title,
          date: form.deadlineDate,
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
    }
    setModalOpen(false);
  };

  const toggleComplete = (task: Task) => {
    const now = new Date().toISOString();
    const nextStatus: TaskStatus = task.status === 'selesai' ? 'belum_dimulai' : 'selesai';
    const rec = task.recurrence && task.recurrence !== 'sekali' ? task.recurrence : null;

    updateData(
      (prev) => {
        const updatedTasks = prev.tasks.map((t) =>
          t.id === task.id
            ? { ...t, status: nextStatus, completedAt: nextStatus === 'selesai' ? now : null, updatedAt: now }
            : t
        );
        const nextActivities =
          nextStatus !== 'selesai'
            ? pruneActivities(prev.activities, {
                refIds: [task.id],
                module: 'tasks',
                title: task.title,
                actionPrefixes: ['Menyelesaikan tugas'],
              })
            : prev.activities;
        if (nextStatus === 'selesai' && rec) {
          const spawned: Task = {
            ...task,
            id: generateId(),
            deadlineDate: nextRecurringDateISO(task.deadlineDate || today, rec),
            status: 'belum_dimulai',
            completedAt: null,
            subtasks: (task.subtasks || []).map((s) => ({ ...s, done: false })),
            createdAt: now,
            updatedAt: now,
          };
          return {
            ...prev,
            tasks: [spawned, ...updatedTasks],
            activities: nextActivities,
            suppressedActivities: pruneSuppressionKeysForRefDate(prev.suppressedActivities, task.id, today),
          };
        }
        return {
          ...prev,
          tasks: updatedTasks,
          activities: nextActivities,
          suppressedActivities:
            nextStatus === 'selesai'
              ? pruneSuppressionKeysForRefDate(prev.suppressedActivities, task.id, today)
              : prev.suppressedActivities,
        };
      },
      nextStatus === 'selesai'
        ? { module: 'tasks', action: 'Menyelesaikan tugas', title: task.title, refId: task.id, refType: 'task' }
        : undefined
    );

    if (nextStatus === 'selesai' && rec) {
      showToast(
        isEn
          ? `Recurring task (${RECURRENCE_LABEL[rec]}) automatically scheduled for next cycle.`
          : `Tugas berulang (${rec}) otomatis dijadwalkan untuk berikutnya.`
      );
    }
  };

  const saveInlineTitle = (task: Task) => {
    const trimmed = inlineEditText.trim();
    setInlineEditId(null);
    if (!trimmed || trimmed === task.title) return;
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id ? { ...t, title: trimmed, updatedAt: now } : t
      ),
      events: prev.events.map((ev) =>
        ev.sourceTaskId === task.id ? { ...ev, title: trimmed, updatedAt: now } : ev
      ),
      focusSessions: prev.focusSessions.map((fs) =>
        fs.taskId === task.id ? { ...fs, label: trimmed } : fs
      ),
      activities: syncActivityTitles(prev.activities, task.id, trimmed, task.title, 'tasks'),
    }));
    showToast(isEn ? 'Task title updated.' : 'Judul tugas diperbarui.');
  };

  const updateQuadrant = (task: Task, quad: EisenhowerQuadrant) => {
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id ? { ...t, eisenhower: quad, updatedAt: new Date().toISOString() } : t
      ),
    }));
  };

  const toggleSubtaskInline = (task: Task, subId: string) => {
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              subtasks: (t.subtasks || []).map((s) => (s.id === subId ? { ...s, done: !s.done } : s)),
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  };

  const openShopCreate = () => {
    setEditingShop(null);
    setShopForm({ name: '', quantity: '1', estimatedPrice: '', category: 'Belanja' });
    setShopModal(true);
  };
  const openShopEdit = (item: ShoppingItem) => {
    setEditingShop(item);
    setShopForm({
      name: item.name,
      quantity: item.quantity,
      estimatedPrice: item.estimatedPrice ? String(item.estimatedPrice) : '',
      category: item.category || 'Belanja',
    });
    setShopModal(true);
  };
  const saveShopItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopForm.name.trim()) return;
    const price = Number(shopForm.estimatedPrice) || 0;
    if (editingShop) {
      updateData((prev) => ({
        ...prev,
        personal: {
          ...prev.personal,
          shopping: prev.personal.shopping.map((x) =>
            x.id === editingShop.id
              ? {
                  ...x,
                  name: shopForm.name.trim(),
                  quantity: shopForm.quantity.trim() || '1',
                  estimatedPrice: price,
                  category: shopForm.category.trim() || 'Belanja',
                }
              : x
          ),
        },
      }));
      showToast(isEn ? 'Shopping list updated.' : 'Daftar belanja diperbarui.');
    } else {
      const item: ShoppingItem = {
        id: generateId(),
        name: shopForm.name.trim(),
        quantity: shopForm.quantity.trim() || '1',
        estimatedPrice: price,
        category: shopForm.category.trim() || 'Belanja',
        purchased: false,
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          personal: { ...prev.personal, shopping: [item, ...prev.personal.shopping] },
        }),
        { module: 'tasks', action: 'Menambah belanja', title: item.name, refId: item.id, refType: 'shopping' }
      );
      showToast(isEn ? 'Shopping item added.' : 'Barang belanja ditambahkan.');
    }
    setShopModal(false);
  };

  const openChoreCreate = () => {
    setEditingChore(null);
    setChoreForm({ title: '', room: 'Rumah', frequency: 'mingguan' });
    setChoreModal(true);
  };
  const openChoreEdit = (ch: ChoreItem) => {
    setEditingChore(ch);
    setChoreForm({ title: ch.title, room: ch.room || 'Rumah', frequency: ch.frequency });
    setChoreModal(true);
  };
  const saveChoreItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!choreForm.title.trim()) return;
    if (editingChore) {
      updateData((prev) => ({
        ...prev,
        personal: {
          ...prev.personal,
          chores: prev.personal.chores.map((x) =>
            x.id === editingChore.id
              ? {
                  ...x,
                  title: choreForm.title.trim(),
                  room: choreForm.room.trim() || 'Rumah',
                  frequency: choreForm.frequency,
                }
              : x
          ),
        },
      }));
      showToast(isEn ? 'Home chore updated.' : 'Rutinitas rumah diperbarui.');
    } else {
      const item: ChoreItem = {
        id: generateId(),
        title: choreForm.title.trim(),
        room: choreForm.room.trim() || 'Rumah',
        frequency: choreForm.frequency,
        done: false,
        lastDoneDate: '',
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          personal: { ...prev.personal, chores: [item, ...prev.personal.chores] },
        }),
        { module: 'tasks', action: 'Menambah rutinitas rumah', title: item.title, refId: item.id, refType: 'chore' }
      );
      showToast(isEn ? 'Home chore added.' : 'Rutinitas rumah ditambahkan.');
    }
    setChoreModal(false);
  };

  const openFocusLogEdit = (fs: FocusSession) => {
    setEditingFocusLog(fs);
    setFocusLogForm({
      label: fs.label,
      durationMinutes: String(fs.durationMinutes),
      date: fs.date,
    });
    setFocusLogModal(true);
  };
  const saveFocusLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFocusLog) return;
    const mins = Math.max(1, Number(focusLogForm.durationMinutes) || 25);
    const nextLabel = focusLogForm.label.trim() || (isEn ? 'Focus Session' : 'Sesi Fokus');
    updateData((prev) => ({
      ...prev,
      focusSessions: prev.focusSessions.map((x) =>
        x.id === editingFocusLog.id
          ? {
              ...x,
              label: nextLabel,
              durationMinutes: mins,
              date: focusLogForm.date || today,
            }
          : x
      ),
      activities: syncActivityTitles(prev.activities, editingFocusLog.id, nextLabel, editingFocusLog.label, 'tasks'),
    }));
    showToast(isEn ? 'Focus session log updated.' : 'Catatan sesi fokus diperbarui.');
    setFocusLogModal(false);
  };

  const [calYear, calMonth] = calendarCursor.split('-').map(Number);
  const dayHeaders = isEn ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  const calGridDays = useMemo(() => {
    const firstOfMonth = new Date(calYear, calMonth - 1, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(calYear, calMonth - 1, 1 - startOffset);
    const cells: { dateISO: string; inMonth: boolean; dayNum: number }[] = [];
    for (let i = 0; i < 42; i++) {
      const dt = new Date(gridStart);
      dt.setDate(gridStart.getDate() + i);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      cells.push({ dateISO: iso, inMonth: dt.getMonth() === calMonth - 1, dayNum: dt.getDate() });
    }
    return cells;
  }, [calYear, calMonth]);

  const calEventsSelected = useMemo(
    () => data.events.filter((ev) => ev.date === selectedCalDate),
    [data.events, selectedCalDate]
  );

  const navigateCalDay = (dir: -1 | 1) => {
    const next = addDaysISO(selectedCalDate, dir);
    setSelectedCalDate(next);
    setCalendarCursor(next);
  };

  const todayFocusTotalMin = data.focusSessions
    .filter((f) => f.date === today)
    .reduce((a, f) => a + f.durationMinutes, 0);

  return (
    <div className="space-y-5 sm:space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#141413] dark:text-[#F3F5F2] tracking-tight">
            {isEn ? 'Tasks' : 'Tugas'}
          </h2>
          <p className="text-xs sm:text-sm text-[#72776F] dark:text-[#939A90] mt-0.5 sm:mt-1 tabular-nums">
            {data.tasks.filter((t) => t.status !== 'selesai').length} {isEn ? 'active' : 'aktif'} · {todayFocusTotalMin} {isEn ? 'min focus today' : 'mnt fokus hari ini'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {scope !== 'belanja_rumah' && (
            <DropdownSelect
              value={viewMode}
              onChange={(val) => setViewMode(val as 'list' | 'matrix' | 'kanban')}
              ariaLabel={isEn ? 'Task view mode' : 'Mode tampilan tugas'}
              className="min-h-[38px] sm:min-h-[40px] px-3 py-1.5 text-xs font-semibold"
              options={[
                { value: 'list', label: isEn ? 'List View' : 'Tampilan Daftar' },
                { value: 'matrix', label: isEn ? 'Priority Matrix' : 'Matriks Prioritas' },
                { value: 'kanban', label: isEn ? 'Status Board' : 'Papan Status' },
              ]}
            />
          )}
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="editorial-btn editorial-primary min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'New Task' : 'Tugas Baru'}</span>
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-8 min-w-0 space-y-4 sm:space-y-5">
          <div className="flex items-center gap-2">
            <label htmlFor="tasks-scope-select" className="text-xs font-semibold text-[#72776F] dark:text-[#939A90] shrink-0">
              {isEn ? 'View' : 'Tampilkan'}
            </label>
            <DropdownSelect
              id="tasks-scope-select"
              value={scope}
              onChange={(val) => setScope(val as SmartScope)}
              ariaLabel={isEn ? 'View' : 'Tampilkan'}
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold"
              options={[
                { value: 'hari_ini', label: isEn ? 'Today' : 'Hari Ini' },
                { value: 'kalender', label: isEn ? 'Calendar' : 'Kalender' },
                { value: 'semua', label: isEn ? 'All Tasks' : 'Semua Tugas' },
                { value: 'selesai', label: isEn ? 'Completed' : 'Selesai' },
                { value: 'belanja_rumah', label: isEn ? 'Home & Shopping' : 'Rumah & Belanja' },
              ]}
            />
          </div>

          {scope === 'belanja_rumah' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
              {/* Daftar Belanja */}
              <div className="paper-card p-4 sm:p-6 space-y-4 h-full">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#141413] dark:text-[#F3F5F2] flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-[#2563EB] dark:text-[#78B5FC]" />
                    {isEn ? 'Shopping List' : 'Daftar Belanja'}
                  </h3>
                  <button
                    type="button"
                    onClick={openShopCreate}
                    className="editorial-btn editorial-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Add' : 'Tambah'}</span>
                  </button>
                </div>
                <div className="divide-y divide-[#E4EAE2] dark:divide-[#292D28]">
                  {data.personal.shopping.length === 0 ? (
                    <p className="text-xs text-[#72776F] dark:text-[#939A90] py-6 text-center">
                      {isEn ? 'Shopping list is empty.' : 'Daftar belanja masih kosong.'}
                    </p>
                  ) : (
                    data.personal.shopping.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={item.purchased}
                            onChange={() =>
                              updateData((prev) => ({
                                ...prev,
                                personal: {
                                  ...prev.personal,
                                  shopping: prev.personal.shopping.map((x) =>
                                    x.id === item.id ? { ...x, purchased: !x.purchased } : x
                                  ),
                                },
                              }))
                            }
                            className="accent-[#141413] dark:accent-[#F3F5F2]"
                          />
                          <div className="min-w-0">
                            <span className={`block truncate ${item.purchased ? 'line-through text-[#72776F] dark:text-[#939A90]' : 'text-[#141413] dark:text-[#F3F5F2] font-semibold'}`}>
                              {item.name} ({item.quantity})
                            </span>
                            {item.category && (
                              <span className="text-[11px] text-[#72776F] dark:text-[#939A90]">
                                {translateStoredCategory(item.category, resolvedLanguage)}
                              </span>
                            )}
                          </div>
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.estimatedPrice > 0 && (
                            <span className="font-mono text-[#72776F] dark:text-[#939A90] mr-1">{formatCurrency(item.estimatedPrice)}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => openShopEdit(item)}
                            className="btn-edit-icon w-7 h-7 cursor-pointer"
                            aria-label={isEn ? 'Edit shopping item' : 'Ubah barang belanja'}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateData((prev) => {
                                const { kept, removed } = partitionActivities(prev.activities, {
                                  refIds: [item.id],
                                  module: 'tasks',
                                  title: item.name,
                                });
                                const trashItem = createTrashItem({
                                  type: 'shopping',
                                  module: 'tasks',
                                  title: item.name,
                                  subtitle: `${isEn ? 'Shopping' : 'Belanja'} · ${item.quantity} · ${translateStoredCategory(item.category, resolvedLanguage)}`,
                                  payload: item,
                                  related: { activities: removed },
                                });
                                return {
                                  ...prev,
                                  personal: {
                                    ...prev.personal,
                                    shopping: prev.personal.shopping.filter((x) => x.id !== item.id),
                                  },
                                  activities: kept,
                                  trash: [trashItem, ...(prev.trash || [])],
                                };
                              });
                            }}
                            className="btn-danger-ghost w-7 h-7 cursor-pointer"
                            aria-label={isEn ? 'Delete shopping item' : 'Hapus barang belanja'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Rutinitas Rumah */}
              <div className="paper-card p-4 sm:p-6 space-y-4 h-full">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#141413] dark:text-[#F3F5F2] flex items-center gap-2">
                    <Home className="w-4 h-4 text-[#246348] dark:text-[#67C599]" />
                    {isEn ? 'Home Chores' : 'Rutinitas Rumah'}
                  </h3>
                  <button
                    type="button"
                    onClick={openChoreCreate}
                    className="editorial-btn editorial-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Add' : 'Tambah'}</span>
                  </button>
                </div>
                <div className="divide-y divide-[#E4EAE2] dark:divide-[#292D28]">
                  {data.personal.chores.length === 0 ? (
                    <p className="text-xs text-[#72776F] dark:text-[#939A90] py-6 text-center">
                      {isEn ? 'No home chores yet.' : 'Belum ada rutinitas rumah.'}
                    </p>
                  ) : (
                    data.personal.chores.map((ch) => (
                      <div key={ch.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={ch.done}
                            onChange={() =>
                              updateData((prev) => ({
                                ...prev,
                                personal: {
                                  ...prev.personal,
                                  chores: prev.personal.chores.map((x) =>
                                    x.id === ch.id ? { ...x, done: !x.done, lastDoneDate: !x.done ? today : x.lastDoneDate } : x
                                  ),
                                },
                              }))
                            }
                            className="accent-[#141413] dark:accent-[#F3F5F2]"
                          />
                          <div className="min-w-0">
                            <span className={`block truncate ${ch.done ? 'line-through text-[#72776F] dark:text-[#939A90]' : 'text-[#141413] dark:text-[#F3F5F2] font-semibold'}`}>
                              {ch.title}
                            </span>
                            <span className="text-[11px] text-[#72776F] dark:text-[#939A90]">
                              {translateStoredCategory(ch.room || 'Rumah', resolvedLanguage)} · {CHORE_FREQ_LABEL[ch.frequency] || ch.frequency}
                            </span>
                          </div>
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openChoreEdit(ch)}
                            className="btn-edit-icon w-7 h-7 cursor-pointer"
                            aria-label={isEn ? 'Edit home chore' : 'Ubah rutinitas rumah'}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateData((prev) => {
                                const { kept, removed } = partitionActivities(prev.activities, {
                                  refIds: [ch.id],
                                  module: 'tasks',
                                  title: ch.title,
                                });
                                const trashItem = createTrashItem({
                                  type: 'chore',
                                  module: 'tasks',
                                  title: ch.title,
                                  subtitle: `${isEn ? 'Home Chore' : 'Rutinitas Rumah'} · ${translateStoredCategory(ch.room || 'Rumah', resolvedLanguage)}`,
                                  payload: ch,
                                  related: { activities: removed },
                                });
                                return {
                                  ...prev,
                                  personal: {
                                    ...prev.personal,
                                    chores: prev.personal.chores.filter((x) => x.id !== ch.id),
                                  },
                                  activities: kept,
                                  trash: [trashItem, ...(prev.trash || [])],
                                };
                              });
                            }}
                            className="btn-danger-ghost w-7 h-7 cursor-pointer"
                            aria-label={isEn ? 'Delete home chore' : 'Hapus rutinitas rumah'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Integrated Interactive Calendar inside Tasks when 'kalender' scope is active */}
              {scope === 'kalender' && (
                <div className="paper-card p-4 sm:p-6 space-y-4 sm:space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-[#276749] dark:text-[#67B892]" />
                      <h3 className="font-display text-sm font-bold text-[#141413] dark:text-[#F3F5F2] tabular-nums">
                        {Number(selectedCalDate.slice(8))} {MONTH_NAMES[calMonth - 1]} {calYear}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => navigateCalDay(-1)}
                        className="editorial-btn editorial-secondary w-8 h-8 p-0 cursor-pointer"
                        aria-label={isEn ? 'Previous day' : 'Hari sebelumnya'}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCalDate(today);
                          setCalendarCursor(today);
                        }}
                        className="editorial-btn editorial-secondary px-3 py-1 text-xs font-semibold cursor-pointer"
                      >
                        {isEn ? 'Today' : 'Hari Ini'}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateCalDay(1)}
                        className="editorial-btn editorial-secondary w-8 h-8 p-0 cursor-pointer"
                        aria-label={isEn ? 'Next day' : 'Hari berikutnya'}
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="date"
                        value={selectedCalDate}
                        onChange={(e) => {
                          const val = e.target.value || today;
                          setSelectedCalDate(val);
                          setCalendarCursor(val);
                        }}
                        className="editorial-input px-2.5 sm:px-3 py-1 text-xs"
                        aria-label={isEn ? 'Select task date' : 'Pilih tanggal tugas'}
                      />
                      <button
                        type="button"
                        onClick={() => setActiveModule('calendar')}
                        className="editorial-btn editorial-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        {isEn ? 'Open Full Calendar' : 'Buka Kalender Penuh'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
                    {dayHeaders.map((dh) => (
                      <div key={dh} className="py-1 text-[10px] sm:text-[11px] font-semibold text-[#72776F] dark:text-[#939A90]">
                        {dh}
                      </div>
                    ))}
                    {calGridDays.map((cell) => {
                      const taskCount = data.tasks.filter((t) => t.deadlineDate === cell.dateISO).length;
                      const evCount = data.events.filter((ev) => ev.date === cell.dateISO).length;
                      const isToday = cell.dateISO === today;
                      const isSelected = cell.dateISO === selectedCalDate;
                      return (
                        <button
                          key={cell.dateISO}
                          type="button"
                          onClick={() => {
                            setSelectedCalDate(cell.dateISO);
                            setCalendarCursor(cell.dateISO);
                          }}
                          className={`interactive-tile py-1.5 sm:py-2 px-1 rounded-xl text-xs flex flex-col items-center gap-0.5 cursor-pointer ${
                            isSelected
                              ? 'bg-[#2E6F54] text-white font-bold shadow-xs'
                              : isToday
                              ? 'bg-[#A33E48] text-white font-bold shadow-xs'
                              : taskCount > 0
                              ? 'bg-[#E3ECF6] dark:bg-[#1A2736] text-[#161A18] dark:text-[#EEF1EF] font-semibold hover:bg-[#D5E3F2] dark:hover:bg-[#223347]'
                              : 'hover:bg-[#E9F2EC] dark:hover:bg-[#1C2822] text-[#161A18] dark:text-[#EEF1EF]'
                          } ${!cell.inMonth ? 'opacity-35' : ''}`}
                        >
                          <span className="font-mono tabular-nums">{cell.dayNum}</span>
                          <div className="flex items-center gap-0.5 h-1.5">
                            {taskCount > 0 && (
                              <span className={`w-1.5 h-1.5 rounded-full ${isSelected || isToday ? 'bg-white' : 'bg-[#326094] dark:bg-[#8BB5E6]'}`} />
                            )}
                            {evCount > 0 && (
                              <span className={`w-1.5 h-1.5 rounded-full ${isSelected || isToday ? 'bg-amber-200' : 'bg-[#B27B2B]'}`} />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-[#E4EAE2] dark:border-[#292D28] flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="text-[#72776F] dark:text-[#939A90]">{isEn ? 'Selected date: ' : 'Tanggal dipilih: '}</span>
                      <span className="font-semibold text-[#141413] dark:text-[#F3F5F2] tabular-nums">
                        {formatDate(selectedCalDate, data.settings.dateFormat, resolvedLanguage)}
                      </span>
                      {calEventsSelected.length > 0 && (
                        <span className="ml-2 text-[#246348] dark:text-[#67C599]">
                          · {calEventsSelected.length} {isEn ? 'calendar events' : 'acara kalender'}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateModal(selectedCalDate)}
                      className="editorial-btn editorial-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Add Task for This Date' : 'Tambah Tugas Tanggal Ini'}</span>
                    </button>
                  </div>

                  {calEventsSelected.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-medium text-[#72776F] dark:text-[#939A90]">
                        {isEn ? 'Calendar events on this date:' : 'Acara dari Kalender di tanggal ini:'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {calEventsSelected.map((ev) => (
                          <span
                            key={ev.id}
                            className="text-[11px] px-3 py-1 rounded-full pastel-sage text-[#141413] dark:text-[#F3F5F2] font-semibold"
                          >
                            {ev.startTime ? `${ev.startTime} · ` : ''}{ev.title}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Filters */}
              <div className="paper-card p-3.5 sm:p-4 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#72776F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={isEn ? 'Search tasks...' : 'Cari tugas...'}
                    className="editorial-input w-full pl-9 pr-3 py-2 text-xs"
                  />
                </div>
                <DropdownSelect
                  value={filterPriority}
                  onChange={(val) => setFilterPriority(val)}
                  ariaLabel={isEn ? 'Filter priority' : 'Filter prioritas'}
                  className="px-3 py-2 text-xs"
                  options={[
                    { value: 'semua', label: isEn ? 'All Priorities' : 'Semua Prioritas' },
                    { value: 'tinggi', label: isEn ? 'High' : 'Tinggi' },
                    { value: 'sedang', label: isEn ? 'Medium' : 'Sedang' },
                    { value: 'rendah', label: isEn ? 'Low' : 'Rendah' },
                  ]}
                />
                {projects.length > 0 && (
                  <DropdownSelect
                    value={filterProject}
                    onChange={(val) => setFilterProject(val)}
                    ariaLabel={isEn ? 'Filter project' : 'Filter proyek'}
                    className="px-3 py-2 text-xs"
                    options={[
                      { value: 'semua', label: isEn ? 'All Projects' : 'Semua Proyek' },
                      ...projects.map((p) => ({ value: p, label: p })),
                    ]}
                  />
                )}
              </div>

              {viewMode === 'matrix' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
                  {QUADRANT_META.map((qMeta) => {
                    const qTasks = filteredTasks.filter((t) => {
                      const q = t.eisenhower || (t.priority === 'tinggi' ? 'q1' : t.priority === 'sedang' ? 'q2' : 'q3');
                      return q === qMeta.id;
                    });
                    return (
                      <div key={qMeta.id} className="paper-card paper-card-hover p-4 sm:p-5 flex flex-col gap-3.5 h-full">
                        <div className={`${qMeta.tint} rounded-2xl p-3 sm:p-3.5 flex items-start justify-between gap-2.5`}>
                          <div>
                            <h3 className={`font-display text-sm font-bold ${qMeta.accent}`}>{qMeta.title}</h3>
                            <p className="text-[11px] text-[#4B4F49] dark:text-[#C7CDC4]">{qMeta.subtitle}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-bold text-[#141413] dark:text-[#F3F5F2] tabular-nums">
                              {qTasks.length}
                            </span>
                            <button
                              type="button"
                              onClick={() => openCreateModal(undefined, qMeta.id)}
                              className="editorial-btn editorial-primary px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{isEn ? 'Add' : 'Tambah'}</span>
                            </button>
                          </div>
                        </div>

                        <div className="divide-y divide-[#E4EAE2] dark:divide-[#292D28]">
                          {qTasks.length === 0 ? (
                            <p className="text-xs text-[#72776F] dark:text-[#939A90] py-4 text-center">{isEn ? 'Empty' : 'Kosong'}</p>
                          ) : (
                            qTasks.map((tk) => (
                              <div key={tk.id} className="py-2 flex items-center justify-between gap-2 interactive-row px-1.5 -mx-1.5 rounded-xl">
                                <div className="flex items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleComplete(tk)}
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-90 ${
                                      tk.status === 'selesai'
                                        ? 'bg-[#276749] border-[#276749] text-white'
                                        : 'border-[#C5CDC4] dark:border-[#39443F] hover:border-[#276749]'
                                    }`}
                                  >
                                    {tk.status === 'selesai' ? <Check className="w-2.5 h-2.5" /> : <span className="w-1.5 h-1.5 rounded-full bg-[#161A18]/40 dark:bg-[#EEF1EF]/40" />}
                                  </button>
                                  <span
                                    onClick={() => openEditModal(tk)}
                                    className={`text-xs font-semibold truncate cursor-pointer hover:text-[#2563EB] dark:hover:text-[#78B5FC] ${
                                      tk.status === 'selesai' ? 'line-through text-[#72776F]' : 'text-[#141413] dark:text-[#F3F5F2]'
                                    }`}
                                  >
                                    {tk.title}
                                  </span>
                                </div>
                                <DropdownSelect
                                  value={tk.eisenhower || qMeta.id}
                                  onChange={(val) => updateQuadrant(tk, val as EisenhowerQuadrant)}
                                  ariaLabel={isEn ? 'Move priority box' : 'Pindah kotak prioritas'}
                                  align="right"
                                  className="text-[11px] font-mono px-2 py-0.5 shrink-0"
                                  options={[
                                    { value: 'q1', label: isEn ? 'Box 1' : 'Kotak 1' },
                                    { value: 'q2', label: isEn ? 'Box 2' : 'Kotak 2' },
                                    { value: 'q3', label: isEn ? 'Box 3' : 'Kotak 3' },
                                    { value: 'q4', label: isEn ? 'Box 4' : 'Kotak 4' },
                                  ]}
                                />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : data.tasks.length === 0 ? (
                <EmptyState
                  icon={CheckSquare}
                  title={isEn ? 'No tasks yet' : 'Belum ada tugas'}
                  description={isEn ? 'Create your first task to start organizing your daily schedule.' : 'Buat tugas pertama Anda untuk mulai mengatur jadwal harian.'}
                  actionLabel={isEn ? 'Add Task' : 'Tambah Tugas'}
                  onAction={() => openCreateModal()}
                />
              ) : filteredTasks.length === 0 ? (
                <div className="paper-card p-10 text-center text-xs text-[#72776F] dark:text-[#939A90]">
                  {isEn ? 'No tasks match this date or filter.' : 'Tidak ada tugas pada tanggal atau filter ini.'}
                </div>
              ) : viewMode === 'list' ? (
                <div className="paper-card divide-y divide-[#E4EAE2] dark:divide-[#292D28]">
                  {filteredTasks.map((task) => {
                    const overdue = isTaskOverdue(task, today);
                    const dotColor =
                      task.priority === 'tinggi'
                        ? 'bg-[#E11D48]'
                        : task.priority === 'sedang'
                        ? 'bg-[#2563EB]'
                        : 'bg-[#939A90]';
                    const subDone = (task.subtasks || []).filter((s) => s.done).length;
                    const subTotal = (task.subtasks || []).length;
                    const isEditingInline = inlineEditId === task.id;

                    return (
                      <div key={task.id} className="p-3.5 sm:p-5 interactive-row group first:rounded-t-[20px] sm:first:rounded-t-[24px] last:rounded-b-[20px] sm:last:rounded-b-[24px]">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleComplete(task)}
                            className={`mt-0.5 w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-90 ${
                              task.status === 'selesai'
                                ? 'bg-[#276749] border-[#276749] text-white'
                                : 'border-[#C5CDC4] dark:border-[#39443F] hover:border-[#276749] dark:hover:border-[#67B892]'
                            }`}
                          >
                            {task.status === 'selesai' ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#141413]/40 dark:bg-[#F3F5F2]/40" />
                            )}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {isEditingInline ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={inlineEditText}
                                  onChange={(e) => setInlineEditText(e.target.value)}
                                  onBlur={() => saveInlineTitle(task)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') saveInlineTitle(task);
                                    if (e.key === 'Escape') setInlineEditId(null);
                                  }}
                                  className="editorial-input flex-1 px-3 py-0.5 text-sm font-semibold"
                                />
                              ) : (
                                <h3
                                  onClick={() => {
                                    setInlineEditId(task.id);
                                    setInlineEditText(task.title);
                                  }}
                                  title={isEn ? 'Click to edit title inline' : 'Klik untuk ubah judul langsung'}
                                  className={`text-sm font-bold cursor-text hover:text-[#2563EB] dark:hover:text-[#78B5FC] ${
                                    task.status === 'selesai' ? 'line-through text-[#72776F] dark:text-[#939A90]' : 'text-[#141413] dark:text-[#F3F5F2]'
                                  }`}
                                >
                                  {task.title}
                                </h3>
                              )}
                              {overdue && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                  <AlertCircle className="w-3 h-3" />
                                  {isEn ? 'Overdue' : 'Terlambat'}
                                </span>
                              )}
                            </div>

                            {task.description && (
                              <p className="text-xs text-[#72776F] dark:text-[#939A90] mt-1">{task.description}</p>
                            )}

                            {subTotal > 0 && (
                              <div className="mt-2 space-y-1 pl-1">
                                {task.subtasks.map((st) => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => toggleSubtaskInline(task, st.id)}
                                    className="flex items-center gap-2 text-xs text-left cursor-pointer hover:text-[#141413] dark:hover:text-[#F3F5F2]"
                                  >
                                    <span
                                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                        st.done
                                          ? 'bg-[#141413] border-[#141413] dark:bg-[#F3F5F2] dark:border-[#F3F5F2] text-white dark:text-[#141413]'
                                          : 'border-[#CFD7CE] dark:border-[#3A4038]'
                                      }`}
                                    >
                                      {st.done && <Check className="w-2.5 h-2.5" />}
                                    </span>
                                    <span className={st.done ? 'line-through text-[#72776F]' : 'text-[#4B4F49] dark:text-[#C7CDC4]'}>
                                      {st.title}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-2 text-[11px] text-[#72776F] dark:text-[#939A90]">
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                                {PRIORITY_LABEL[task.priority]}
                              </span>
                              {task.recurrence && task.recurrence !== 'sekali' && (
                                <>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-1 text-[#246348] dark:text-[#67C599]">
                                    <Repeat className="w-3 h-3" />
                                    {RECURRENCE_LABEL[task.recurrence]}
                                  </span>
                                </>
                              )}
                              {task.project && (
                                <>
                                  <span>·</span>
                                  <span>{task.project}</span>
                                </>
                              )}
                              {task.deadlineDate && (
                                <>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-1 tabular-nums">
                                    <Calendar className="w-3 h-3" />
                                    {formatDate(task.deadlineDate, data.settings.dateFormat, resolvedLanguage)}
                                    {task.deadlineTime ? ` ${task.deadlineTime}` : ''}
                                  </span>
                                </>
                              )}
                              {task.estimatedMinutes > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-1 tabular-nums">
                                    <Clock className="w-3 h-3" />
                                    {task.estimatedMinutes}m
                                  </span>
                                </>
                              )}
                              {subTotal > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="tabular-nums">{subDone}/{subTotal} {isEn ? 'steps' : 'langkah'}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 opacity-100 sm:opacity-75 sm:group-hover:opacity-100 transition-opacity">
                            {task.status !== 'selesai' && (
                              <button
                                type="button"
                                onClick={() => startFocusTimer({ taskId: task.id, label: task.title, minutes: task.estimatedMinutes || 25, mode: 'focus' })}
                                className="btn-focus-soft w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors"
                                title={isEn ? 'Start Focus Timer' : 'Mulai Timer Fokus'}
                                aria-label={isEn ? 'Start Focus' : 'Mulai Fokus'}
                              >
                                <Play className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(task)}
                              className="btn-edit-icon w-8 h-8 cursor-pointer"
                              aria-label={isEn ? 'Edit task' : 'Ubah tugas'}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                requestConfirm({
                                  title: isEn ? 'Delete Task' : 'Hapus Tugas',
                                  message: isEn ? `Delete task "${task.title}"?` : `Hapus tugas "${task.title}"?`,
                                  onConfirm: () => {
                                    updateData((prev) => {
                                      const removedFocus = prev.focusSessions.filter((fs) => fs.taskId === task.id);
                                      const removedEvents = prev.events.filter((ev) => ev.sourceTaskId === task.id);
                                      const { kept, removed } = partitionActivities(prev.activities, {
                                        refIds: [
                                          task.id,
                                          ...removedFocus.map((fs) => fs.id),
                                          ...removedEvents.map((ev) => ev.id),
                                        ],
                                        module: 'tasks',
                                        title: task.title,
                                      });
                                      const trashItem = createTrashItem({
                                        type: 'task',
                                        module: 'tasks',
                                        title: task.title,
                                        subtitle: isEn
                                          ? `Task · ${PRIORITY_LABEL[task.priority]} Priority`
                                          : `Tugas · Prioritas ${PRIORITY_LABEL[task.priority]}`,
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
                                  },
                                })
                              }
                              className="btn-danger-ghost w-8 h-8 cursor-pointer"
                              aria-label={isEn ? 'Delete' : 'Hapus'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
                  {(['belum_dimulai', 'sedang_dikerjakan', 'selesai'] as TaskStatus[]).map((col) => {
                    const colTasks = filteredTasks.filter((t) => t.status === col);
                    return (
                      <div key={col} className="paper-card p-4 sm:p-5 space-y-3.5 h-full">
                        <div className="flex items-center justify-between text-xs font-bold text-[#141413] dark:text-[#F3F5F2] px-1">
                          <span>{STATUS_LABEL[col]}</span>
                          <span className="font-mono text-[#72776F]">{colTasks.length}</span>
                        </div>
                        <div className="space-y-3">
                          {colTasks.map((tk) => (
                            <div key={tk.id} className="paper-well p-3.5 space-y-2.5 interactive-row rounded-2xl">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-[#141413] dark:text-[#F3F5F2]">{tk.title}</p>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(tk)}
                                  className="btn-edit-icon w-6 h-6 cursor-pointer shrink-0"
                                  aria-label={isEn ? 'Edit' : 'Ubah'}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-[11px] text-[#72776F] dark:text-[#939A90]">{PRIORITY_LABEL[tk.priority]}{tk.project ? ` · ${tk.project}` : ''}</p>
                              <DropdownSelect
                                value={tk.status}
                                onChange={(val) => {
                                  const ns = val as TaskStatus;
                                  const now = new Date().toISOString();
                                  updateData(
                                    (prev) => ({
                                      ...prev,
                                      tasks: prev.tasks.map((x) =>
                                        x.id === tk.id ? { ...x, status: ns, completedAt: ns === 'selesai' ? now : null, updatedAt: now } : x
                                      ),
                                      activities:
                                        ns !== 'selesai'
                                          ? pruneActivities(prev.activities, {
                                              refIds: [tk.id],
                                              module: 'tasks',
                                              title: tk.title,
                                              actionPrefixes: ['Menyelesaikan tugas'],
                                            })
                                          : prev.activities,
                                    }),
                                    ns === 'selesai'
                                      ? { module: 'tasks', action: 'Menyelesaikan tugas', title: tk.title, refId: tk.id, refType: 'task' }
                                      : undefined
                                  );
                                }}
                                ariaLabel={isEn ? 'Task status' : 'Status tugas'}
                                className="w-full text-[11px] px-2.5 py-1"
                                options={[
                                  { value: 'belum_dimulai', label: STATUS_LABEL.belum_dimulai },
                                  { value: 'sedang_dikerjakan', label: STATUS_LABEL.sedang_dikerjakan },
                                  { value: 'selesai', label: STATUS_LABEL.selesai },
                                ]}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Side: Focus Timer + Focus Log */}
        <div className="lg:col-span-4 min-w-0 space-y-4 sm:space-y-5">
          <FocusTimerWidget />
          <div className="paper-card p-4 sm:p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#141413] dark:text-[#F3F5F2]">
                {isEn ? 'Focus History' : 'Riwayat Fokus'}
              </h3>
            </div>
            {data.focusSessions.length === 0 ? (
              <p className="text-xs text-[#72776F] dark:text-[#939A90] py-4 text-center">
                {isEn ? 'No focus sessions yet.' : 'Belum ada sesi fokus.'}
              </p>
            ) : (
              <div className="divide-y divide-[#E4EAE2] dark:divide-[#292D28] max-h-64 overflow-y-auto">
                {data.focusSessions.slice(0, 10).map((fs) => (
                  <div key={fs.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="text-[#141413] dark:text-[#F3F5F2] font-semibold truncate">{fs.label}</p>
                      <p className="font-mono text-[#2563EB] dark:text-[#78B5FC] tabular-nums text-[11px]">
                        {fs.durationMinutes}m · {formatDate(fs.date, data.settings.dateFormat, resolvedLanguage)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openFocusLogEdit(fs)}
                        className="btn-edit-icon w-7 h-7 cursor-pointer"
                        aria-label={isEn ? 'Edit focus session' : 'Ubah sesi fokus'}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateData((prev) => {
                            const { kept, removed } = partitionActivities(prev.activities, {
                              refIds: [fs.id],
                              module: 'tasks',
                              title: fs.label,
                              actionPrefixes: ['Fokus'],
                            });
                            const trashItem = createTrashItem({
                              type: 'focus',
                              module: 'tasks',
                              title: fs.label,
                              subtitle: isEn
                                ? `Focus Session · ${fs.durationMinutes} min`
                                : `Sesi Fokus · ${fs.durationMinutes} mnt`,
                              payload: fs,
                              related: { activities: removed },
                            });
                            return {
                              ...prev,
                              focusSessions: prev.focusSessions.filter((x) => x.id !== fs.id),
                              activities: kept,
                              trash: [trashItem, ...(prev.trash || [])],
                            };
                          });
                        }}
                        className="btn-danger-ghost w-7 h-7 cursor-pointer"
                        aria-label={isEn ? 'Delete focus session' : 'Hapus sesi fokus'}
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

      {/* Create/Edit Task Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingTask ? (isEn ? 'Edit Task' : 'Ubah Tugas') : (isEn ? 'Add Task' : 'Tambah Tugas')}>
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-2xl">
              {formError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
              {isEn ? 'Task Name *' : 'Nama Tugas *'}
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={isEn ? 'e.g. Prepare presentation slides' : 'Contoh: Siapkan bahan presentasi'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
              {isEn ? 'Notes' : 'Catatan'}
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="editorial-input w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Date' : 'Tanggal'}
              </label>
              <input type="date" value={form.deadlineDate} onChange={(e) => setForm({ ...form, deadlineDate: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Time' : 'Jam'}
              </label>
              <input type="time" value={form.deadlineTime} onChange={(e) => setForm({ ...form, deadlineTime: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Priority' : 'Prioritas'}
              </label>
              <DropdownSelect
                value={form.priority}
                onChange={(val) => setForm({ ...form, priority: val as TaskPriority })}
                ariaLabel={isEn ? 'Priority' : 'Prioritas'}
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: 'rendah', label: PRIORITY_LABEL.rendah },
                  { value: 'sedang', label: PRIORITY_LABEL.sedang },
                  { value: 'tinggi', label: PRIORITY_LABEL.tinggi },
                ]}
              />
            </div>
          </div>

          <details className="rounded-2xl border border-[#E4EAE2] dark:border-[#292D28] bg-[#F6F9F5]/60 dark:bg-[#212420]/60 p-3.5 space-y-3">
            <summary className="text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] cursor-pointer select-none">
              {isEn ? 'More options (category, repeat, subtasks)' : 'Opsi tambahan (kategori, ulangi, langkah kecil)'}
            </summary>
            <div className="pt-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                    {isEn ? 'Priority Box' : 'Kotak Prioritas'}
                  </label>
                  <DropdownSelect
                    value={form.eisenhower}
                    onChange={(val) => setForm({ ...form, eisenhower: val as EisenhowerQuadrant })}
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
                  <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                    {isEn ? 'Repeat' : 'Ulangi'}
                  </label>
                  <DropdownSelect
                    value={form.recurrence}
                    onChange={(val) => setForm({ ...form, recurrence: val as TaskRecurrence })}
                    ariaLabel={isEn ? 'Repeat' : 'Ulangi'}
                    className="w-full px-3 py-2 text-sm"
                    options={[
                      { value: 'sekali', label: RECURRENCE_LABEL.sekali },
                      { value: 'harian', label: RECURRENCE_LABEL.harian },
                      { value: 'mingguan', label: RECURRENCE_LABEL.mingguan },
                      { value: 'bulanan', label: RECURRENCE_LABEL.bulanan },
                    ]}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                    {isEn ? 'Category' : 'Kategori'}
                  </label>
                  <input type="text" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                    {isEn ? 'Project' : 'Proyek'}
                  </label>
                  <input type="text" value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} placeholder={isEn ? 'Optional' : 'Opsional'} className="editorial-input w-full px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                    {isEn ? 'Estimate (min)' : 'Perkiraan (mnt)'}
                  </label>
                  <input type="number" min="0" value={form.estimatedMinutes} onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm font-mono" />
                </div>
              </div>

              {!editingTask && form.deadlineDate && (
                <label className="inline-flex items-center gap-2 text-xs text-[#4B4F49] dark:text-[#C7CDC4] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToCalendarEvent}
                    onChange={(e) => setSyncToCalendarEvent(e.target.checked)}
                    className="accent-[#141413] dark:accent-[#F3F5F2]"
                  />
                  <span>{isEn ? 'Also show on Calendar' : 'Tampilkan juga di Kalender'}</span>
                </label>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                  {isEn ? 'Subtasks' : 'Langkah Kecil'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSubtaskText}
                    onChange={(e) => setNewSubtaskText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSubtaskDraft();
                      }
                    }}
                    placeholder={isEn ? 'Add a step...' : 'Tambah langkah...'}
                    className="editorial-input flex-1 px-3 py-1.5 text-xs"
                  />
                  <button type="button" onClick={addSubtaskDraft} className="editorial-btn editorial-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer">
                    {isEn ? 'Add' : 'Tambah'}
                  </button>
                </div>
                {subtaskDrafts.length > 0 && (
                  <div className="mt-2 rounded-2xl border border-[#E4EAE2] dark:border-[#292D28] divide-y divide-[#E4EAE2] dark:divide-[#292D28] overflow-hidden">
                    {subtaskDrafts.map((st) => (
                      <div key={st.id} className="flex items-center justify-between text-xs px-3.5 py-2 bg-white dark:bg-[#191B18]">
                        <span>{st.title}</span>
                        <button
                          type="button"
                          onClick={() => setSubtaskDrafts((prev) => prev.filter((x) => x.id !== st.id))}
                          className="text-[#992A34] dark:text-[#EA99A0] hover:underline font-medium cursor-pointer"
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
            <button type="button" onClick={() => setModalOpen(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer">
              {editingTask ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : (isEn ? 'Save Task' : 'Simpan Tugas')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Shopping Modal */}
      <Modal open={shopModal} onClose={() => setShopModal(false)} title={editingShop ? (isEn ? 'Edit Shopping Item' : 'Ubah Barang Belanja') : (isEn ? 'Add Shopping Item' : 'Tambah Barang Belanja')}>
        <form onSubmit={saveShopItem} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
              {isEn ? 'Item Name *' : 'Nama Barang *'}
            </label>
            <input
              type="text"
              value={shopForm.name}
              onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })}
              placeholder={isEn ? 'e.g. Rice 5kg / Dish soap' : 'Contoh: Beras 5kg / Sabun cuci'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Quantity / Unit' : 'Jumlah / Satuan'}
              </label>
              <input
                type="text"
                value={shopForm.quantity}
                onChange={(e) => setShopForm({ ...shopForm, quantity: e.target.value })}
                placeholder={isEn ? 'e.g. 2 pcs / 1 kg' : 'Contoh: 2 pcs / 1 kg'}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Estimated Price (Rp)' : 'Perkiraan Harga (Rp)'}
              </label>
              <input
                type="number"
                min="0"
                value={shopForm.estimatedPrice}
                onChange={(e) => setShopForm({ ...shopForm, estimatedPrice: e.target.value })}
                placeholder="0"
                className="editorial-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
              {isEn ? 'Category' : 'Kategori'}
            </label>
            <input
              type="text"
              value={shopForm.category}
              onChange={(e) => setShopForm({ ...shopForm, category: e.target.value })}
              className="editorial-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setShopModal(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Save' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Chore Modal */}
      <Modal open={choreModal} onClose={() => setChoreModal(false)} title={editingChore ? (isEn ? 'Edit Home Routine' : 'Ubah Rutinitas Rumah') : (isEn ? 'Add Home Routine' : 'Tambah Rutinitas Rumah')}>
        <form onSubmit={saveChoreItem} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
              {isEn ? 'Chore Name *' : 'Nama Pekerjaan Rumah *'}
            </label>
            <input
              type="text"
              value={choreForm.title}
              onChange={(e) => setChoreForm({ ...choreForm, title: e.target.value })}
              placeholder={isEn ? 'e.g. Clean AC filter / Wash bedsheets' : 'Contoh: Bersihkan filter AC / Cuci sprei'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Room / Area' : 'Ruangan / Area'}
              </label>
              <input
                type="text"
                value={choreForm.room}
                onChange={(e) => setChoreForm({ ...choreForm, room: e.target.value })}
                placeholder={isEn ? 'e.g. Bedroom / Kitchen' : 'Contoh: Kamar Tidur / Dapur'}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Repeat Schedule' : 'Jadwal Ulang'}
              </label>
              <DropdownSelect
                value={choreForm.frequency}
                onChange={(val) => setChoreForm({ ...choreForm, frequency: val as ChoreItem['frequency'] })}
                ariaLabel={isEn ? 'Repeat Schedule' : 'Jadwal Ulang'}
                className="w-full px-3 py-2 text-sm"
                options={[
                  { value: 'harian', label: CHORE_FREQ_LABEL.harian },
                  { value: 'mingguan', label: CHORE_FREQ_LABEL.mingguan },
                  { value: 'bulanan', label: CHORE_FREQ_LABEL.bulanan },
                  { value: 'sekali', label: CHORE_FREQ_LABEL.sekali },
                ]}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setChoreModal(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Save' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Focus Log Modal */}
      <Modal open={focusLogModal} onClose={() => setFocusLogModal(false)} title={isEn ? 'Edit Focus Log' : 'Ubah Catatan Fokus'}>
        <form onSubmit={saveFocusLog} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
              {isEn ? 'Focus Activity *' : 'Kegiatan Fokus *'}
            </label>
            <input
              type="text"
              value={focusLogForm.label}
              onChange={(e) => setFocusLogForm({ ...focusLogForm, label: e.target.value })}
              placeholder={isEn ? 'e.g. Writing report / Studying material' : 'Contoh: Menulis laporan / Belajar materi'}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Duration (minutes) *' : 'Durasi (menit) *'}
              </label>
              <input
                type="number"
                min="1"
                max="600"
                value={focusLogForm.durationMinutes}
                onChange={(e) => setFocusLogForm({ ...focusLogForm, durationMinutes: e.target.value })}
                className="editorial-input w-full px-3 py-2 text-sm font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B4F49] dark:text-[#C7CDC4] mb-1">
                {isEn ? 'Date' : 'Tanggal'}
              </label>
              <input
                type="date"
                value={focusLogForm.date}
                onChange={(e) => setFocusLogForm({ ...focusLogForm, date: e.target.value })}
                className="editorial-input w-full px-3 py-2 text-sm"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setFocusLogModal(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Save' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
