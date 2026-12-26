import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit2,
  GripVertical,
  Home,
  Kanban,
  Layers,
  LayoutGrid,
  List,
  Play,
  Plus,
  Repeat,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { EmptyState } from '../components/ui/EmptyState';
import { FocusTimerWidget } from '../components/ui/FocusTimerWidget';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import { ReminderFields } from '../components/ui/ReminderFields';
import { AttachmentListPreview, AttachmentManager } from '../components/ui/AttachmentManager';
import {
  AttachmentItem,
  CalendarEvent,
  ChoreItem,
  EisenhowerQuadrant,
  FocusSession,
  ReminderConfig,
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
import { createDefaultReminder, normalizeReminderForSave } from '../utils/reminders';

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
    { id: 'q1', title: isEn ? '1. Do Now' : '1. Kerjakan Sekarang', subtitle: isEn ? 'Important & Urgent' : 'Penting & Mendesak', accent: 'text-[#B83259] dark:text-[#F69AB6]', tint: 'pastel-rose' },
    { id: 'q2', title: isEn ? '2. Schedule' : '2. Jadwalkan', subtitle: isEn ? 'Important, Can Schedule' : 'Penting, Bisa Dijadwalkan', accent: 'text-[#285B8E] dark:text-[#87BAFA]', tint: 'pastel-sky' },
    { id: 'q3', title: isEn ? '3. Delegate / Simplify' : '3. Alihkan / Ringkas', subtitle: isEn ? 'Urgent, Can Be Assisted' : 'Mendesak, Bisa Dibantu Orang Lain', accent: 'text-[#7D4B16] dark:text-[#F2C179]', tint: 'pastel-amber' },
    { id: 'q4', title: isEn ? '4. Relax / Later' : '4. Santai / Nanti', subtitle: isEn ? 'Not Urgent' : 'Tidak Mendesak', accent: 'text-[#7C82A6] dark:text-[#858CB2]', tint: 'bg-[#F3F5FF] dark:bg-[#1D223B]' },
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
  const [taskKind, setTaskKind] = useState<'todo' | 'block'>('todo');
  const [subtaskDrafts, setSubtaskDrafts] = useState<SubTask[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [inlineSubtaskDraft, setInlineSubtaskDraft] = useState<Record<string, string>>({});
  const [editingSubtask, setEditingSubtask] = useState<{ taskId: string; subId: string; text: string } | null>(null);
  const [editingDraftSub, setEditingDraftSub] = useState<{ id: string; text: string } | null>(null);
  const [draggedSub, setDraggedSub] = useState<{ taskId: string; idx: number } | null>(null);
  const [dragOverSub, setDragOverSub] = useState<{ taskId: string; idx: number } | null>(null);
  const [draggedDraftIdx, setDraggedDraftIdx] = useState<number | null>(null);
  const [dragOverDraftIdx, setDragOverDraftIdx] = useState<number | null>(null);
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
  const [taskReminder, setTaskReminder] = useState<ReminderConfig>(() =>
    createDefaultReminder(today, '09:00', 'once', false)
  );
  const [taskAttachments, setTaskAttachments] = useState<AttachmentItem[]>([]);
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

  const openCreateModal = (
    defaultDate?: string,
    defaultQuadrant?: EisenhowerQuadrant,
    defaultKind: 'todo' | 'block' = 'todo'
  ) => {
    const chosenDate = defaultDate ?? (scope === 'kalender' ? selectedCalDate : today);
    const chosenQuad = defaultQuadrant ?? 'q2';
    const chosenPriority: TaskPriority = chosenQuad === 'q1' ? 'tinggi' : chosenQuad === 'q2' ? 'sedang' : 'rendah';
    setEditingTask(null);
    setTaskKind(defaultKind);
    setSubtaskDrafts([]);
    setNewSubtaskText('');
    setEditingDraftSub(null);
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
    setTaskReminder(createDefaultReminder(chosenDate, '09:00', 'once', false));
    setTaskAttachments([]);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setTaskKind(task.isBlock ? 'block' : 'todo');
    setSubtaskDrafts(task.subtasks ? [...task.subtasks] : []);
    setNewSubtaskText('');
    setEditingDraftSub(null);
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
    setTaskReminder(
      task.reminder
        ? { ...task.reminder }
        : createDefaultReminder(task.deadlineDate || today, task.deadlineTime || '09:00', 'once', false)
    );
    setTaskAttachments(task.attachments ? [...task.attachments] : []);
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
        if (
          q &&
          !t.title.toLowerCase().includes(q) &&
          !t.description.toLowerCase().includes(q) &&
          !t.project.toLowerCase().includes(q) &&
          !(t.subtasks || []).some((s) => s.title.toLowerCase().includes(q))
        ) {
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
      setFormError(
        taskKind === 'block'
          ? isEn
            ? 'Task block title is required.'
            : 'Judul blok tugas wajib diisi.'
          : isEn
          ? 'Task name is required.'
          : 'Nama tugas wajib diisi.'
      );
      return;
    }
    const mins = Number(form.estimatedMinutes) || 0;
    const now = new Date().toISOString();
    const normalizedReminder = normalizeReminderForSave(
      taskReminder,
      form.deadlineDate || today,
      form.deadlineTime || '09:00'
    );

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
                  isBlock: taskKind === 'block',
                  attachments: taskAttachments,
                  reminder: normalizedReminder,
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
        isBlock: taskKind === 'block',
        attachments: taskAttachments,
        reminder: normalizedReminder,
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
          reminder: normalizedReminder,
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
            ? 'Saved and synced to Calendar.'
            : 'Ditambahkan dan masuk ke Jadwal Kalender.'
          : taskKind === 'block'
          ? isEn
            ? 'New task block created.'
            : 'Blok tugas baru ditambahkan.'
          : isEn
          ? 'New to-do added.'
          : 'To-do baru ditambahkan.'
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
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== task.id) return t;
        const nextSubs = (t.subtasks || []).map((s) => (s.id === subId ? { ...s, done: !s.done } : s));
        if (t.isBlock && nextSubs.length > 0) {
          const doneCount = nextSubs.filter((s) => s.done).length;
          const nextStatus: TaskStatus =
            doneCount === nextSubs.length
              ? 'selesai'
              : doneCount > 0
              ? 'sedang_dikerjakan'
              : 'belum_dimulai';
          return {
            ...t,
            subtasks: nextSubs,
            status: nextStatus,
            completedAt: nextStatus === 'selesai' ? t.completedAt || now : null,
            updatedAt: now,
          };
        }
        return {
          ...t,
          subtasks: nextSubs,
          updatedAt: now,
        };
      }),
    }));
  };

  const addSubtaskToTask = (task: Task, rawTitle: string) => {
    const title = rawTitle.trim();
    if (!title) return;
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              subtasks: [...(t.subtasks || []), { id: generateId(), title, done: false }],
              status: t.isBlock && t.status === 'selesai' ? 'sedang_dikerjakan' : t.status,
              completedAt: t.isBlock && t.status === 'selesai' ? null : t.completedAt,
              updatedAt: now,
            }
          : t
      ),
    }));
    setInlineSubtaskDraft((prev) => ({ ...prev, [task.id]: '' }));
  };

  const saveSubtaskEditInline = () => {
    if (!editingSubtask) return;
    const nextTitle = editingSubtask.text.trim();
    const { taskId, subId } = editingSubtask;
    setEditingSubtask(null);
    if (!nextTitle) return;
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: (t.subtasks || []).map((s) => (s.id === subId ? { ...s, title: nextTitle } : s)),
              updatedAt: now,
            }
          : t
      ),
    }));
  };

  const saveDraftSubtaskEdit = () => {
    if (!editingDraftSub) return;
    const nextTitle = editingDraftSub.text.trim();
    const { id } = editingDraftSub;
    setEditingDraftSub(null);
    if (!nextTitle) return;
    setSubtaskDrafts((prev) => prev.map((s) => (s.id === id ? { ...s, title: nextTitle } : s)));
  };

  const reorderSubtasksInTask = (task: Task, fromIdx: number, toIdx: number) => {
    const subs = task.subtasks || [];
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= subs.length || toIdx >= subs.length) {
      return;
    }
    const nextSubs = [...subs];
    const [moved] = nextSubs.splice(fromIdx, 1);
    nextSubs.splice(toIdx, 0, moved);
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id ? { ...t, subtasks: nextSubs, updatedAt: now } : t
      ),
    }));
  };

  const reorderDraftSubtasks = (fromIdx: number, toIdx: number) => {
    setSubtaskDrafts((prev) => {
      if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= prev.length || toIdx >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const deleteSubtaskFromTask = (task: Task, subId: string) => {
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== task.id) return t;
        const nextSubs = (t.subtasks || []).filter((s) => s.id !== subId);
        if (t.isBlock && nextSubs.length > 0) {
          const doneCount = nextSubs.filter((s) => s.done).length;
          const nextStatus: TaskStatus =
            doneCount === nextSubs.length
              ? 'selesai'
              : doneCount > 0
              ? 'sedang_dikerjakan'
              : 'belum_dimulai';
          return {
            ...t,
            subtasks: nextSubs,
            status: nextStatus,
            completedAt: nextStatus === 'selesai' ? t.completedAt || now : null,
            updatedAt: now,
          };
        }
        return {
          ...t,
          subtasks: nextSubs,
          updatedAt: now,
        };
      }),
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
    <div className="space-y-6 sm:space-y-8">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF] tracking-tight">
            {isEn ? 'Tasks' : 'Tugas'}
          </h2>
          <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums truncate">
            {data.tasks.filter((t) => t.status !== 'selesai').length} {isEn ? 'active' : 'aktif'} · {todayFocusTotalMin} {isEn ? 'min' : 'mnt'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {scope !== 'belanja_rumah' && (
            <DropdownSelect
              value={viewMode}
              onChange={(val) => setViewMode(val as 'list' | 'matrix' | 'kanban')}
              ariaLabel={isEn ? 'Task view mode' : 'Mode tampilan tugas'}
              className="min-h-[38px] sm:min-h-[40px] px-3 py-1.5 text-xs font-semibold"
              options={[
                { value: 'list', label: isEn ? 'List' : 'Daftar' },
                { value: 'matrix', label: isEn ? 'Priority' : 'Prioritas' },
                { value: 'kanban', label: isEn ? 'Status' : 'Status' },
              ]}
            />
          )}
          <button
            type="button"
            onClick={() => openCreateModal(undefined, undefined, 'block')}
            className="editorial-btn editorial-secondary w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer"
            title={isEn ? 'Task Block' : 'Blok Tugas'}
            aria-label={isEn ? 'Task Block' : 'Blok Tugas'}
          >
            <Layers className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => openCreateModal(undefined, undefined, 'todo')}
            className="editorial-btn editorial-primary w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer"
            title={isEn ? 'New To-Do' : 'To-Do Baru'}
            aria-label={isEn ? 'New To-Do' : 'To-Do Baru'}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-8 min-w-0 space-y-4 sm:space-y-5">
          <div className="flex items-center gap-2">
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-stretch">
              {/* Daftar Belanja */}
              <div className="card-summary-vibrant p-5 sm:p-6 space-y-4 h-full">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-[#3B9EE8] dark:text-[#74D2F5]" />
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
                <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                  {data.personal.shopping.length === 0 ? (
                    <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-6 text-center">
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
                            className="accent-[#746DF0] dark:accent-[#9C96FB]"
                          />
                          <div className="min-w-0">
                            <span className={`block truncate ${item.purchased ? 'line-through text-[#7C82A6] dark:text-[#858CB2]' : 'text-[#14162D] dark:text-[#F0F2FF] font-semibold'}`}>
                              {item.name} ({item.quantity})
                            </span>
                            {item.category && (
                              <span className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">
                                {translateStoredCategory(item.category, resolvedLanguage)}
                              </span>
                            )}
                          </div>
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.estimatedPrice > 0 && (
                            <span className="font-mono text-[#7C82A6] dark:text-[#858CB2] mr-1">{formatCurrency(item.estimatedPrice)}</span>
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
              <div className="card-habits-vibrant p-5 sm:p-6 space-y-4 h-full">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] flex items-center gap-2">
                    <Home className="w-4 h-4 text-[#0D9D8E] dark:text-[#6DE2D5]" />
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
                <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                  {data.personal.chores.length === 0 ? (
                    <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-6 text-center">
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
                            className="accent-[#746DF0] dark:accent-[#9C96FB]"
                          />
                          <div className="min-w-0">
                            <span className={`block truncate ${ch.done ? 'line-through text-[#7C82A6] dark:text-[#858CB2]' : 'text-[#14162D] dark:text-[#F0F2FF] font-semibold'}`}>
                              {ch.title}
                            </span>
                            <span className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">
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
                      <CalendarDays className="w-4 h-4 text-[#746DF0] dark:text-[#9C96FB]" />
                      <h3 className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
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
                      <div key={dh} className="py-1 text-[10px] sm:text-[11px] font-semibold text-[#7C82A6] dark:text-[#858CB2]">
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
                              ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] text-white font-bold shadow-xs'
                              : isToday
                              ? 'bg-[#E24A72] text-white font-bold shadow-xs'
                              : taskCount > 0
                              ? 'bg-[#DFECFE] dark:bg-[#192842] text-[#14162D] dark:text-[#F0F2FF] font-semibold hover:bg-[#CFE3FD] dark:hover:bg-[#223557]'
                              : 'hover:bg-[#ECEAFF] dark:hover:bg-[#22244A] text-[#14162D] dark:text-[#F0F2FF]'
                          } ${!cell.inMonth ? 'opacity-35' : ''}`}
                        >
                          <span className="font-mono tabular-nums">{cell.dayNum}</span>
                          <div className="flex items-center gap-0.5 h-1.5">
                            {taskCount > 0 && (
                              <span className={`w-1.5 h-1.5 rounded-full ${isSelected || isToday ? 'bg-white' : 'bg-[#746DF0] dark:bg-[#9C96FB]'}`} />
                            )}
                            {evCount > 0 && (
                              <span className={`w-1.5 h-1.5 rounded-full ${isSelected || isToday ? 'bg-amber-200' : 'bg-[#E08724]'}`} />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-[#DCE1F7] dark:border-[#293052] flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Selected date: ' : 'Tanggal dipilih: '}</span>
                      <span className="font-semibold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                        {formatDate(selectedCalDate, data.settings.dateFormat, resolvedLanguage)}
                      </span>
                      {calEventsSelected.length > 0 && (
                        <span className="ml-2 text-[#746DF0] dark:text-[#9C96FB]">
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
                      <p className="text-[11px] font-medium text-[#7C82A6] dark:text-[#858CB2]">
                        {isEn ? 'Calendar events on this date:' : 'Acara dari Kalender di tanggal ini:'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {calEventsSelected.map((ev) => (
                          <span
                            key={ev.id}
                            className="text-[11px] px-3 py-1 rounded-full pastel-sage text-[#14162D] dark:text-[#F0F2FF] font-semibold"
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
              <div className="paper-card p-3 sm:p-4 flex flex-col sm:flex-row gap-2.5 sm:gap-3">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#7C82A6] dark:text-[#858CB2] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={isEn ? 'Search tasks...' : 'Cari tugas...'}
                    className="editorial-input w-full pl-9 pr-3 py-2 text-xs"
                  />
                </div>
                <div className={`grid ${projects.length > 0 ? 'grid-cols-2' : 'grid-cols-1'} sm:flex items-center gap-2 shrink-0`}>
                  <DropdownSelect
                    value={filterPriority}
                    onChange={(val) => setFilterPriority(val)}
                    ariaLabel={isEn ? 'Filter priority' : 'Filter prioritas'}
                    className="w-full sm:w-auto px-3 py-2 text-xs"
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
                      className="w-full sm:w-auto px-3 py-2 text-xs"
                      options={[
                        { value: 'semua', label: isEn ? 'All Projects' : 'Semua Proyek' },
                        ...projects.map((p) => ({ value: p, label: p })),
                      ]}
                    />
                  )}
                </div>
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
                            <p className="text-[11px] text-[#4B5174] dark:text-[#BFC4E2]">{qMeta.subtitle}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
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

                        <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                          {qTasks.length === 0 ? (
                            <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-4 text-center">{isEn ? 'Empty' : 'Kosong'}</p>
                          ) : (
                            qTasks.map((tk) => (
                              <div key={tk.id} className="py-2 flex items-center justify-between gap-2 interactive-row px-1.5 -mx-1.5 rounded-xl">
                                <div className="flex items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleComplete(tk)}
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-90 ${
                                      tk.status === 'selesai'
                                        ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] border-transparent text-white'
                                        : 'border-[#BFC7EC] dark:border-[#3B4470] hover:border-[#746DF0]'
                                    }`}
                                  >
                                    {tk.status === 'selesai' ? <Check className="w-2.5 h-2.5" /> : <span className="w-1.5 h-1.5 rounded-full bg-[#14162D]/35 dark:bg-[#F0F2FF]/35" />}
                                  </button>
                                  <span
                                    onClick={() => openEditModal(tk)}
                                    className={`text-xs font-semibold truncate cursor-pointer hover:text-[#746DF0] dark:hover:text-[#9C96FB] inline-flex items-center gap-1.5 min-w-0 ${
                                      tk.status === 'selesai' ? 'line-through text-[#7C82A6]' : 'text-[#14162D] dark:text-[#F0F2FF]'
                                    }`}
                                  >
                                    {tk.isBlock && <Layers className="w-3 h-3 text-[var(--accent)] shrink-0" />}
                                    <span className="truncate">{tk.title}</span>
                                    {tk.isBlock && (tk.subtasks || []).length > 0 && (
                                      <span className="text-[10px] font-mono text-[#7C82A6] dark:text-[#858CB2] shrink-0">
                                        ({(tk.subtasks || []).filter((s) => s.done).length}/{(tk.subtasks || []).length})
                                      </span>
                                    )}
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
                  description={
                    isEn
                      ? 'Start by adding your first to-do to keep your day organized.'
                      : 'Mulai dengan menambahkan tugas pertama Anda agar aktivitas harian lebih teratur.'
                  }
                  actionLabel={isEn ? 'New To-Do' : 'To-Do Baru'}
                  onAction={() => openCreateModal(undefined, undefined, 'todo')}
                />
              ) : filteredTasks.length === 0 ? (
                <div className="paper-card p-10 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
                  {isEn ? 'No tasks match this date or filter.' : 'Tidak ada tugas pada tanggal atau filter ini.'}
                </div>
              ) : viewMode === 'list' ? (
                <div className="space-y-3 sm:space-y-4">
                  {filteredTasks.map((task) => {
                    const overdue = isTaskOverdue(task, today);
                    const dotColor =
                      task.priority === 'tinggi'
                        ? 'bg-[#E24A72]'
                        : task.priority === 'sedang'
                        ? 'bg-[#4FB4D6]'
                        : 'bg-[#858CB2]';
                    const subDone = (task.subtasks || []).filter((s) => s.done).length;
                    const subTotal = (task.subtasks || []).length;
                    const blockPct = subTotal > 0 ? Math.round((subDone / subTotal) * 100) : task.status === 'selesai' ? 100 : 0;
                    const isEditingInline = inlineEditId === task.id;
                    const isBlock = Boolean(task.isBlock);
                    const draftText = inlineSubtaskDraft[task.id] || '';

                    return (
                      <div
                        key={task.id}
                        className={`p-4 sm:p-5 group transition-shadow ${
                          isBlock
                            ? 'rounded-[22px] sm:rounded-[24px] border border-[var(--accent-border)] bg-[var(--accent-soft)]/55 dark:bg-[#1B213D]/75 shadow-[0_8px_22px_-12px_rgba(74,84,160,0.18)]'
                            : 'paper-card interactive-row'
                        }`}
                      >
                        <div className="flex items-start gap-3 sm:gap-3.5">
                          <button
                            type="button"
                            onClick={() => toggleComplete(task)}
                            className={`mt-0.5 w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-90 ${
                              task.status === 'selesai'
                                ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] border-transparent text-white'
                                : 'border-[#BFC7EC] dark:border-[#3B4470] hover:border-[#746DF0] dark:hover:border-[#9C96FB]'
                            }`}
                          >
                            {task.status === 'selesai' ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#14162D]/35 dark:bg-[#F0F2FF]/35" />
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
                                  className={`text-sm font-bold cursor-text hover:text-[#746DF0] dark:hover:text-[#9C96FB] ${
                                    task.status === 'selesai' ? 'line-through text-[#7C82A6] dark:text-[#858CB2]' : 'text-[#14162D] dark:text-[#F0F2FF]'
                                  }`}
                                >
                                  {task.title}
                                </h3>
                              )}
                              {isBlock && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/85 dark:bg-[#161A2E] text-[var(--accent)] border border-[var(--accent-border)] tabular-nums">
                                  <Layers className="w-3 h-3" />
                                  {isEn ? 'Task Block' : 'Blok Tugas'} · {subDone}/{subTotal}
                                </span>
                              )}
                              {overdue && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                  <AlertCircle className="w-3 h-3" />
                                  {isEn ? 'Overdue' : 'Terlambat'}
                                </span>
                              )}
                            </div>

                            {task.description && (
                              <p className="text-xs leading-relaxed text-[#7C82A6] dark:text-[#858CB2] mt-1.5">{task.description}</p>
                            )}

                            <AttachmentListPreview attachments={task.attachments} compact />

                            {isBlock ? (
                              <div className="mt-3.5 rounded-2xl border border-[var(--accent-border)]/80 bg-white/92 dark:bg-[#151A30]/92 p-3.5 sm:p-4 space-y-3">
                                {subTotal > 0 && (
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#4B5174] dark:text-[#BFC4E2] tabular-nums">
                                      <span>{isEn ? 'To-Do Progress' : 'Progres To-Do'}</span>
                                      <span className="text-[var(--accent)] font-mono">{blockPct}% ({subDone}/{subTotal})</span>
                                    </div>
                                    <div className="h-2 rounded-full bg-[#ECEFFF] dark:bg-[#252B4A] overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                                        style={{ width: `${blockPct}%` }}
                                      />
                                    </div>
                                  </div>
                                )}

                                {subTotal > 0 ? (
                                  <div className="divide-y divide-[#ECEFFF] dark:divide-[#252B4A]">
                                    {task.subtasks.map((st, sIdx) => {
                                      const isEditingThis =
                                        editingSubtask?.taskId === task.id && editingSubtask?.subId === st.id;
                                      const canMoveSub = task.subtasks.length > 1;
                                      const isDraggingThis = draggedSub?.taskId === task.id && draggedSub.idx === sIdx;
                                      const isOverThis = draggedSub?.taskId === task.id && dragOverSub?.taskId === task.id && dragOverSub.idx === sIdx && !isDraggingThis;
                                      return (
                                        <div
                                          key={st.id}
                                          draggable={canMoveSub && !isEditingThis}
                                          onDragStart={(e) => {
                                            if (!canMoveSub || isEditingThis) return;
                                            setDraggedSub({ taskId: task.id, idx: sIdx });
                                            setDragOverSub({ taskId: task.id, idx: sIdx });
                                            e.dataTransfer.effectAllowed = 'move';
                                            e.dataTransfer.setData('text/plain', String(sIdx));
                                          }}
                                          onDragOver={(e) => {
                                            if (!draggedSub || draggedSub.taskId !== task.id) return;
                                            e.preventDefault();
                                            e.dataTransfer.dropEffect = 'move';
                                            if (dragOverSub?.taskId !== task.id || dragOverSub.idx !== sIdx) {
                                              setDragOverSub({ taskId: task.id, idx: sIdx });
                                            }
                                          }}
                                          onDrop={(e) => {
                                            if (!draggedSub || draggedSub.taskId !== task.id) return;
                                            e.preventDefault();
                                            e.stopPropagation();
                                            const fromIdx = draggedSub.idx;
                                            setDraggedSub(null);
                                            setDragOverSub(null);
                                            if (fromIdx !== sIdx) {
                                              reorderSubtasksInTask(task, fromIdx, sIdx);
                                            }
                                          }}
                                          onDragEnd={() => {
                                            setDraggedSub(null);
                                            setDragOverSub(null);
                                          }}
                                          className={`flex items-center justify-between gap-2 py-2 group/todo rounded-lg px-1 transition-colors ${
                                            isDraggingThis
                                              ? 'opacity-45 bg-[var(--accent-soft)]'
                                              : isOverThis
                                              ? 'bg-[var(--accent-soft)]/70 ring-1 ring-[var(--accent)]'
                                              : ''
                                          }`}
                                        >
                                          {isEditingThis ? (
                                            <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                              <input
                                                type="text"
                                                autoFocus
                                                value={editingSubtask.text}
                                                onChange={(e) =>
                                                  setEditingSubtask({ ...editingSubtask, text: e.target.value })
                                                }
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    saveSubtaskEditInline();
                                                  }
                                                  if (e.key === 'Escape') setEditingSubtask(null);
                                                }}
                                                className="editorial-input flex-1 min-w-0 px-2.5 py-1 text-xs"
                                                aria-label={isEn ? 'Edit to-do text' : 'Ubah teks to-do'}
                                              />
                                              <button
                                                type="button"
                                                onClick={saveSubtaskEditInline}
                                                aria-label={isEn ? 'Save to-do' : 'Simpan to-do'}
                                                className="w-6 h-6 rounded-full flex items-center justify-center bg-[var(--accent)] text-white cursor-pointer shrink-0 hover:opacity-90"
                                              >
                                                <Check className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setEditingSubtask(null)}
                                                aria-label={isEn ? 'Cancel edit' : 'Batal ubah'}
                                                className="w-6 h-6 rounded-full flex items-center justify-center text-[#858CB2] hover:text-[#14162D] dark:hover:text-white hover:bg-[#ECEFFF] dark:hover:bg-[#252B4A] cursor-pointer shrink-0"
                                              >
                                                <X className="w-3 h-3" />
                                              </button>
                                            </div>
                                          ) : (
                                            <>
                                              {canMoveSub && (
                                                <span
                                                  className="text-[#9BA2C4] dark:text-[#6C739C] cursor-grab active:cursor-grabbing shrink-0"
                                                  title={isEn ? 'Drag to reorder' : 'Seret untuk memindah'}
                                                  aria-hidden="true"
                                                >
                                                  <GripVertical className="w-3.5 h-3.5" />
                                                </span>
                                              )}
                                              <button
                                                type="button"
                                                draggable={false}
                                                onClick={() => toggleSubtaskInline(task, st.id)}
                                                className="flex items-center gap-2 text-xs text-left cursor-pointer flex-1 min-w-0 hover:text-[#14162D] dark:hover:text-[#F0F2FF]"
                                              >
                                                <span
                                                  className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                                    st.done
                                                      ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                                      : 'border-[#BFC7EC] dark:border-[#3B4470]'
                                                  }`}
                                                >
                                                  {st.done && <Check className="w-2.5 h-2.5" />}
                                                </span>
                                                <span className={`truncate ${st.done ? 'line-through text-[#7C82A6]' : 'text-[#14162D] dark:text-[#E2E5F8] font-medium'}`}>
                                                  {st.title}
                                                </span>
                                              </button>
                                              <div className="flex items-center gap-0.5 shrink-0">
                                                {canMoveSub && (
                                                  <>
                                                    <button
                                                      type="button"
                                                      draggable={false}
                                                      disabled={sIdx === 0}
                                                      onClick={() => reorderSubtasksInTask(task, sIdx, sIdx - 1)}
                                                      aria-label={isEn ? 'Move to-do up' : 'Geser to-do naik'}
                                                      title={isEn ? 'Move up' : 'Geser naik'}
                                                      className="w-6 h-6 rounded-lg flex items-center justify-center text-[#4B5174] dark:text-[#BFC4E2] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-25 disabled:pointer-events-none cursor-pointer transition-colors"
                                                    >
                                                      <ChevronUp className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                      type="button"
                                                      draggable={false}
                                                      disabled={sIdx === task.subtasks.length - 1}
                                                      onClick={() => reorderSubtasksInTask(task, sIdx, sIdx + 1)}
                                                      aria-label={isEn ? 'Move to-do down' : 'Geser to-do turun'}
                                                      title={isEn ? 'Move down' : 'Geser turun'}
                                                      className="w-6 h-6 rounded-lg flex items-center justify-center text-[#4B5174] dark:text-[#BFC4E2] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-25 disabled:pointer-events-none cursor-pointer transition-colors"
                                                    >
                                                      <ChevronDown className="w-3.5 h-3.5" />
                                                    </button>
                                                  </>
                                                )}
                                                <button
                                                  type="button"
                                                  draggable={false}
                                                  onClick={() =>
                                                    setEditingSubtask({ taskId: task.id, subId: st.id, text: st.title })
                                                  }
                                                  aria-label={isEn ? 'Edit to-do' : 'Edit to-do'}
                                                  title={isEn ? 'Edit to-do' : 'Edit to-do'}
                                                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#858CB2] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all cursor-pointer shrink-0"
                                                >
                                                  <Edit2 className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                  type="button"
                                                  draggable={false}
                                                  onClick={() => deleteSubtaskFromTask(task, st.id)}
                                                  aria-label={isEn ? 'Remove to-do' : 'Hapus to-do'}
                                                  title={isEn ? 'Remove to-do' : 'Hapus to-do'}
                                                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#858CB2] hover:text-[#E24A72] hover:bg-[#FFECEF] dark:hover:bg-[#34181F] transition-all cursor-pointer shrink-0"
                                                >
                                                  <X className="w-3.5 h-3.5" />
                                                </button>
                                              </div>
                                            </>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-1">
                                    {isEn ? 'No to-do items in this block yet.' : 'Belum ada to-do di dalam blok ini.'}
                                  </p>
                                )}

                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    addSubtaskToTask(task, draftText);
                                  }}
                                  className="flex items-center gap-2.5 pt-1.5"
                                >
                                  <input
                                    type="text"
                                    value={draftText}
                                    onChange={(e) =>
                                      setInlineSubtaskDraft((prev) => ({ ...prev, [task.id]: e.target.value }))
                                    }
                                    placeholder={isEn ? 'Add to-do to this block...' : 'Tambah to-do ke blok ini...'}
                                    className="editorial-input flex-1 min-w-0 min-h-[38px] px-3.5 py-2 text-xs"
                                  />
                                  <button
                                    type="submit"
                                    disabled={!draftText.trim()}
                                    aria-label={isEn ? 'Add to-do' : 'Tambah to-do'}
                                    className="editorial-btn editorial-primary w-9 h-9 p-0 shrink-0 cursor-pointer disabled:opacity-45"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </form>
                              </div>
                            ) : (
                              subTotal > 0 && (
                                <div className="mt-2 space-y-1 pl-1">
                                  {task.subtasks.map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onClick={() => toggleSubtaskInline(task, st.id)}
                                      className="flex items-center gap-2 text-xs text-left cursor-pointer hover:text-[#14162D] dark:hover:text-[#F0F2FF]"
                                    >
                                      <span
                                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                          st.done
                                            ? 'bg-[#746DF0] border-[#746DF0] dark:bg-[#9C96FB] dark:border-[#9C96FB] text-white dark:text-[#0E1124]'
                                            : 'border-[#BFC7EC] dark:border-[#3B4470]'
                                        }`}
                                      >
                                        {st.done && <Check className="w-2.5 h-2.5" />}
                                      </span>
                                      <span className={st.done ? 'line-through text-[#7C82A6]' : 'text-[#4B5174] dark:text-[#BFC4E2]'}>
                                        {st.title}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )
                            )}

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-2 text-[11px] text-[#7C82A6] dark:text-[#858CB2]">
                              <span className="inline-flex items-center gap-1.5 font-medium">
                                <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                                {PRIORITY_LABEL[task.priority]}
                              </span>
                              {task.recurrence && task.recurrence !== 'sekali' && (
                                <>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-1 text-[#746DF0] dark:text-[#9C96FB]">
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
                              {!isBlock && subTotal > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="tabular-nums">{subDone}/{subTotal} {isEn ? 'steps' : 'langkah'}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 opacity-100 sm:opacity-80 sm:group-hover:opacity-100 transition-opacity">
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
                        <div className="flex items-center justify-between text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] px-1">
                          <span>{STATUS_LABEL[col]}</span>
                          <span className="font-mono text-[#7C82A6] dark:text-[#858CB2]">{colTasks.length}</span>
                        </div>
                        <div className="space-y-3">
                          {colTasks.map((tk) => (
                            <div key={tk.id} className="paper-well p-3.5 space-y-2.5 interactive-row rounded-2xl">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 space-y-1">
                                  {tk.isBlock && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] tabular-nums">
                                      <Layers className="w-2.5 h-2.5" />
                                      {isEn ? 'Block' : 'Blok'} {(tk.subtasks || []).filter((s) => s.done).length}/{(tk.subtasks || []).length}
                                    </span>
                                  )}
                                  <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF]">{tk.title}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(tk)}
                                  className="btn-edit-icon w-6 h-6 cursor-pointer shrink-0"
                                  aria-label={isEn ? 'Edit' : 'Ubah'}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">{PRIORITY_LABEL[tk.priority]}{tk.project ? ` · ${tk.project}` : ''}</p>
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
        <div className="lg:col-span-4 min-w-0 space-y-5 sm:space-y-6">
          <FocusTimerWidget />
          <div className="card-tasks-vibrant p-5 sm:p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? 'Focus History' : 'Riwayat Fokus'}
              </h3>
            </div>
            {data.focusSessions.length === 0 ? (
              <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-4 text-center">
                {isEn ? 'No focus sessions yet.' : 'Belum ada sesi fokus.'}
              </p>
            ) : (
              <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052] max-h-64 overflow-y-auto">
                {data.focusSessions.slice(0, 10).map((fs) => (
                  <div key={fs.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="text-[#14162D] dark:text-[#F0F2FF] font-semibold truncate">{fs.label}</p>
                      <p className="font-mono text-[#4FB4D6] dark:text-[#74D2F5] tabular-nums text-[11px]">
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
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingTask
            ? taskKind === 'block'
              ? isEn ? 'Edit Task Block' : 'Ubah Blok Tugas'
              : isEn ? 'Edit To-Do' : 'Ubah To-Do'
            : taskKind === 'block'
            ? isEn ? 'New Task Block' : 'Blok Tugas Baru'
            : isEn ? 'New To-Do' : 'To-Do Baru'
        }
      >
        <form onSubmit={handleSave} className="space-y-5 pt-1">
          {formError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3.5 py-2.5 rounded-2xl">
              {formError}
            </p>
          )}

          {/* 2-mode switcher: clear cards with short helper text */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingDraftSub(null);
                setTaskKind('todo');
              }}
              className={`rounded-2xl border p-3 sm:p-3.5 text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                taskKind === 'todo'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70 dark:bg-[#1D2342] ring-1 ring-[var(--accent-border)] shadow-xs'
                  : 'border-[#DCE1F7] dark:border-[#293052] bg-[#F8F9FF] dark:bg-[#161A2E] hover:border-[#BFC7EC] dark:hover:border-[#3B4470]'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  taskKind === 'todo'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-white dark:bg-[#1D223B] text-[#6A7198] dark:text-[#8E95BD] border border-[#DCE1F7] dark:border-[#293052]'
                }`}
              >
                <CheckSquare className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className={`block text-xs sm:text-[13px] font-bold ${taskKind === 'todo' ? 'text-[#14162D] dark:text-white' : 'text-[#4B5174] dark:text-[#BFC4E2]'}`}>
                  {isEn ? 'To-Do List' : 'To-Do List'}
                </span>
                <span className="block text-[10px] sm:text-[11px] text-[#7C82A6] dark:text-[#858CB2] leading-snug mt-0.5">
                  {isEn ? '1 single task' : '1 tugas langsung'}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingDraftSub(null);
                setTaskKind('block');
              }}
              className={`rounded-2xl border p-3 sm:p-3.5 text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                taskKind === 'block'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70 dark:bg-[#1D2342] ring-1 ring-[var(--accent-border)] shadow-xs'
                  : 'border-[#DCE1F7] dark:border-[#293052] bg-[#F8F9FF] dark:bg-[#161A2E] hover:border-[#BFC7EC] dark:hover:border-[#3B4470]'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  taskKind === 'block'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-white dark:bg-[#1D223B] text-[#6A7198] dark:text-[#8E95BD] border border-[#DCE1F7] dark:border-[#293052]'
                }`}
              >
                <Layers className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className={`block text-xs sm:text-[13px] font-bold ${taskKind === 'block' ? 'text-[#14162D] dark:text-white' : 'text-[#4B5174] dark:text-[#BFC4E2]'}`}>
                  {isEn ? 'Task Block' : 'Blok Tugas'}
                </span>
                <span className="block text-[10px] sm:text-[11px] text-[#7C82A6] dark:text-[#858CB2] leading-snug mt-0.5">
                  {isEn ? 'Group of to-dos' : 'Berisi banyak to-do'}
                </span>
              </span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2]">
              {taskKind === 'block'
                ? isEn ? 'Block Title *' : 'Judul Blok Tugas *'
                : isEn ? 'To-Do Name *' : 'Nama To-Do *'}
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={
                taskKind === 'block'
                  ? isEn ? 'e.g. Trip Preparation, Final Assignment' : 'Contoh: Persiapan Liburan, Tugas Kuliah'
                  : isEn ? 'e.g. Prepare presentation slides' : 'Contoh: Siapkan bahan presentasi'
              }
              className="editorial-input w-full min-h-[42px] px-3.5 py-2.5 text-sm"
              required
            />
          </div>

          {taskKind === 'block' && (
            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 dark:bg-[#1B213D]/70 p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{isEn ? 'To-Do Items Inside Block' : 'Daftar To-Do di Dalam Blok'}</span>
                </label>
                <span className="text-[11px] font-mono text-[var(--accent)] font-semibold tabular-nums">
                  {subtaskDrafts.length} {isEn ? 'items' : 'item'}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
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
                  placeholder={isEn ? 'Type a to-do item and press Enter...' : 'Ketik item to-do lalu tekan Enter...'}
                  className="editorial-input flex-1 min-w-0 min-h-[40px] px-3.5 py-2 text-xs sm:text-sm bg-white dark:bg-[#151A30]"
                />
                <button
                  type="button"
                  onClick={addSubtaskDraft}
                  aria-label={isEn ? 'Add to-do item' : 'Tambah item to-do'}
                  title={isEn ? 'Add to-do item' : 'Tambah item to-do'}
                  className="editorial-btn editorial-primary w-10 h-10 p-0 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              {subtaskDrafts.length > 0 && (
                <div className="rounded-xl border border-[#DCE1F7] dark:border-[#293052] divide-y divide-[#DCE1F7] dark:divide-[#293052] overflow-hidden max-h-52 overflow-y-auto">
                  {subtaskDrafts.map((st, idx) => {
                    const isEditingDraft = editingDraftSub?.id === st.id;
                    const canMoveDraft = subtaskDrafts.length > 1;
                    const isDraggingDraft = draggedDraftIdx === idx;
                    const isOverDraft = draggedDraftIdx !== null && dragOverDraftIdx === idx && !isDraggingDraft;
                    return (
                      <div
                        key={st.id}
                        draggable={canMoveDraft && !isEditingDraft}
                        onDragStart={(e) => {
                          if (!canMoveDraft || isEditingDraft) return;
                          setDraggedDraftIdx(idx);
                          setDragOverDraftIdx(idx);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', String(idx));
                        }}
                        onDragOver={(e) => {
                          if (draggedDraftIdx === null) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverDraftIdx !== idx) setDragOverDraftIdx(idx);
                        }}
                        onDrop={(e) => {
                          if (draggedDraftIdx === null) return;
                          e.preventDefault();
                          e.stopPropagation();
                          const fromIdx = draggedDraftIdx;
                          setDraggedDraftIdx(null);
                          setDragOverDraftIdx(null);
                          if (fromIdx !== idx) reorderDraftSubtasks(fromIdx, idx);
                        }}
                        onDragEnd={() => {
                          setDraggedDraftIdx(null);
                          setDragOverDraftIdx(null);
                        }}
                        className={`flex items-center justify-between gap-2 text-xs px-3 py-2.5 transition-colors ${
                          isDraggingDraft
                            ? 'opacity-45 bg-[var(--accent-soft)]'
                            : isOverDraft
                            ? 'bg-[var(--accent-soft)]/80 ring-1 ring-inset ring-[var(--accent)]'
                            : 'bg-white dark:bg-[#161A2E]'
                        }`}
                      >
                        {isEditingDraft ? (
                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <input
                              type="text"
                              autoFocus
                              value={editingDraftSub.text}
                              onChange={(e) => setEditingDraftSub({ ...editingDraftSub, text: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  saveDraftSubtaskEdit();
                                }
                                if (e.key === 'Escape') setEditingDraftSub(null);
                              }}
                              className="editorial-input flex-1 min-w-0 px-2.5 py-1 text-xs"
                              aria-label={isEn ? 'Edit to-do item' : 'Ubah item to-do'}
                            />
                            <button
                              type="button"
                              onClick={saveDraftSubtaskEdit}
                              className="text-[var(--accent)] hover:underline font-semibold cursor-pointer shrink-0"
                            >
                              {isEn ? 'Save' : 'Simpan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingDraftSub(null)}
                              className="text-[#7C82A6] dark:text-[#858CB2] hover:underline font-medium cursor-pointer shrink-0"
                            >
                              {isEn ? 'Cancel' : 'Batal'}
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5 truncate min-w-0 flex-1">
                              {canMoveDraft && (
                                <GripVertical className="w-3.5 h-3.5 text-[#9BA2C4] dark:text-[#6C739C] cursor-grab active:cursor-grabbing shrink-0" />
                              )}
                              <span className="truncate min-w-0">
                                <span className="text-[#858CB2] font-mono mr-1.5">{idx + 1}.</span>
                                {st.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {canMoveDraft && (
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    draggable={false}
                                    disabled={idx === 0}
                                    onClick={() => reorderDraftSubtasks(idx, idx - 1)}
                                    aria-label={isEn ? 'Move up' : 'Geser naik'}
                                    title={isEn ? 'Move up' : 'Geser naik'}
                                    className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[#4B5174] dark:text-[#BFC4E2] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-25 disabled:pointer-events-none cursor-pointer transition-colors"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    draggable={false}
                                    disabled={idx === subtaskDrafts.length - 1}
                                    onClick={() => reorderDraftSubtasks(idx, idx + 1)}
                                    aria-label={isEn ? 'Move down' : 'Geser turun'}
                                    title={isEn ? 'Move down' : 'Geser turun'}
                                    className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[#4B5174] dark:text-[#BFC4E2] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-25 disabled:pointer-events-none cursor-pointer transition-colors"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                              <button
                                type="button"
                                draggable={false}
                                onClick={() => setEditingDraftSub({ id: st.id, text: st.title })}
                                className="text-[var(--accent)] hover:underline font-medium cursor-pointer"
                              >
                                {isEn ? 'Edit' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                draggable={false}
                                onClick={() => {
                                  if (editingDraftSub?.id === st.id) setEditingDraftSub(null);
                                  setSubtaskDrafts((prev) => prev.filter((x) => x.id !== st.id));
                                }}
                                className="text-[#E24A72] dark:text-[#F69AB6] hover:underline font-medium cursor-pointer"
                              >
                                {isEn ? 'Delete' : 'Hapus'}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2]">
              {isEn ? 'Notes' : 'Catatan'}
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={isEn ? 'Optional details...' : 'Keterangan tambahan (opsional)...'}
              className="editorial-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Date' : 'Tanggal'}
              </label>
              <input
                type="date"
                value={form.deadlineDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setForm({ ...form, deadlineDate: nextDate });
                  if (!taskReminder.date || taskReminder.date === form.deadlineDate) {
                    setTaskReminder((r) => ({ ...r, date: nextDate }));
                  }
                }}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Time' : 'Jam'}
              </label>
              <input
                type="time"
                value={form.deadlineTime}
                onChange={(e) => {
                  const nextTime = e.target.value;
                  setForm({ ...form, deadlineTime: nextTime });
                  if (!taskReminder.time || taskReminder.time === form.deadlineTime) {
                    setTaskReminder((r) => ({ ...r, time: nextTime || '09:00' }));
                  }
                }}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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

          <AttachmentManager attachments={taskAttachments} onChange={setTaskAttachments} />

          <ReminderFields
            value={taskReminder}
            onChange={setTaskReminder}
            lang={resolvedLanguage}
            fallbackDate={form.deadlineDate || today}
            fallbackTime={form.deadlineTime || '09:00'}
          />

          <details className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF]/70 dark:bg-[#1D223B]/70 p-4 space-y-3.5">
            <summary className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer select-none">
              {taskKind === 'block'
                ? isEn ? 'More options (category, repeat)' : 'Opsi tambahan (kategori, ulangi)'
                : isEn ? 'More options (category, repeat, subtasks)' : 'Opsi tambahan (kategori, ulangi, langkah kecil)'}
            </summary>
            <div className="pt-3.5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Category' : 'Kategori'}
                  </label>
                  <input type="text" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Project' : 'Proyek'}
                  </label>
                  <input type="text" value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} placeholder={isEn ? 'Optional' : 'Opsional'} className="editorial-input w-full px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Estimate (min)' : 'Perkiraan (mnt)'}
                  </label>
                  <input type="number" min="0" value={form.estimatedMinutes} onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm font-mono" />
                </div>
              </div>

              {!editingTask && form.deadlineDate && (
                <label className="inline-flex items-center gap-2 text-xs text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncToCalendarEvent}
                    onChange={(e) => setSyncToCalendarEvent(e.target.checked)}
                    className="accent-[#746DF0] dark:accent-[#9C96FB]"
                  />
                  <span>{isEn ? 'Also show on Calendar' : 'Tampilkan juga di Kalender'}</span>
                </label>
              )}

              {taskKind === 'todo' && (
                <div>
                  <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
                    <div className="mt-2 rounded-2xl border border-[#DCE1F7] dark:border-[#293052] divide-y divide-[#DCE1F7] dark:divide-[#293052] overflow-hidden">
                      {subtaskDrafts.map((st) => (
                        <div key={st.id} className="flex items-center justify-between text-xs px-3.5 py-2 bg-white dark:bg-[#161A2E]">
                          <span>{st.title}</span>
                          <button
                            type="button"
                            onClick={() => setSubtaskDrafts((prev) => prev.filter((x) => x.id !== st.id))}
                            className="text-[#E24A72] dark:text-[#F69AB6] hover:underline font-medium cursor-pointer"
                          >
                            {isEn ? 'Delete' : 'Hapus'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </details>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#DCE1F7] dark:border-[#293052]">
            <button type="button" onClick={() => setModalOpen(false)} className="editorial-btn editorial-secondary min-h-[42px] px-4 py-2 text-sm font-semibold cursor-pointer">
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[42px] px-5 py-2 text-sm font-semibold cursor-pointer">
              {editingTask
                ? isEn ? 'Save Changes' : 'Simpan Perubahan'
                : taskKind === 'block'
                ? isEn ? 'Save Task Block' : 'Simpan Blok Tugas'
                : isEn ? 'Save To-Do' : 'Simpan To-Do'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Shopping Modal */}
      <Modal open={shopModal} onClose={() => setShopModal(false)} title={editingShop ? (isEn ? 'Edit Shopping Item' : 'Ubah Barang Belanja') : (isEn ? 'Add Shopping Item' : 'Tambah Barang Belanja')}>
        <form onSubmit={saveShopItem} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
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
