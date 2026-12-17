import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  Moon,
  NotebookPen,
  Play,
  Plus,
  Repeat,
  Search,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { useLifeSync } from '../../context/LifeSyncContext';
import { ModuleId } from '../../types/lifesync';
import { NAV_ITEMS } from '../layout/Sidebar';
import { getNavLabel } from '../../utils/i18n';

export const CommandPalette: React.FC = () => {
  const {
    data,
    commandOpen,
    setCommandOpen,
    setActiveModule,
    setQuickCreate,
    setWeeklyReviewOpen,
    startFocusTimer,
    updateData,
    resolvedTheme,
    resolvedLanguage,
  } = useLifeSync();

  const isEn = resolvedLanguage === 'en';
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandOpen]);

  useEffect(() => {
    if (!commandOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCommandOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandOpen, setCommandOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const quickGroup = isEn ? 'Quick Actions' : 'Aksi Cepat';
    const actions: { id: string; label: string; group: string; icon: React.ReactNode; onRun: () => void }[] = [
      {
        id: 'act-task',
        label: isEn ? 'Add New Task' : 'Tambah Tugas Baru',
        group: quickGroup,
        icon: <Plus className="w-4 h-4 text-[#746DF0] dark:text-[#9C96FB]" />,
        onRun: () => {
          setActiveModule('tasks');
          setQuickCreate('task');
        },
      },
      {
        id: 'act-tx',
        label: isEn ? 'Record Income / Expense' : 'Catat Pemasukan / Pengeluaran',
        group: quickGroup,
        icon: <Wallet className="w-4 h-4 text-[#0D9D8E] dark:text-[#6DE2D5]" />,
        onRun: () => {
          setActiveModule('finance');
          setQuickCreate('transaction');
        },
      },
      {
        id: 'act-note',
        label: isEn ? 'Write Note or Daily Journal' : 'Tulis Catatan atau Jurnal Harian',
        group: quickGroup,
        icon: <NotebookPen className="w-4 h-4 text-[#764F12] dark:text-[#DFBC7A]" />,
        onRun: () => {
          setActiveModule('notes');
          setQuickCreate('note');
        },
      },
      {
        id: 'act-review',
        label: isEn ? 'Start Weekly Review (4 Steps)' : 'Mulai Review Mingguan (4 Langkah)',
        group: quickGroup,
        icon: <ClipboardCheck className="w-4 h-4 text-[#746DF0] dark:text-[#9C96FB]" />,
        onRun: () => setWeeklyReviewOpen(true),
      },
      {
        id: 'act-focus',
        label: isEn ? 'Start Focus Timer (25 min)' : 'Mulai Timer Fokus (25 menit)',
        group: quickGroup,
        icon: <Play className="w-4 h-4 text-[#274D7A] dark:text-[#8BB5E6]" />,
        onRun: () => {
          startFocusTimer({ minutes: 25, mode: 'focus', label: isEn ? '25m Focus Session' : 'Sesi Fokus 25m' });
          setActiveModule('tasks');
        },
      },
      {
        id: 'act-theme',
        label:
          resolvedTheme === 'dark'
            ? isEn
              ? 'Switch to Light Mode'
              : 'Beralih ke Mode Terang'
            : isEn
            ? 'Switch to Dark Mode'
            : 'Beralih ke Mode Gelap',
        group: quickGroup,
        icon: resolvedTheme === 'dark' ? <Sun className="w-4 h-4 text-[#DFB570]" /> : <Moon className="w-4 h-4 text-[#326094]" />,
        onRun: () => {
          updateData((prev) => ({
            ...prev,
            settings: { ...prev.settings, theme: resolvedTheme === 'dark' ? 'light' : 'dark' },
          }));
        },
      },
    ];

    const navMatches = NAV_ITEMS.map((item) => ({
      id: `nav-${item.id}`,
      label: `${isEn ? 'Open' : 'Buka'} ${getNavLabel(item.id, resolvedLanguage).label}`,
      group: isEn ? 'Navigation' : 'Navigasi',
      icon: <ArrowRight className="w-4 h-4 text-[#7C82A6] dark:text-[#858CB2]" />,
      onRun: () => setActiveModule(item.id as ModuleId),
    }));

    const dataMatches: typeof actions = [];
    if (q) {
      data.tasks
        .filter((t) => t.title.toLowerCase().includes(q) || t.project.toLowerCase().includes(q))
        .slice(0, 5)
        .forEach((t) =>
          dataMatches.push({
            id: `tk-${t.id}`,
            label: t.title,
            group: isEn ? 'Tasks' : 'Tugas',
            icon: <CheckSquare className="w-4 h-4 text-[#746DF0] dark:text-[#9C96FB]" />,
            onRun: () => setActiveModule('tasks'),
          })
        );
      data.notes
        .filter((n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((n) =>
          dataMatches.push({
            id: `nt-${n.id}`,
            label: n.title,
            group: isEn ? 'Journal & Notes' : 'Jurnal & Catatan',
            icon: <NotebookPen className="w-4 h-4 text-[#764F12] dark:text-[#DFBC7A]" />,
            onRun: () => setActiveModule('notes'),
          })
        );
      data.goals
        .filter((g) => g.title.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((g) =>
          dataMatches.push({
            id: `gl-${g.id}`,
            label: `${g.title} (${g.progress}%)`,
            group: isEn ? 'Goals' : 'Tujuan',
            icon: <Target className="w-4 h-4 text-[#9B611B] dark:text-[#DFB570]" />,
            onRun: () => setActiveModule('goals'),
          })
        );
      data.habits
        .filter((h) => h.name.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((h) =>
          dataMatches.push({
            id: `hb-${h.id}`,
            label: h.name,
            group: isEn ? 'Habits' : 'Kebiasaan',
            icon: <Repeat className="w-4 h-4 text-[#17595A] dark:text-[#78C7C7]" />,
            onRun: () => setActiveModule('habits'),
          })
        );
      data.events
        .filter((ev) => ev.title.toLowerCase().includes(q))
        .slice(0, 4)
        .forEach((ev) =>
          dataMatches.push({
            id: `ev-${ev.id}`,
            label: `${ev.title} (${ev.date})`,
            group: isEn ? 'Calendar' : 'Kalender',
            icon: <CalendarDays className="w-4 h-4 text-[#326094] dark:text-[#8BB5E6]" />,
            onRun: () => setActiveModule('calendar'),
          })
        );
    }

    const combined = [...dataMatches, ...actions, ...navMatches];
    if (!q) return [...actions, ...navMatches].slice(0, 10);
    return combined.filter((item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)).slice(0, 12);
  }, [query, data, resolvedTheme, resolvedLanguage, isEn, setActiveModule, setQuickCreate, setWeeklyReviewOpen, startFocusTimer, updateData]);

  if (!commandOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-start justify-center pt-[12vh] px-4 bg-[#14162D]/45 backdrop-blur-[4px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setCommandOpen(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Command Palette' : 'Pencarian Cepat'}
    >
      <div className="w-full max-w-xl paper-card overflow-hidden shadow-2xl">
        <div className="flex items-center gap-3 px-5 sm:px-6 py-4 border-b border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF] dark:bg-[#1D223B]">
          <Search className="w-4 h-4 text-[#14162D] dark:text-[#F0F2FF] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEn
                ? 'Type a command or search tasks, notes, goals...'
                : 'Ketik perintah atau cari tugas, catatan, tujuan...'
            }
            className="flex-1 bg-transparent text-sm text-[#14162D] dark:text-[#F0F2FF] placeholder-[#7C82A6] outline-none"
          />
          <kbd className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-white dark:bg-[#161A2E] border border-[#DCE1F7] dark:border-[#293052] text-[#7C82A6] dark:text-[#858CB2]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#DCE1F7] dark:divide-[#293052]">
          {results.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
              {isEn
                ? `No commands or items found for "${query}"`
                : `Tidak ditemukan perintah atau data untuk "${query}"`}
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.onRun();
                  setCommandOpen(false);
                }}
                className="w-full flex items-center justify-between gap-3 px-5 sm:px-6 py-3.5 text-left hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.icon}
                  <span className="text-sm font-medium text-[#14162D] dark:text-[#F0F2FF] truncate">
                    {item.label}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#7C82A6] dark:text-[#858CB2] shrink-0">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
