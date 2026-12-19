import React, { useMemo, useState } from 'react';
import { BellRing, Cake, CalendarDays, CalendarHeart, ChevronLeft, ChevronRight, Edit2, Plus, Trash2 } from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import { ReminderFields } from '../components/ui/ReminderFields';
import { CalendarEvent, ImportantDate, ReminderConfig } from '../types/lifesync';
import {
  addDaysISO,
  createTrashItem,
  formatDate,
  generateId,
  getTodayISO,
  partitionActivities,
  syncActivityTitles,
} from '../utils/storage';
import { translateStoredCategory } from '../utils/activitySync';
import {
  createDefaultReminder,
  doesReminderOccurOnDate,
  formatReminderSummary,
  normalizeReminderForSave,
} from '../utils/reminders';

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const HOURS = Array.from({ length: 17 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`);

export const CalendarModule: React.FC = () => {
  const { data, updateData, showToast, requestConfirm, setActiveModule, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const MONTH_NAMES = isEn ? MONTH_NAMES_EN : MONTH_NAMES_ID;
  const today = getTodayISO();
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [cursorDate, setCursorDate] = useState<string>(today);
  const [showTaskDeadlines, setShowTaskDeadlines] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [form, setForm] = useState({
    title: '',
    date: today,
    startTime: '09:00',
    endTime: '10:00',
    description: '',
    category: 'Umum',
  });
  const [eventReminder, setEventReminder] = useState<ReminderConfig>(() =>
    createDefaultReminder(today, '09:00', 'once', false)
  );
  const [formError, setFormError] = useState('');

  const [impModal, setImpModal] = useState(false);
  const [editingImp, setEditingImp] = useState<ImportantDate | null>(null);
  const [impForm, setImpForm] = useState({ title: '', date: today, recurringYearly: true, note: '' });
  const [impReminder, setImpReminder] = useState<ReminderConfig>(() =>
    createDefaultReminder(today, '09:00', 'yearly', false)
  );

  const [inlineHour, setInlineHour] = useState<string | null>(null);
  const [inlineEventTitle, setInlineEventTitle] = useState('');

  const saveInlineTimeBlock = (hr: string) => {
    const title = inlineEventTitle.trim();
    setInlineHour(null);
    setInlineEventTitle('');
    if (!title) return;
    const hrNum = Number(hr.slice(0, 2));
    const endTime = `${String(Math.min(23, hrNum + 1)).padStart(2, '0')}:00`;
    const now = new Date().toISOString();
    const newEv: CalendarEvent = {
      id: generateId(),
      title,
      date: cursorDate,
      startTime: hr,
      endTime,
      description: '',
      category: 'Jadwal Harian',
      createdAt: now,
      updatedAt: now,
    };
    updateData(
      (prev) => ({ ...prev, events: [...prev.events, newEv] }),
      { module: 'calendar', action: 'Menambah acara kalender', title: `${hr} · ${title}`, refId: newEv.id, refType: 'event' }
    );
    showToast(isEn ? `Schedule ${hr}–${endTime} added.` : `Jadwal ${hr}–${endTime} ditambahkan.`);
  };

  const openCreateModal = (dateStr = selectedDate, startTime = '09:00') => {
    setEditingEvent(null);
    const hr = Number(startTime.slice(0, 2));
    const endHr = `${String(Math.min(23, hr + 1)).padStart(2, '0')}:00`;
    setForm({
      title: '',
      date: dateStr,
      startTime,
      endTime: endHr,
      description: '',
      category: 'Umum',
    });
    setEventReminder(createDefaultReminder(dateStr, startTime, 'once', false));
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      date: ev.date,
      startTime: ev.startTime,
      endTime: ev.endTime,
      description: ev.description,
      category: ev.category,
    });
    setEventReminder(
      ev.reminder
        ? { ...ev.reminder }
        : createDefaultReminder(ev.date, ev.startTime || '09:00', 'once', false)
    );
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError(isEn ? 'Event title is required.' : 'Judul acara wajib diisi.');
      return;
    }
    if (form.startTime && form.endTime && form.endTime < form.startTime) {
      setFormError(isEn ? 'End time cannot be earlier than start time.' : 'Waktu selesai tidak boleh lebih awal dari waktu mulai.');
      return;
    }
    const now = new Date().toISOString();
    const normalizedReminder = normalizeReminderForSave(
      eventReminder,
      form.date,
      form.startTime || '09:00'
    );
    if (editingEvent) {
      const nextTitle = form.title.trim();
      updateData(
        (prev) => ({
          ...prev,
          events: prev.events.map((ev) =>
            ev.id === editingEvent.id
              ? {
                  ...ev,
                  ...form,
                  title: nextTitle,
                  reminder: normalizedReminder,
                  updatedAt: now,
                }
              : ev
          ),
          tasks: editingEvent.sourceTaskId
            ? prev.tasks.map((t) =>
                t.id === editingEvent.sourceTaskId
                  ? { ...t, title: nextTitle, deadlineDate: form.date, deadlineTime: form.startTime, updatedAt: now }
                  : t
              )
            : prev.tasks,
          activities: syncActivityTitles(prev.activities, editingEvent.id, nextTitle, editingEvent.title, 'calendar'),
        }),
        { module: 'calendar', action: 'Memperbarui acara kalender', title: nextTitle, refId: editingEvent.id, refType: 'event' }
      );
      showToast(isEn ? 'Event updated.' : 'Acara diperbarui.');
    } else {
      const newEv: CalendarEvent = {
        id: generateId(),
        title: form.title.trim(),
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        description: form.description.trim(),
        category: form.category.trim() || 'Umum',
        reminder: normalizedReminder,
        createdAt: now,
        updatedAt: now,
      };
      updateData(
        (prev) => ({ ...prev, events: [...prev.events, newEv] }),
        { module: 'calendar', action: 'Menambah acara kalender', title: newEv.title, refId: newEv.id, refType: 'event' }
      );
      showToast(isEn ? 'Event added.' : 'Acara ditambahkan.');
    }
    setModalOpen(false);
  };

  const saveImportantDate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!impForm.title.trim() || !impForm.date) return;
    const normalizedImpReminder = normalizeReminderForSave(impReminder, impForm.date, '09:00');
    if (editingImp) {
      const nextImpTitle = impForm.title.trim();
      updateData(
        (prev) => ({
          ...prev,
          personal: {
            ...prev.personal,
            importantDates: prev.personal.importantDates.map((d) =>
              d.id === editingImp.id
                ? {
                    ...d,
                    title: nextImpTitle,
                    date: impForm.date,
                    recurringYearly: impForm.recurringYearly,
                    note: impForm.note.trim(),
                    reminder: normalizedImpReminder,
                  }
                : d
            ),
          },
          activities: syncActivityTitles(prev.activities, editingImp.id, nextImpTitle, editingImp.title, 'calendar'),
        }),
        { module: 'calendar', action: 'Memperbarui tanggal penting', title: nextImpTitle, refId: editingImp.id, refType: 'importantDate' }
      );
      showToast(isEn ? 'Important date updated.' : 'Tanggal penting diperbarui.');
    } else {
      const item: ImportantDate = {
        id: generateId(),
        title: impForm.title.trim(),
        date: impForm.date,
        recurringYearly: impForm.recurringYearly,
        note: impForm.note.trim(),
        reminder: normalizedImpReminder,
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({
          ...prev,
          personal: { ...prev.personal, importantDates: [...prev.personal.importantDates, item] },
        }),
        { module: 'calendar', action: 'Menambah tanggal penting', title: item.title, refId: item.id, refType: 'importantDate' }
      );
      showToast(isEn ? 'Important date added.' : 'Tanggal penting ditambahkan.');
    }
    setImpModal(false);
  };

  const [curYear, curMonth] = cursorDate.split('-').map(Number);

  const dayHeaders = isEn
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  const monthGridDays = useMemo(() => {
    const firstOfMonth = new Date(curYear, curMonth - 1, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(curYear, curMonth - 1, 1 - startOffset);
    const cells: { dateISO: string; inMonth: boolean; dayNum: number }[] = [];
    for (let i = 0; i < 42; i++) {
      const dt = new Date(gridStart);
      dt.setDate(gridStart.getDate() + i);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      cells.push({ dateISO: iso, inMonth: dt.getMonth() === curMonth - 1, dayNum: dt.getDate() });
    }
    return cells;
  }, [curYear, curMonth]);

  const weekDays = useMemo(() => {
    const [y, m, d] = cursorDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const offset = dt.getDay();
    const startISO = addDaysISO(cursorDate, -offset);
    return Array.from({ length: 7 }, (_, i) => addDaysISO(startISO, i));
  }, [cursorDate]);

  const navigate = (dir: -1 | 1) => {
    const next = addDaysISO(selectedDate, dir);
    setSelectedDate(next);
    setCursorDate(next);
  };

  const getItemsForDate = (dateISO: string) => {
    const events = data.events
      .filter(
        (e) =>
          e.date === dateISO ||
          (e.reminder?.enabled &&
            e.reminder.repeat !== 'once' &&
            doesReminderOccurOnDate(e.reminder, dateISO, e.date))
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const tasks = showTaskDeadlines ? data.tasks.filter((t) => t.deadlineDate === dateISO) : [];
    const important = data.personal.importantDates.filter((d) =>
      d.reminder?.enabled && d.reminder.repeat !== 'once'
        ? doesReminderOccurOnDate(d.reminder, dateISO, d.date)
        : d.recurringYearly
        ? d.date.slice(5) === dateISO.slice(5)
        : d.date === dateISO
    );
    const bday = data.settings.birthday || '';
    const isUserBirthday = Boolean(bday && /^\d{4}-\d{2}-\d{2}$/.test(bday) && bday.slice(5) === dateISO.slice(5));
    const birthYear = isUserBirthday ? Number(bday.slice(0, 4)) : 0;
    const viewYear = Number(dateISO.slice(0, 4));
    const turningAge = isUserBirthday && birthYear > 1900 && viewYear >= birthYear ? viewYear - birthYear : null;
    return { events, tasks, important, isUserBirthday, turningAge };
  };

  const selectedItems = getItemsForDate(selectedDate);
  const cursorDayItems = getItemsForDate(cursorDate);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <h2 className="font-display text-lg sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
              {isEn
                ? `${MONTH_NAMES[curMonth - 1]} ${Number(selectedDate.slice(8))}, ${curYear}`
                : `${Number(selectedDate.slice(8))} ${MONTH_NAMES[curMonth - 1]} ${curYear}`}
            </h2>
            <div className="flex sm:hidden items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="editorial-btn editorial-secondary w-8 h-8 p-0 cursor-pointer"
                aria-label={isEn ? 'Previous day' : 'Hari sebelumnya'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(today);
                  setCursorDate(today);
                }}
                className="editorial-btn editorial-secondary min-h-[32px] px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              >
                {isEn ? 'Today' : 'Hari Ini'}
              </button>
              <button
                type="button"
                onClick={() => navigate(1)}
                className="editorial-btn editorial-secondary w-8 h-8 p-0 cursor-pointer"
                aria-label={isEn ? 'Next day' : 'Hari berikutnya'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="editorial-btn editorial-secondary w-9 h-9 p-0 cursor-pointer"
              aria-label={isEn ? 'Previous day' : 'Hari sebelumnya'}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(today);
                setCursorDate(today);
              }}
              className="editorial-btn editorial-secondary min-h-[36px] px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              {isEn ? 'Today' : 'Hari Ini'}
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="editorial-btn editorial-secondary w-9 h-9 p-0 cursor-pointer"
              aria-label={isEn ? 'Next day' : 'Hari berikutnya'}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                const val = e.target.value || today;
                setSelectedDate(val);
                setCursorDate(val);
              }}
              className="editorial-input min-h-[36px] px-3 py-1 text-xs"
              aria-label={isEn ? 'Pick calendar date' : 'Pilih tanggal kalender'}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              const val = e.target.value || today;
              setSelectedDate(val);
              setCursorDate(val);
            }}
            className="sm:hidden editorial-input w-full min-h-[36px] px-2 py-1 text-[11px] min-w-0"
            aria-label={isEn ? 'Pick calendar date' : 'Pilih tanggal kalender'}
          />
          <DropdownSelect
            value={view}
            onChange={(val) => setView(val as 'month' | 'week' | 'day')}
            ariaLabel={isEn ? 'Calendar view mode' : 'Tampilan kalender'}
            className="w-full sm:w-auto min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1 text-xs font-semibold"
            options={[
              { value: 'month', label: isEn ? 'Month' : 'Bulan' },
              { value: 'week', label: isEn ? 'Week' : 'Minggu' },
              { value: 'day', label: isEn ? 'Daily' : 'Harian' },
            ]}
          />
          <button
            type="button"
            onClick={() => openCreateModal(selectedDate)}
            className="editorial-btn editorial-primary w-full sm:w-auto justify-center min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="sm:hidden">{isEn ? 'Event' : 'Acara'}</span>
            <span className="hidden sm:inline">{isEn ? 'New Event' : 'Acara Baru'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        <div className="lg:col-span-8 min-w-0 paper-card overflow-hidden">
          {view === 'month' && (
            <div>
            <div className="grid grid-cols-7 border-b border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF] dark:bg-[#1D223B]">
                {dayHeaders.map((dh) => (
                  <div key={dh} className="py-2 text-center text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#7C82A6] dark:text-[#858CB2]">
                    {dh}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-2 p-1.5 sm:p-3.5">
                {monthGridDays.map((cell) => {
                  const { events, tasks, important, isUserBirthday } = getItemsForDate(cell.dateISO);
                  const isToday = cell.dateISO === today;
                  const isSelected = cell.dateISO === selectedDate;
                  return (
                    <button
                      key={cell.dateISO}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedDate(cell.dateISO);
                        setCursorDate(cell.dateISO);
                      }}
                      className={`interactive-tile min-h-[48px] sm:min-h-[86px] min-w-0 p-1.5 sm:p-2 rounded-xl sm:rounded-2xl text-left flex flex-col justify-between cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[var(--accent-soft)] border-2 border-[var(--accent)] ring-2 ring-[var(--accent-border)] shadow-sm relative z-10'
                          : 'bg-[#F9FAFF] dark:bg-[#191E36] border border-[#DCE1F7] dark:border-[#293052] hover:border-[#BFC7EC] dark:hover:border-[#3B4470]'
                      } ${!cell.inMonth ? (isSelected ? 'opacity-90' : 'opacity-40') : ''}`}
                    >
                      <span
                        className={`w-5 h-5 sm:w-6 sm:h-6 text-[11px] sm:text-xs font-mono flex items-center justify-center rounded-md sm:rounded-lg tabular-nums ${
                          isToday
                            ? 'bg-[#E24A72] text-white font-bold shadow-xs'
                            : 'text-[#14162D] dark:text-[#F0F2FF] font-semibold'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {/* Mobile compact indicator dots */}
                      <div className="flex sm:hidden items-center gap-0.5 mt-1 min-h-[6px] pl-0.5">
                        {(isUserBirthday || important.length > 0) && <span className="w-1.5 h-1.5 rounded-full bg-[#E24A72]" />}
                        {events.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-[#3B9EE8]" />}
                        {tasks.length > 0 && <span className="w-1.5 h-1.5 rounded-full bg-[#E08724]" />}
                      </div>
                      {/* Desktop/tablet labels */}
                      <div className="hidden sm:block space-y-0.5 mt-1 w-full">
                        {isUserBirthday && (
                          <div className="text-[10px] truncate px-1.5 py-0.5 rounded-md bg-[#FFE6EE] dark:bg-[#311A28] text-[#B83259] dark:text-[#F69AB6] font-semibold">
                            {isEn ? 'Birthday' : 'Ulang Tahun'}
                          </div>
                        )}
                        {important.slice(0, 1).map((imp) => (
                          <div key={imp.id} className="text-[10px] truncate px-1.5 py-0.5 rounded-md bg-[#FFE6EE] dark:bg-[#311A28] text-[#B83259] dark:text-[#F69AB6] font-semibold">
                            {imp.title}
                          </div>
                        ))}
                        {events.slice(0, 2).map((ev) => (
                          <div key={ev.id} className="text-[10px] truncate px-1.5 py-0.5 rounded-md bg-[#DFECFE] dark:bg-[#192842] text-[#285B8E] dark:text-[#87BAFA] font-semibold">
                            {ev.title}
                          </div>
                        ))}
                        {tasks.slice(0, 1).map((tk) => (
                          <div key={tk.id} className="text-[10px] truncate px-1.5 py-0.5 rounded-md bg-[#FFF4DF] dark:bg-[#2E2414] text-[#7D4B16] dark:text-[#F2C179] font-medium">
                            {tk.title}
                          </div>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {view === 'week' && (
            <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
              {weekDays.map((dISO) => {
                const { events, tasks, important, isUserBirthday } = getItemsForDate(dISO);
                return (
                  <div
                    key={dISO}
                    onClick={() => {
                      setSelectedDate(dISO);
                      setCursorDate(dISO);
                    }}
                    className={`p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-5 cursor-pointer transition-all ${
                      selectedDate === dISO
                        ? 'bg-[var(--accent-soft)] ring-2 ring-inset ring-[var(--accent)] rounded-xl relative z-10'
                        : 'hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B]'
                    }`}
                  >
                    <div className="w-36 shrink-0">
                      <p className={`text-xs font-bold ${dISO === today ? 'text-[#E24A72] dark:text-[#F69AB6]' : 'text-[#14162D] dark:text-[#F0F2FF]'}`}>
                        {new Date(dISO + 'T00:00:00').toLocaleDateString(isEn ? 'en-US' : 'id-ID', { weekday: 'long' })}
                      </p>
                      <p className="text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2] tabular-nums">{formatDate(dISO, data.settings.dateFormat, resolvedLanguage)}</p>
                    </div>
                    <div className="flex-1 space-y-1 text-xs">
                      {!isUserBirthday && events.length === 0 && tasks.length === 0 && important.length === 0 ? (
                        <span className="text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Empty' : 'Kosong'}</span>
                      ) : (
                        <>
                          {isUserBirthday && (
                            <p className="text-[#B83259] dark:text-[#F69AB6] font-semibold">
                              {isEn ? `${data.settings.userName || 'Your'}'s Birthday` : `Ulang Tahun ${data.settings.userName || 'Anda'}`}
                            </p>
                          )}
                          {important.map((i) => <p key={i.id} className="text-[#B83259] dark:text-[#F69AB6] font-semibold">{i.title}</p>)}
                          {events.map((e) => (
                            <p key={e.id}>
                              <span className="font-mono font-semibold text-[#285B8E] dark:text-[#87BAFA] mr-2">{e.startTime}</span>
                              <span className="font-semibold text-[#14162D] dark:text-[#F0F2FF]">{e.title}</span>
                            </p>
                          ))}
                          {tasks.map((t) => <p key={t.id} className="text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Task' : 'Tugas'}: {t.title}</p>)}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Jadwal per Jam */}
          {view === 'day' && (
            <div className="p-4 sm:p-6 space-y-2.5">
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? `Schedule · ${formatDate(cursorDate, data.settings.dateFormat, resolvedLanguage)}` : `Jadwal ${formatDate(cursorDate, data.settings.dateFormat, resolvedLanguage)}`}
                </h3>
                <span className="text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Click hour to add' : 'Klik jam untuk tambah'}</span>
              </div>
              {(cursorDayItems.isUserBirthday || cursorDayItems.important.length > 0) && (
                <div className="space-y-1.5 pb-2">
                  {cursorDayItems.isUserBirthday && (
                    <div className="pastel-rose px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-bold text-[#B83259] dark:text-[#F8DCE6]">
                        <Cake className="w-3.5 h-3.5 shrink-0" />
                        {data.settings.userName
                          ? isEn
                            ? `${data.settings.userName}'s Birthday`
                            : `Ulang Tahun ${data.settings.userName}`
                          : isEn
                          ? 'Your Birthday'
                          : 'Hari Ulang Tahun'}
                        {cursorDayItems.turningAge ? ` (${cursorDayItems.turningAge})` : ''}
                      </span>
                      <span className="text-[11px] font-semibold text-[#B83259] dark:text-[#F69AB6]">
                        {isEn ? 'All day' : 'Sepanjang hari'}
                      </span>
                    </div>
                  )}
                  {cursorDayItems.important.map((imp) => (
                    <div key={imp.id} className="pastel-rose px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#B83259] dark:text-[#F8DCE6]">{imp.title}</span>
                      <span className="text-[11px] text-[#B83259] dark:text-[#F69AB6]">
                        {isEn ? 'Important' : 'Penting'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                {HOURS.map((hr) => {
                  const hrNum = hr.slice(0, 2);
                  const matchingEvents = cursorDayItems.events.filter(
                    (ev) => ev.startTime && ev.startTime.slice(0, 2) === hrNum
                  );
                  return (
                    <div key={hr} className="py-2 sm:py-2.5 flex items-start gap-3 sm:gap-4 group">
                      <span className="w-12 sm:w-14 font-mono text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2] tabular-nums pt-1 shrink-0">{hr}</span>
                      <div className="flex-1 space-y-1.5 min-h-[28px]">
                        {matchingEvents.length > 0 ? (
                          matchingEvents.map((ev) => (
                            <div key={ev.id} className="pastel-sky px-3 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-[#14162D] dark:text-[#DCE8FC]">{ev.title}</p>
                                <p className="text-[11px] font-mono text-[#285B8E] dark:text-[#87BAFA]">{ev.startTime} - {ev.endTime} · {translateStoredCategory(ev.category, resolvedLanguage)}</p>
                              </div>
                              <button type="button" onClick={() => openEditModal(ev)} className="editorial-btn btn-edit px-2.5 py-1 text-[11px] font-semibold cursor-pointer">{isEn ? 'Edit' : 'Ubah'}</button>
                            </div>
                          ))
                        ) : inlineHour === hr ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus
                              value={inlineEventTitle}
                              onChange={(e) => setInlineEventTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveInlineTimeBlock(hr);
                                if (e.key === 'Escape') {
                                  setInlineHour(null);
                                  setInlineEventTitle('');
                                }
                              }}
                              placeholder={isEn ? `Activity at ${hr} (Enter)...` : `Aktivitas pukul ${hr} (Enter)...`}
                              className="editorial-input flex-1 px-2.5 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => saveInlineTimeBlock(hr)}
                              className="editorial-btn editorial-primary px-3 py-1 text-xs font-semibold cursor-pointer"
                            >
                              {isEn ? 'Save' : 'Simpan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineHour(null);
                                openCreateModal(cursorDate, hr);
                              }}
                              className="text-[11px] text-[#7C82A6] hover:text-[#14162D] dark:text-[#858CB2] dark:hover:text-[#F0F2FF] cursor-pointer whitespace-nowrap"
                            >
                              {isEn ? 'Details' : 'Detail'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setInlineHour(hr);
                              setInlineEventTitle('');
                            }}
                            className="w-full text-left text-xs text-[#7C82A6]/70 sm:text-transparent sm:group-hover:text-[#7C82A6] dark:sm:group-hover:text-[#858CB2] py-1 px-2.5 rounded-xl hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B] cursor-pointer transition-colors"
                          >
                            {isEn ? '+ Add schedule' : '+ Tambah jadwal'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="px-4 sm:px-5 py-3 border-t border-[#DCE1F7] dark:border-[#293052] flex items-center justify-between text-xs text-[#7C82A6] dark:text-[#858CB2]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showTaskDeadlines}
                onChange={(e) => setShowTaskDeadlines(e.target.checked)}
                className="accent-[#746DF0] dark:accent-[#9C96FB]"
              />
              <span>{isEn ? 'Show task deadlines' : 'Tampilkan tenggat tugas'}</span>
            </label>
          </div>
        </div>

        {/* Selected Date Detail */}
        <div className="lg:col-span-4 min-w-0 card-calendar-vibrant p-5 sm:p-6 flex flex-col gap-4 sm:gap-5">
          <div className="flex items-center justify-between pb-3 sm:pb-3.5 border-b border-[#DCE1F7] dark:border-[#293052]">
            <div>
              <p className="text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'Agenda' : 'Agenda'}</p>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
                {formatDate(selectedDate, data.settings.dateFormat, resolvedLanguage)}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingImp(null);
                setImpForm({ title: '', date: selectedDate, recurringYearly: true, note: '' });
                setImpReminder(createDefaultReminder(selectedDate, '09:00', 'yearly', false));
                setImpModal(true);
              }}
              className="editorial-btn btn-expense-soft px-3 py-1.5 text-xs font-semibold cursor-pointer"
              title={isEn ? 'Add Important Date' : 'Tambah Tanggal Penting'}
            >
              <CalendarHeart className="w-3.5 h-3.5" />
              <span>{isEn ? 'Important' : 'Penting'}</span>
            </button>
          </div>

          {!selectedItems.isUserBirthday &&
          selectedItems.events.length === 0 &&
          selectedItems.tasks.length === 0 &&
          selectedItems.important.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
              <CalendarDays className="w-6 h-6 mx-auto mb-2 opacity-60" />
              <p>{isEn ? 'No schedule on this date yet.' : 'Belum ada jadwal pada tanggal ini.'}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedItems.isUserBirthday && (
                <div className="pastel-rose p-4 flex items-center justify-between gap-2.5">
                  <div>
                    <p className="text-[11px] font-bold text-[#B83259] dark:text-[#F69AB6]">
                      {isEn ? 'Profile Birthday' : 'Ulang Tahun Profil'}
                    </p>
                    <p className="text-sm font-bold text-[#14162D] dark:text-[#F8DCE6]">
                      {data.settings.userName
                        ? isEn
                          ? `${data.settings.userName}'s Birthday`
                          : `Ulang Tahun ${data.settings.userName}`
                        : isEn
                        ? 'Birthday'
                        : 'Hari Ulang Tahun'}
                    </p>
                    {selectedItems.turningAge !== null && (
                      <p className="text-xs text-[#B83259] dark:text-[#E9A6BA] mt-0.5">
                        {isEn ? `Turning ${selectedItems.turningAge}` : `Usia ke-${selectedItems.turningAge}`}
                      </p>
                    )}
                  </div>
                  <Cake className="w-4 h-4 text-[#B83259] dark:text-[#F69AB6] shrink-0" />
                </div>
              )}
              {selectedItems.important.map((imp) => (
                <div key={imp.id} className="pastel-rose p-4 flex items-center justify-between gap-2.5">
                  <div>
                    <p className="text-[11px] font-bold text-[#B83259] dark:text-[#F69AB6]">{isEn ? 'Important Date' : 'Tanggal Penting'}</p>
                    <p className="text-sm font-bold text-[#14162D] dark:text-[#F8DCE6]">{imp.title}</p>
                    {imp.note && <p className="text-xs text-[#4B5174] dark:text-[#E9A6BA]">{imp.note}</p>}
                    {imp.reminder?.enabled && (
                      <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B83259] dark:text-[#F69AB6] mt-1">
                        <BellRing className="w-3 h-3 shrink-0" />
                        <span>{formatReminderSummary(imp.reminder, resolvedLanguage)}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingImp(imp);
                        setImpForm({
                          title: imp.title,
                          date: imp.date,
                          recurringYearly: imp.recurringYearly,
                          note: imp.note || '',
                        });
                        setImpReminder(
                          imp.reminder
                            ? { ...imp.reminder }
                            : createDefaultReminder(imp.date, '09:00', imp.recurringYearly ? 'yearly' : 'once', false)
                        );
                        setImpModal(true);
                      }}
                      className="btn-edit-icon w-7 h-7 cursor-pointer"
                      aria-label={isEn ? 'Edit important date' : 'Ubah tanggal penting'}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateData((prev) => {
                          const { kept, removed } = partitionActivities(prev.activities, {
                            refIds: [imp.id],
                            module: 'calendar',
                            title: imp.title,
                          });
                          const trashItem = createTrashItem({
                            type: 'importantDate',
                            module: 'calendar',
                            title: imp.title,
                            subtitle: `${isEn ? 'Important Date' : 'Tanggal Penting'} · ${formatDate(imp.date, data.settings.dateFormat, resolvedLanguage)}`,
                            payload: imp,
                            related: { activities: removed },
                          });
                          return {
                            ...prev,
                            personal: {
                              ...prev.personal,
                              importantDates: prev.personal.importantDates.filter((x) => x.id !== imp.id),
                            },
                            activities: kept,
                            trash: [trashItem, ...(prev.trash || [])],
                          };
                        });
                      }}
                      className="btn-danger-ghost w-7 h-7 cursor-pointer"
                      aria-label={isEn ? 'Delete' : 'Hapus'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {selectedItems.events.map((ev) => (
                <div key={ev.id} className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#14162D] dark:text-[#F0F2FF]">{ev.title}</p>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => openEditModal(ev)} className="btn-edit-icon w-7 h-7 cursor-pointer" aria-label={isEn ? 'Edit' : 'Ubah'}>
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: isEn ? 'Delete Event' : 'Hapus Acara',
                            message: isEn ? `Delete "${ev.title}"?` : `Hapus "${ev.title}"?`,
                            onConfirm: () => {
                              updateData((prev) => {
                                const { kept, removed } = partitionActivities(prev.activities, {
                                  refIds: [ev.id],
                                  module: 'calendar',
                                  title: ev.title,
                                });
                                const trashItem = createTrashItem({
                                  type: 'event',
                                  module: 'calendar',
                                  title: ev.title,
                                  subtitle: `${isEn ? 'Event' : 'Acara'} · ${formatDate(ev.date, data.settings.dateFormat, resolvedLanguage)}`,
                                  payload: ev,
                                  related: { activities: removed },
                                });
                                return {
                                  ...prev,
                                  events: prev.events.filter((x) => x.id !== ev.id),
                                  activities: kept,
                                  trash: [trashItem, ...(prev.trash || [])],
                                };
                              });
                            },
                          })
                        }
                        className="btn-danger-ghost w-7 h-7 cursor-pointer"
                        aria-label={isEn ? 'Delete' : 'Hapus'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] font-mono">{ev.startTime} - {ev.endTime} · {translateStoredCategory(ev.category, resolvedLanguage)}</p>
                  {ev.reminder?.enabled && (
                    <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#746DF0] dark:text-[#9C96FB]">
                      <BellRing className="w-3 h-3 shrink-0" />
                      <span>{formatReminderSummary(ev.reminder, resolvedLanguage)}</span>
                    </p>
                  )}
                  {ev.description && <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">{ev.description}</p>}
                </div>
              ))}
              {selectedItems.tasks.map((tk) => (
                <div key={tk.id} className="pastel-amber p-4 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#9C5C1A] dark:text-[#F2C179]">{isEn ? 'Task Deadline' : 'Tenggat Tugas'}</p>
                    <p className="text-sm font-bold text-[#14162D] dark:text-[#FDF1CB] truncate">{tk.title}</p>
                  </div>
                  <button type="button" onClick={() => setActiveModule('tasks')} className="text-xs font-bold text-[#14162D] dark:text-[#FDF1CB] hover:underline cursor-pointer">
                    {isEn ? 'Open' : 'Buka'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Event Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingEvent ? (isEn ? 'Edit Event' : 'Ubah Acara') : isEn ? 'Add Event / Schedule' : 'Tambah Acara / Jadwal'}>
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 rounded-xl">{formError}</p>}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Event Title *' : 'Judul Acara *'}</label>
            <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="editorial-input w-full px-3.5 py-2 text-sm" required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Date' : 'Tanggal'}</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setForm({ ...form, date: nextDate });
                  if (!eventReminder.date || eventReminder.date === form.date) {
                    setEventReminder((r) => ({ ...r, date: nextDate }));
                  }
                }}
                className="editorial-input w-full px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Start' : 'Mulai'}</label>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => {
                  const nextTime = e.target.value;
                  setForm({ ...form, startTime: nextTime });
                  if (!eventReminder.time || eventReminder.time === form.startTime) {
                    setEventReminder((r) => ({ ...r, time: nextTime }));
                  }
                }}
                className="editorial-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'End' : 'Selesai'}</label>
              <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="editorial-input w-full px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Category' : 'Kategori'}</label>
            <input type="text" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="editorial-input w-full px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Notes' : 'Catatan'}</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="editorial-input w-full px-3.5 py-2 text-sm" />
          </div>
          <ReminderFields
            value={eventReminder}
            onChange={setEventReminder}
            lang={resolvedLanguage}
            fallbackDate={form.date}
            fallbackTime={form.startTime || '09:00'}
          />
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer">{isEn ? 'Save' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>

      {/* Important Date Modal */}
      <Modal open={impModal} onClose={() => setImpModal(false)} title={editingImp ? (isEn ? 'Edit Important Date' : 'Ubah Tanggal Penting') : isEn ? 'Add Important Date' : 'Tambah Tanggal Penting'}>
        <form onSubmit={saveImportantDate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Event / Moment Name *' : 'Nama Momen / Tanggal Penting *'}</label>
            <input type="text" value={impForm.title} onChange={(e) => setImpForm({ ...impForm, title: e.target.value })} placeholder={isEn ? 'e.g. Anniversary / Tax Renewal' : 'Contoh: Ulang Tahun / Perpanjangan Pajak'} className="editorial-input w-full px-3.5 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Date *' : 'Tanggal *'}</label>
            <input
              type="date"
              value={impForm.date}
              onChange={(e) => {
                const nextDate = e.target.value;
                setImpForm({ ...impForm, date: nextDate });
                if (!impReminder.date || impReminder.date === impForm.date) {
                  setImpReminder((r) => ({ ...r, date: nextDate }));
                }
              }}
              className="editorial-input w-full px-3.5 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">{isEn ? 'Notes (Optional)' : 'Catatan (Opsional)'}</label>
            <input type="text" value={impForm.note} onChange={(e) => setImpForm({ ...impForm, note: e.target.value })} className="editorial-input w-full px-3.5 py-2 text-sm" />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#14162D] dark:text-[#F0F2FF] cursor-pointer">
            <input type="checkbox" checked={impForm.recurringYearly} onChange={(e) => setImpForm({ ...impForm, recurringYearly: e.target.checked })} className="accent-[#746DF0] dark:accent-[#9C96FB]" />
            <span>{isEn ? 'Repeats every year' : 'Berulang setiap tahun'}</span>
          </label>
          <ReminderFields
            value={impReminder}
            onChange={setImpReminder}
            lang={resolvedLanguage}
            fallbackDate={impForm.date}
            fallbackTime="09:00"
          />
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setImpModal(false)} className="editorial-btn editorial-secondary min-h-[40px] px-4 py-2 text-sm font-semibold cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn editorial-primary min-h-[40px] px-5 py-2 text-sm font-semibold cursor-pointer">{isEn ? 'Save' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
