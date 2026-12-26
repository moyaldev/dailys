import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Edit2,
  ExternalLink,
  GripVertical,
  Heart,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import { ReminderFields } from '../components/ui/ReminderFields';
import { AttachmentListPreview, AttachmentManager } from '../components/ui/AttachmentManager';
import { AttachmentItem, BookmarkItem, NoteItem, ParaType, ReminderConfig, WellnessEntry } from '../types/lifesync';
import { createTrashItem, formatDate, generateId, getCurrentMonthISO, getTodayISO, isValidSafeUrl, partitionActivities, syncActivityTitles } from '../utils/storage';
import { translateStoredCategory } from '../utils/activitySync';
import { createDefaultReminder, normalizeReminderForSave } from '../utils/reminders';

const CHECKLIST_LINE_RE = /^(\s*[-*]\s*)\[([ xX])\](?:\s?(.*))?$/;

interface ParsedChecklistItem {
  lineIndex: number;
  prefix: string;
  done: boolean;
  text: string;
  rawLine: string;
}

function splitLines(content: string): string[] {
  return content.split(/\r?\n/);
}

function parseChecklistItems(content: string): {
  items: ParsedChecklistItem[];
  otherLines: string[];
} {
  const lines = splitLines(content);
  const items: ParsedChecklistItem[] = [];
  const otherLines: string[] = [];
  lines.forEach((line, lineIndex) => {
    const match = line.match(CHECKLIST_LINE_RE);
    if (match) {
      items.push({
        lineIndex,
        prefix: match[1],
        done: match[2].toLowerCase() === 'x',
        text: match[3] || '',
        rawLine: line,
      });
    } else if (line.trim()) {
      otherLines.push(line);
    }
  });
  return { items, otherLines };
}

function toggleChecklistLine(content: string, lineIndex: number): string {
  const lines = splitLines(content);
  const target = lines[lineIndex];
  if (target === undefined) return content;
  const match = target.match(CHECKLIST_LINE_RE);
  if (!match) return content;
  const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x';
  lines[lineIndex] = `${match[1]}[${nextMark}]${match[3] ? ` ${match[3]}` : ''}`;
  return lines.join('\n');
}

function removeChecklistLine(content: string, lineIndex: number): string {
  const lines = splitLines(content);
  if (lineIndex < 0 || lineIndex >= lines.length) return content;
  lines.splice(lineIndex, 1);
  return lines.join('\n');
}

function reorderChecklistLines(content: string, fromItemIdx: number, toItemIdx: number): string {
  if (fromItemIdx === toItemIdx) return content;
  const lines = splitLines(content);
  const itemLineIndices: number[] = [];
  lines.forEach((line, idx) => {
    if (CHECKLIST_LINE_RE.test(line)) itemLineIndices.push(idx);
  });
  if (itemLineIndices.length < 2) return content;
  const safeFrom = Math.max(0, Math.min(itemLineIndices.length - 1, fromItemIdx));
  const safeTo = Math.max(0, Math.min(itemLineIndices.length - 1, toItemIdx));
  if (safeFrom === safeTo) return content;
  const checklistLines = itemLineIndices.map((idx) => lines[idx]);
  const [moved] = checklistLines.splice(safeFrom, 1);
  checklistLines.splice(safeTo, 0, moved);
  itemLineIndices.forEach((lineIdx, i) => {
    lines[lineIdx] = checklistLines[i];
  });
  return lines.join('\n');
}

interface DraggableNoteChecklistProps {
  items: ParsedChecklistItem[];
  onToggle: (lineIndex: number) => void;
  onReorder: (fromItemIdx: number, toItemIdx: number) => void;
  onRemove?: (lineIndex: number) => void;
  isEn: boolean;
  compact?: boolean;
}

const DraggableNoteChecklist: React.FC<DraggableNoteChecklistProps> = ({
  items,
  onToggle,
  onReorder,
  onRemove,
  isEn,
  compact = false,
}) => {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dragFromRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const touchStateRef = useRef<{
    pointerId: number;
    startIdx: number;
    startX: number;
    startY: number;
    dragging: boolean;
    overIdx: number;
  } | null>(null);

  const [htmlDragIdx, setHtmlDragIdx] = useState<number | null>(null);
  const [htmlOverIdx, setHtmlOverIdx] = useState<number | null>(null);
  const [touchDragState, setTouchDragState] = useState<{
    activeIdx: number;
    overIdx: number;
    offsetY: number;
  } | null>(null);

  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const itemsLengthRef = useRef(items.length);
  itemsLengthRef.current = items.length;
  rowRefs.current.length = items.length;

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    const computeOverIdx = (clientY: number, fallbackIdx: number) => {
      const count = itemsLengthRef.current;
      if (count <= 0) return fallbackIdx;
      for (let i = 0; i < count; i++) {
        const el = rowRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientY < rect.top + rect.height / 2) {
          return i;
        }
      }
      return count - 1;
    };

    const handleTouchMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const state = touchStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;

      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      if (!state.dragging) {
        if (Math.hypot(dx, dy) > 8) {
          clearHoldTimer();
          touchStateRef.current = null;
        }
        return;
      }

      e.preventDefault();
      const overIdx = computeOverIdx(e.clientY, state.startIdx);
      state.overIdx = overIdx;
      setTouchDragState({ activeIdx: state.startIdx, overIdx, offsetY: dy });
    };

    const handleTouchEnd = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const state = touchStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      clearHoldTimer();
      const { dragging, startIdx, overIdx } = state;
      touchStateRef.current = null;
      document.body.style.userSelect = '';
      setTouchDragState(null);
      if (dragging && startIdx !== overIdx) {
        onReorderRef.current(startIdx, overIdx);
      }
    };

    window.addEventListener('pointermove', handleTouchMove, { passive: false });
    window.addEventListener('pointerup', handleTouchEnd);
    window.addEventListener('pointercancel', handleTouchEnd);
    return () => {
      clearHoldTimer();
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handleTouchMove);
      window.removeEventListener('pointerup', handleTouchEnd);
      window.removeEventListener('pointercancel', handleTouchEnd);
    };
  }, []);

  const beginTouchHold = (e: React.PointerEvent, idx: number, holdMs: number) => {
    if (e.pointerType !== 'touch' || items.length <= 1) return;
    const target = e.target as HTMLElement;
    if (target.closest('button[data-checklist-action="true"]')) return;

    clearHoldTimer();
    const pointerId = e.pointerId;
    touchStateRef.current = {
      pointerId,
      startIdx: idx,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      overIdx: idx,
    };

    holdTimerRef.current = window.setTimeout(() => {
      const state = touchStateRef.current;
      if (!state || state.pointerId !== pointerId) return;
      state.dragging = true;
      document.body.style.userSelect = 'none';
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(18);
        } catch {
          // ignore unsupported vibrate
        }
      }
      setTouchDragState({ activeIdx: idx, overIdx: idx, offsetY: 0 });
    }, holdMs);
  };

  const canReorder = items.length > 1;

  return (
    <div
      className="space-y-1.5 relative"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {items.map((item, idx) => {
        const isTouchDragging = touchDragState?.activeIdx === idx;
        const isHtmlDragging = htmlDragIdx === idx;
        const isDragging = isTouchDragging || isHtmlDragging;
        const isDropTarget =
          (touchDragState !== null && touchDragState.overIdx === idx && !isTouchDragging) ||
          (htmlDragIdx !== null && htmlOverIdx === idx && !isHtmlDragging);

        return (
          <div
            key={`${item.lineIndex}-${idx}`}
            ref={(el) => {
              rowRefs.current[idx] = el;
            }}
            draggable={canReorder}
            onDragStart={(e) => {
              if (!canReorder) return;
              const target = e.target as HTMLElement | null;
              if (target?.closest('button[data-checklist-action="true"]')) {
                e.preventDefault();
                return;
              }
              dragFromRef.current = idx;
              setHtmlDragIdx(idx);
              setHtmlOverIdx(idx);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(idx));
            }}
            onDragOver={(e) => {
              if (!canReorder) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (htmlOverIdx !== idx) setHtmlOverIdx(idx);
            }}
            onDrop={(e) => {
              if (!canReorder) return;
              e.preventDefault();
              e.stopPropagation();
              const raw = e.dataTransfer.getData('text/plain');
              const parsed = raw !== '' ? Number(raw) : NaN;
              const fromIdx =
                dragFromRef.current !== null
                  ? dragFromRef.current
                  : Number.isInteger(parsed)
                  ? parsed
                  : null;
              dragFromRef.current = null;
              setHtmlDragIdx(null);
              setHtmlOverIdx(null);
              if (fromIdx !== null && fromIdx !== idx) {
                onReorderRef.current(fromIdx, idx);
              }
            }}
            onDragEnd={() => {
              dragFromRef.current = null;
              setHtmlDragIdx(null);
              setHtmlOverIdx(null);
            }}
            onPointerDown={(e) => beginTouchHold(e, idx, 200)}
            style={
              isTouchDragging
                ? { transform: `translateY(${touchDragState.offsetY}px) scale(1.02)` }
                : undefined
            }
            className={`flex items-center gap-1.5 sm:gap-2 rounded-xl border px-2 sm:px-2.5 ${compact ? 'py-1.5' : 'py-2'} text-xs transition-colors select-none ${
              isTouchDragging
                ? 'relative z-20 bg-white dark:bg-[#1E2340] border-[#746DF0] dark:border-[#9C96FB] shadow-lg ring-2 ring-[#746DF0]/40 touch-none cursor-grabbing'
                : isHtmlDragging
                ? 'opacity-45 border-[#746DF0] dark:border-[#9C96FB] bg-[#ECEAFF]/60 dark:bg-[#22244A]/60 cursor-grabbing'
                : isDropTarget
                ? 'bg-[#ECEAFF]/90 dark:bg-[#22244A]/90 border-[#746DF0] dark:border-[#9C96FB] border-dashed ring-1 ring-[#746DF0]/40'
                : `bg-[#F3F5FF]/85 dark:bg-[#1D223B]/85 border-[#DCE1F7] dark:border-[#293052] ${canReorder ? 'cursor-grab active:cursor-grabbing' : ''}`
            }`}
          >
            {canReorder && (
              <span
                onPointerDown={(e) => {
                  e.stopPropagation();
                  beginTouchHold(e, idx, 100);
                }}
                className="text-[#8E95BA] dark:text-[#7880AD] touch-none shrink-0 flex items-center"
                title={isEn ? 'Drag to reorder' : 'Seret untuk memindah'}
                aria-hidden="true"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </span>
            )}
            <button
              type="button"
              draggable={false}
              data-checklist-action="true"
              onClick={(e) => {
                e.stopPropagation();
                onToggle(item.lineIndex);
              }}
              className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                item.done
                  ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] border-transparent text-white'
                  : 'border-[#BFC7EC] dark:border-[#3B4470] bg-white dark:bg-[#161A2E]'
              }`}
              aria-label={
                item.done
                  ? isEn
                    ? 'Mark incomplete'
                    : 'Tandai belum selesai'
                  : isEn
                  ? 'Mark complete'
                  : 'Tandai selesai'
              }
            >
              {item.done && <Check className="w-2.5 h-2.5" />}
            </button>
            <span
              className={`flex-1 min-w-0 break-words leading-snug ${
                item.done
                  ? 'line-through text-[#7C82A6] dark:text-[#858CB2]'
                  : 'text-[#14162D] dark:text-[#F0F2FF]'
              }`}
            >
              {item.text || (isEn ? '(Empty item)' : '(Kosong)')}
            </span>
            {canReorder && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  draggable={false}
                  data-checklist-action="true"
                  disabled={idx === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onReorder(idx, idx - 1);
                  }}
                  className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[#4B5174] dark:text-[#BFC4E2] hover:text-[#746DF0] hover:bg-[#ECEAFF] dark:hover:bg-[#22244A] disabled:opacity-25 disabled:pointer-events-none cursor-pointer transition-colors"
                  title={isEn ? 'Move up' : 'Geser naik'}
                  aria-label={isEn ? 'Move item up' : 'Geser item naik'}
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  draggable={false}
                  data-checklist-action="true"
                  disabled={idx === items.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    onReorder(idx, idx + 1);
                  }}
                  className="w-6 h-6 rounded-lg inline-flex items-center justify-center text-[#4B5174] dark:text-[#BFC4E2] hover:text-[#746DF0] hover:bg-[#ECEAFF] dark:hover:bg-[#22244A] disabled:opacity-25 disabled:pointer-events-none cursor-pointer transition-colors"
                  title={isEn ? 'Move down' : 'Geser turun'}
                  aria-label={isEn ? 'Move item down' : 'Geser item turun'}
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {onRemove && (
              <button
                type="button"
                draggable={false}
                data-checklist-action="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(item.lineIndex);
                }}
                className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#7C82A6] hover:text-[#E24A72] hover:bg-[#FFEBF1] dark:hover:bg-[#311A28] cursor-pointer shrink-0 transition-colors"
                aria-label={isEn ? 'Remove item' : 'Hapus item'}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const NotesModule: React.FC = () => {
  const { data, updateData, showToast, requestConfirm, quickCreate, setQuickCreate, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const today = getTodayISO();

  const SECTION_LABELS: { id: ParaType; label: string }[] = [
    { id: 'projects', label: isEn ? 'Work & Projects' : 'Kerja & Proyek' },
    { id: 'areas', label: isEn ? 'Daily Life' : 'Sehari-hari' },
    { id: 'resources', label: isEn ? 'Learning & Ideas' : 'Belajar & Ide' },
    { id: 'archives', label: isEn ? 'Archived Notes' : 'Catatan Lama' },
  ];

  const SECTION_MAP: Record<ParaType, string> = {
    projects: isEn ? 'Work & Projects' : 'Kerja & Proyek',
    areas: isEn ? 'Daily Life' : 'Sehari-hari',
    resources: isEn ? 'Learning & Ideas' : 'Belajar & Ide',
    archives: isEn ? 'Archived Notes' : 'Catatan Lama',
  };

  const NOTE_TEMPLATES: {
    label: string;
    title: string;
    type: NoteItem['type'];
    paraType: ParaType;
    category: string;
    content: string;
  }[] = isEn
    ? [
        {
          label: 'Daily Reflection',
          title: 'Today Reflection',
          type: 'jurnal',
          paraType: 'areas',
          category: 'Jurnal Harian',
          content: '1. Best part of today:\n-\n\n2. Challenge faced:\n-\n\n3. Top focus for tomorrow:\n-',
        },
        {
          label: 'Meeting Notes',
          title: 'Meeting Summary: ',
          type: 'catatan',
          paraType: 'projects',
          category: 'Rapat',
          content: 'Attendees:\n-\n\nKey Decisions:\n-\n\nAction Items:\n- [ ] ',
        },
        {
          label: 'Reading Summary',
          title: 'Book / Article Notes: ',
          type: 'catatan',
          paraType: 'resources',
          category: 'Pembelajaran',
          content: 'Source / Author:\n\n3 Key Takeaways:\n1.\n2.\n3.\n\nHow to Apply:\n-',
        },
        {
          label: 'Project Plan',
          title: 'Project Plan: ',
          type: 'catatan',
          paraType: 'projects',
          category: 'Proyek',
          content: 'Final Goal:\n\nTarget Timeline:\n\nFirst Steps:\n- [ ] ',
        },
      ]
    : [
        {
          label: 'Refleksi Harian',
          title: 'Refleksi Hari Ini',
          type: 'jurnal',
          paraType: 'areas',
          category: 'Jurnal Harian',
          content: '1. Hal terbaik hari ini:\n-\n\n2. Tantangan yang dihadapi:\n-\n\n3. Satu fokus terpenting besok:\n-',
        },
        {
          label: 'Catatan Rapat',
          title: 'Ringkasan Rapat: ',
          type: 'catatan',
          paraType: 'projects',
          category: 'Rapat',
          content: 'Peserta:\n-\n\nKeputusan Utama:\n-\n\nTindak Lanjut:\n- [ ] ',
        },
        {
          label: 'Ringkasan Bacaan',
          title: 'Ringkasan Buku / Artikel: ',
          type: 'catatan',
          paraType: 'resources',
          category: 'Pembelajaran',
          content: 'Sumber / Penulis:\n\n3 Poin Inti:\n1.\n2.\n3.\n\nCara Menerapkan:\n-',
        },
        {
          label: 'Rencana Proyek',
          title: 'Rencana Proyek: ',
          type: 'catatan',
          paraType: 'projects',
          category: 'Proyek',
          content: 'Tujuan Akhir:\n\nTarget Waktu:\n\nLangkah Awal:\n- [ ] ',
        },
      ];

  const MOOD_OPTIONS: { val: 1 | 2 | 3 | 4 | 5; label: string; color: string; tileGlow: string }[] = [
    { val: 1, label: isEn ? 'Poor' : 'Buruk', color: 'bg-[#E24A72] text-white border-[#E24A72]', tileGlow: 'border-[#E24A72] bg-[#FFEBF1] dark:bg-[#311A28] ring-2 ring-[#E24A72]/25' },
    { val: 2, label: isEn ? 'Low' : 'Kurang', color: 'bg-[#E08724] text-white border-[#E08724]', tileGlow: 'border-[#E08724] bg-[#FFF4DF] dark:bg-[#2E2414] ring-2 ring-[#E08724]/25' },
    { val: 3, label: isEn ? 'Okay' : 'Biasa', color: 'bg-[#7C82A6] text-white border-[#7C82A6]', tileGlow: 'border-[#7C82A6] bg-[#F3F5FF] dark:bg-[#222845] ring-2 ring-[#7C82A6]/25' },
    { val: 4, label: isEn ? 'Good' : 'Baik', color: 'bg-[#4FB4D6] text-white border-[#4FB4D6]', tileGlow: 'border-[#4FB4D6] bg-[#E8F8FD] dark:bg-[#172C3D] ring-2 ring-[#4FB4D6]/25' },
    { val: 5, label: isEn ? 'Great' : 'Sangat Baik', color: 'bg-gradient-to-r from-[#746DF0] to-[#4FB4D6] text-white border-[#746DF0]', tileGlow: 'border-[#746DF0] bg-[#ECEAFF] dark:bg-[#22244A] ring-2 ring-[#746DF0]/25' },
  ];

  const renderMoodFace = (val: 1 | 2 | 3 | 4 | 5) => {
    const faceFill =
      val === 1 ? '#FB7185' : val === 2 ? '#FBBF24' : val === 3 ? '#FCD34D' : val === 4 ? '#38BDF8' : '#818CF8';
    return (
      <svg viewBox="0 0 36 36" className="w-8 h-8 mx-auto" aria-hidden="true">
        <circle cx="18" cy="18" r="16" fill={faceFill} />
        <circle cx="12.5" cy="14.5" r="2" fill="#14162D" />
        <circle cx="23.5" cy="14.5" r="2" fill="#14162D" />
        {val === 1 && <path d="M12 24.5 Q18 19.5 24 24.5" fill="none" stroke="#14162D" strokeWidth="2.2" strokeLinecap="round" />}
        {val === 2 && <path d="M12.5 23.5 Q18 20.5 23.5 23.5" fill="none" stroke="#14162D" strokeWidth="2.2" strokeLinecap="round" />}
        {val === 3 && <line x1="12.5" y1="22.5" x2="23.5" y2="22.5" stroke="#14162D" strokeWidth="2.2" strokeLinecap="round" />}
        {val === 4 && <path d="M12 21 Q18 26 24 21" fill="none" stroke="#14162D" strokeWidth="2.2" strokeLinecap="round" />}
        {val === 5 && <path d="M11.5 20 Q18 27.5 24.5 20 Z" fill="#14162D" />}
      </svg>
    );
  };

  const [tab, setTab] = useState<'notes' | 'mood' | 'bookmarks'>('notes');
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'semua' | 'catatan' | 'jurnal' | 'favorit' | 'disematkan'>('semua');
  const [filterSection, setFilterSection] = useState<'semua' | ParaType>('semua');
  const [selectedCategory, setSelectedCategory] = useState('semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [newTodoText, setNewTodoText] = useState('');
  const [form, setForm] = useState({
    title: '',
    content: '',
    type: 'catatan' as NoteItem['type'],
    paraType: 'resources' as ParaType,
    category: 'Umum',
    tagsText: '',
    date: today,
    favorite: false,
    pinned: false,
  });
  const [noteReminder, setNoteReminder] = useState<ReminderConfig>(() =>
    createDefaultReminder(today, '09:00', 'once', false)
  );
  const [noteAttachments, setNoteAttachments] = useState<AttachmentItem[]>([]);
  const [formError, setFormError] = useState('');

  const [moodDate, setMoodDate] = useState(today);
  const existingWellness = data.wellness.find((w) => w.date === moodDate);
  const [moodForm, setMoodForm] = useState<{
    mood: 1 | 2 | 3 | 4 | 5;
    gratitudeText: string;
    reflection: string;
  }>({
    mood: existingWellness?.mood ?? 4,
    gratitudeText: existingWellness?.gratitude.join('\n') ?? '',
    reflection: existingWellness?.reflection ?? '',
  });

  useEffect(() => {
    const found = data.wellness.find((w) => w.date === moodDate);
    setMoodForm({
      mood: found?.mood ?? 4,
      gratitudeText: found?.gratitude.join('\n') ?? '',
      reflection: found?.reflection ?? '',
    });
  }, [moodDate, data.wellness]);

  const [bmModal, setBmModal] = useState(false);
  const [editingBm, setEditingBm] = useState<BookmarkItem | null>(null);
  const [bmForm, setBmForm] = useState({ title: '', url: '', category: 'Referensi', description: '' });
  const [bmError, setBmError] = useState('');

  useEffect(() => {
    if (quickCreate === 'note') {
      setTab('notes');
      openCreate();
      setQuickCreate(null);
    }
  }, [quickCreate, setQuickCreate]);

  const openCreate = (defaultType: NoteItem['type'] = 'catatan') => {
    setEditingNote(null);
    setNewTodoText('');
    setForm({
      title: '',
      content: '',
      type: defaultType,
      paraType: defaultType === 'jurnal' ? 'areas' : 'resources',
      category: defaultType === 'jurnal' ? 'Jurnal Harian' : 'Umum',
      tagsText: '',
      date: today,
      favorite: false,
      pinned: false,
    });
    setNoteReminder(createDefaultReminder(today, '09:00', 'once', false));
    setNoteAttachments([]);
    setFormError('');
    setModalOpen(true);
  };

  const applyTemplate = (tpl: (typeof NOTE_TEMPLATES)[number]) => {
    setForm((prev) => ({
      ...prev,
      title: tpl.title,
      content: tpl.content,
      type: tpl.type,
      paraType: tpl.paraType,
      category: tpl.category,
    }));
  };

  const openEdit = (note: NoteItem) => {
    setEditingNote(note);
    setNewTodoText('');
    setForm({
      title: note.title,
      content: note.content,
      type: note.type,
      paraType: note.paraType || 'resources',
      category: note.category,
      tagsText: note.tags.join(', '),
      date: note.date,
      favorite: note.favorite,
      pinned: Boolean(note.pinned),
    });
    setNoteReminder(
      note.reminder
        ? { ...note.reminder }
        : createDefaultReminder(note.date || today, '09:00', 'once', false)
    );
    setNoteAttachments(note.attachments ? [...note.attachments] : []);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError(isEn ? 'Note title is required.' : 'Judul catatan wajib diisi.');
      return;
    }
    if (!form.content.trim()) {
      setFormError(isEn ? 'Note content cannot be empty.' : 'Isi catatan tidak boleh kosong.');
      return;
    }
    const tags = form.tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const now = new Date().toISOString();
    const normalizedReminder = normalizeReminderForSave(noteReminder, form.date || today, '09:00');

    if (editingNote) {
      const nextTitle = form.title.trim();
      updateData(
        (prev) => ({
          ...prev,
          notes: prev.notes.map((n) =>
            n.id === editingNote.id
              ? {
                  ...n,
                  title: nextTitle,
                  content: form.content,
                  type: form.type,
                  paraType: form.paraType,
                  category: form.category.trim() || 'Umum',
                  tags,
                  date: form.date,
                  favorite: form.favorite,
                  pinned: form.pinned,
                  attachments: noteAttachments,
                  reminder: normalizedReminder,
                  updatedAt: now,
                }
              : n
          ),
          activities: syncActivityTitles(prev.activities, editingNote.id, nextTitle, editingNote.title, 'notes'),
        }),
        { module: 'notes', action: 'Memperbarui catatan', title: nextTitle, refId: editingNote.id, refType: 'note' }
      );
      showToast(isEn ? 'Note updated.' : 'Catatan diperbarui.');
    } else {
      const newNote: NoteItem = {
        id: generateId(),
        title: form.title.trim(),
        content: form.content,
        type: form.type,
        paraType: form.paraType,
        category: form.category.trim() || 'Umum',
        tags,
        favorite: form.favorite,
        pinned: form.pinned,
        date: form.date,
        attachments: noteAttachments,
        reminder: normalizedReminder,
        createdAt: now,
        updatedAt: now,
      };
      updateData(
        (prev) => ({ ...prev, notes: [newNote, ...prev.notes] }),
        { module: 'notes', action: form.type === 'jurnal' ? 'Menulis jurnal' : 'Membuat catatan', title: newNote.title, refId: newNote.id, refType: 'note' }
      );
      showToast(isEn ? 'Note saved.' : 'Catatan disimpan.');
    }
    setModalOpen(false);
  };

  const toggleFavorite = (note: NoteItem) => {
    updateData((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === note.id ? { ...n, favorite: !n.favorite } : n)),
    }));
  };

  const togglePin = (note: NoteItem) => {
    updateData((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === note.id ? { ...n, pinned: !n.pinned } : n)),
    }));
  };

  const updateNoteContent = (noteId: string, nextContent: string) => {
    const now = new Date().toISOString();
    updateData((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === noteId ? { ...n, content: nextContent, updatedAt: now } : n
      ),
    }));
  };

  const addDraftTodo = () => {
    const cleaned = newTodoText.trim();
    if (!cleaned) return;
    setForm((prev) => ({
      ...prev,
      content: prev.content.trim()
        ? `${prev.content.replace(/\s+$/, '')}\n- [ ] ${cleaned}`
        : `- [ ] ${cleaned}`,
    }));
    setNewTodoText('');
  };

  const deleteNote = (note: NoteItem) => {
    requestConfirm({
      title: isEn ? 'Delete Note' : 'Hapus Catatan',
      message: isEn ? `Are you sure you want to delete "${note.title}"?` : `Yakin ingin menghapus "${note.title}"?`,
      onConfirm: () => {
        updateData((prev) => {
          const { kept, removed } = partitionActivities(prev.activities, {
            refIds: [note.id],
            module: 'notes',
            title: note.title,
          });
          const trashItem = createTrashItem({
            type: 'note',
            module: 'notes',
            title: note.title,
            subtitle: `${note.type === 'jurnal' ? (isEn ? 'Journal' : 'Jurnal') : isEn ? 'Note' : 'Catatan'} · ${translateStoredCategory(note.category, resolvedLanguage)}`,
            payload: note,
            related: { activities: removed },
          });
          return {
            ...prev,
            notes: prev.notes.filter((n) => n.id !== note.id),
            activities: kept,
            trash: [trashItem, ...(prev.trash || [])],
          };
        });
      },
    });
  };

  const saveMoodCheckin = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const gratitude = moodForm.gratitudeText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const existing = data.wellness.find((w) => w.date === moodDate);
    if (existing) {
      updateData(
        (prev) => ({
          ...prev,
          wellness: prev.wellness.map((w) =>
            w.id === existing.id
              ? { ...w, mood: moodForm.mood, gratitude, reflection: moodForm.reflection.trim(), updatedAt: now }
              : w
          ),
        }),
        { module: 'notes', action: 'Mencatat suasana hati', title: formatDate(moodDate, data.settings.dateFormat, resolvedLanguage), refId: existing.id, refType: 'wellness' }
      );
    } else {
      const entry: WellnessEntry = {
        id: generateId(),
        date: moodDate,
        mood: moodForm.mood,
        gratitude,
        reflection: moodForm.reflection.trim(),
        createdAt: now,
        updatedAt: now,
      };
      updateData(
        (prev) => ({ ...prev, wellness: [entry, ...prev.wellness] }),
        { module: 'notes', action: 'Mencatat suasana hati', title: formatDate(moodDate, data.settings.dateFormat, resolvedLanguage), refId: entry.id, refType: 'wellness' }
      );
    }
    showToast(isEn ? 'Mood & reflection entry saved.' : 'Catatan suasana hati & refleksi tersimpan.');
  };

  const deleteWellnessEntry = (entry: WellnessEntry) => {
    requestConfirm({
      title: isEn ? 'Delete Mood Entry' : 'Hapus Catatan Suasana Hati',
      message: isEn
        ? `Delete mood entry on ${formatDate(entry.date, data.settings.dateFormat, resolvedLanguage)}?`
        : `Hapus catatan suasana hati pada ${formatDate(entry.date, data.settings.dateFormat, resolvedLanguage)}?`,
      onConfirm: () => {
        updateData((prev) => {
          const title = formatDate(entry.date, data.settings.dateFormat, resolvedLanguage);
          const { kept, removed } = partitionActivities(prev.activities, {
            refIds: [entry.id],
            module: 'notes',
            title,
          });
          const trashItem = createTrashItem({
            type: 'wellness',
            module: 'notes',
            title: `${isEn ? 'Mood' : 'Suasana Hati'} · ${title}`,
            subtitle: `${isEn ? 'Score' : 'Skor'} ${entry.mood}/5`,
            payload: entry,
            related: { activities: removed },
          });
          return {
            ...prev,
            wellness: prev.wellness.filter((w) => w.id !== entry.id),
            activities: kept,
            trash: [trashItem, ...(prev.trash || [])],
          };
        });
      },
    });
  };

  const openBookmarkCreate = () => {
    setEditingBm(null);
    setBmForm({ title: '', url: 'https://', category: 'Referensi', description: '' });
    setBmError('');
    setBmModal(true);
  };

  const openBookmarkEdit = (bm: BookmarkItem) => {
    setEditingBm(bm);
    setBmForm({
      title: bm.title,
      url: bm.url,
      category: bm.category,
      description: bm.description,
    });
    setBmError('');
    setBmModal(true);
  };

  const saveBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    setBmError('');
    if (!bmForm.title.trim()) {
      setBmError(isEn ? 'Link title is required.' : 'Judul tautan wajib diisi.');
      return;
    }
    if (!isValidSafeUrl(bmForm.url)) {
      setBmError(isEn ? 'Invalid link URL. Must start with https:// or http://' : 'Alamat tautan tidak valid. Awali dengan https:// atau http://');
      return;
    }
    if (editingBm) {
      const nextBmTitle = bmForm.title.trim();
      updateData(
        (prev) => ({
          ...prev,
          bookmarks: prev.bookmarks.map((b) =>
            b.id === editingBm.id
              ? {
                  ...b,
                  title: nextBmTitle,
                  url: bmForm.url.trim(),
                  category: bmForm.category.trim() || 'Referensi',
                  description: bmForm.description.trim(),
                }
              : b
          ),
          activities: syncActivityTitles(prev.activities, editingBm.id, nextBmTitle, editingBm.title, 'notes'),
        }),
        { module: 'notes', action: 'Memperbarui tautan', title: nextBmTitle, refId: editingBm.id, refType: 'bookmark' }
      );
      showToast(isEn ? 'Link updated.' : 'Tautan diperbarui.');
    } else {
      const item: BookmarkItem = {
        id: generateId(),
        title: bmForm.title.trim(),
        url: bmForm.url.trim(),
        category: bmForm.category.trim() || 'Referensi',
        description: bmForm.description.trim(),
        createdAt: new Date().toISOString(),
      };
      updateData(
        (prev) => ({ ...prev, bookmarks: [item, ...prev.bookmarks] }),
        { module: 'notes', action: 'Menyimpan tautan', title: item.title, refId: item.id, refType: 'bookmark' }
      );
      showToast(isEn ? 'Link saved.' : 'Tautan tersimpan.');
    }
    setBmModal(false);
  };

  const categories = useMemo(() => {
    const s = new Set<string>();
    data.notes.forEach((n) => {
      if (n.category.trim()) s.add(n.category.trim());
    });
    return Array.from(s).sort();
  }, [data.notes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.notes
      .filter((n) => {
        if (filterType === 'favorit' && !n.favorite) return false;
        if (filterType === 'disematkan' && !n.pinned) return false;
        if ((filterType === 'catatan' || filterType === 'jurnal') && n.type !== filterType) return false;
        if (filterSection !== 'semua' && (n.paraType || 'resources') !== filterSection) return false;
        if (selectedCategory !== 'semua' && n.category !== selectedCategory) return false;
        if (
          q &&
          !n.title.toLowerCase().includes(q) &&
          !n.content.toLowerCase().includes(q) &&
          !n.tags.some((t) => t.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [data.notes, filterType, filterSection, selectedCategory, search]);

  const currentMonth = getCurrentMonthISO();
  const moodMonthDays = useMemo(() => {
    const [y, m] = currentMonth.split('-').map(Number);
    const total = new Date(y, m, 0).getDate();
    return Array.from({ length: total }, (_, idx) => {
      const iso = `${currentMonth}-${String(idx + 1).padStart(2, '0')}`;
      return { day: idx + 1, iso, entry: data.wellness.find((w) => w.date === iso) };
    });
  }, [currentMonth, data.wellness]);

  const wordCount = form.content.trim() ? form.content.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF] tracking-tight">
            {isEn ? 'Notes' : 'Catatan'}
          </h2>
          <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5 tabular-nums truncate">
            {data.notes.length} · {data.wellness.length} · {data.bookmarks.length}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {tab === 'notes' && (
            <button
              type="button"
              onClick={() => openCreate('catatan')}
              className="editorial-btn editorial-primary w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer"
              title={isEn ? 'New Note' : 'Catatan Baru'}
              aria-label={isEn ? 'New Note' : 'Catatan Baru'}
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
          {tab === 'bookmarks' && (
            <button
              type="button"
              onClick={openBookmarkCreate}
              className="editorial-btn editorial-primary w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer"
              title={isEn ? 'New Link' : 'Tautan Baru'}
              aria-label={isEn ? 'New Link' : 'Tautan Baru'}
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filter & View Dropdowns */}
      <div className={tab === 'notes' ? 'grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5' : 'flex items-center gap-2.5'}>
        <DropdownSelect
          id="notes-tab-select"
          value={tab}
          onChange={(val) => setTab(val as 'notes' | 'mood' | 'bookmarks')}
          ariaLabel={isEn ? 'Section' : 'Bagian'}
          className="w-full sm:w-auto px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold"
          options={[
            { value: 'notes', label: isEn ? 'Notes & Journal' : 'Catatan & Jurnal' },
            { value: 'mood', label: isEn ? 'Mood & Reflection' : 'Suasana Hati' },
            { value: 'bookmarks', label: isEn ? 'Saved Links' : 'Tautan' },
          ]}
        />

        {tab === 'notes' && (
          <DropdownSelect
            id="notes-group-select"
            value={filterSection}
            onChange={(val) => setFilterSection(val as 'semua' | ParaType)}
            ariaLabel={isEn ? 'Group' : 'Kelompok'}
            className="w-full sm:w-auto px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold"
            options={[
              { value: 'semua', label: isEn ? 'All Groups' : 'Semua Kelompok' },
              ...SECTION_LABELS.map((p) => ({
                value: p.id,
                label: p.label,
              })),
            ]}
          />
        )}
      </div>

      {/* TAB 1: Notes */}
      {tab === 'notes' && (
        <>

          <div className="paper-card p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#7C82A6] dark:text-[#858CB2] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isEn ? 'Search notes...' : 'Cari catatan...'}
                className="editorial-input w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm"
              />
            </div>
            <div className={`grid ${categories.length > 0 ? 'grid-cols-2' : 'grid-cols-1'} sm:flex items-center gap-2 shrink-0`}>
              <DropdownSelect
                value={filterType}
                onChange={(val) => setFilterType(val as typeof filterType)}
                ariaLabel={isEn ? 'Filter type' : 'Filter jenis'}
                className="w-full sm:w-auto px-3 sm:px-3.5 py-2 text-xs sm:text-sm"
                options={[
                  { value: 'semua', label: isEn ? 'All Types' : 'Semua Jenis' },
                  { value: 'catatan', label: isEn ? 'Notes' : 'Catatan' },
                  { value: 'jurnal', label: isEn ? 'Journal' : 'Jurnal' },
                  { value: 'favorit', label: isEn ? 'Favorites' : 'Favorit' },
                  { value: 'disematkan', label: isEn ? 'Pinned' : 'Disematkan' },
                ]}
              />
              {categories.length > 0 && (
                <DropdownSelect
                  value={selectedCategory}
                  onChange={(val) => setSelectedCategory(val)}
                  ariaLabel={isEn ? 'Filter category' : 'Filter kategori'}
                  className="w-full sm:w-auto px-3 sm:px-3.5 py-2 text-xs sm:text-sm"
                  options={[
                    { value: 'semua', label: isEn ? 'All Categories' : 'Semua Kategori' },
                    ...categories.map((c) => ({
                      value: c,
                      label: translateStoredCategory(c, resolvedLanguage),
                    })),
                  ]}
                />
              )}
            </div>
          </div>

          {data.notes.length === 0 ? (
            <EmptyState
              icon={NotebookPen}
              title={isEn ? 'No notes yet' : 'Belum ada catatan'}
              description={isEn ? 'Save your ideas, summaries, or daily journals here.' : 'Simpan ide, ringkasan, atau jurnal harian Anda di sini.'}
              actionLabel={isEn ? 'Create Note' : 'Buat Catatan'}
              onAction={() => openCreate('catatan')}
            />
          ) : filtered.length === 0 ? (
            <div className="paper-card p-10 text-center text-sm text-[#7C82A6] dark:text-[#858CB2]">
              {isEn ? 'No matching notes found.' : 'Tidak ada catatan yang cocok.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-5 xl:gap-6 items-stretch">
              {filtered.map((note, idx) => {
                const badgeTint =
                  note.paraType === 'projects'
                    ? 'pastel-amber'
                    : note.paraType === 'areas'
                    ? 'pastel-sage'
                    : note.paraType === 'resources'
                    ? 'pastel-sky'
                    : 'bg-[#F3F5FF] dark:bg-[#1D223B]';
                const { items: checklistItems, otherLines } = parseChecklistItems(note.content);
                return (
                  <article
                    key={note.id}
                    className={`paper-card paper-card-hover p-4 sm:p-6 flex flex-col justify-between gap-4 h-full min-w-0 ${
                      note.pinned ? 'ring-1 ring-[#746DF0]/45 dark:ring-[#9C96FB]/45 border-[#746DF0]/40 dark:border-[#9C96FB]/40' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${badgeTint} text-[#14162D] dark:text-[#F0F2FF]`}>
                            {note.type === 'jurnal' ? (isEn ? 'Journal' : 'Jurnal') : isEn ? 'Note' : 'Catatan'} · {SECTION_MAP[note.paraType || 'resources']} · {translateStoredCategory(note.category, resolvedLanguage)}
                          </span>
                          <h3 className="font-display text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mt-2 line-clamp-1">
                            {note.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePin(note)}
                            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                              note.pinned
                                ? 'text-[#746DF0] bg-[#ECEAFF] dark:bg-[#22244A] dark:text-[#9C96FB]'
                                : 'text-[#7C82A6] hover:text-[#746DF0] hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B]'
                            }`}
                            title={note.pinned ? (isEn ? 'Unpin' : 'Lepas sematan') : isEn ? 'Pin' : 'Sematkan'}
                            aria-label={note.pinned ? (isEn ? 'Unpin note' : 'Lepas sematan catatan') : isEn ? 'Pin note' : 'Sematkan catatan'}
                          >
                            <Pin className={`w-3.5 h-3.5 ${note.pinned ? 'fill-current' : '-rotate-45'}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(note)}
                            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                              note.favorite
                                ? 'text-[#E08724] bg-[#FFF4DF] dark:bg-[#2E2414]'
                                : 'text-[#7C82A6] hover:text-[#E08724] hover:bg-[#F3F5FF] dark:hover:bg-[#1D223B]'
                            }`}
                            aria-label={isEn ? 'Favorite' : 'Favorit'}
                          >
                            <Star className={`w-3.5 h-3.5 ${note.favorite ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(note)}
                            className="btn-edit-icon w-8 h-8 cursor-pointer"
                            aria-label={isEn ? 'Edit note' : 'Ubah catatan'}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteNote(note)}
                            className="btn-danger-ghost w-8 h-8 cursor-pointer"
                            aria-label={isEn ? 'Delete note' : 'Hapus catatan'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {checklistItems.length > 0 ? (
                        <div className="mt-3 space-y-2.5">
                          {otherLines.length > 0 && (
                            <p className="text-sm text-[#4B5174] dark:text-[#BFC4E2] whitespace-pre-line line-clamp-3 leading-relaxed">
                              {otherLines.join('\n')}
                            </p>
                          )}
                          <DraggableNoteChecklist
                            items={checklistItems}
                            compact
                            isEn={isEn}
                            onToggle={(lineIndex) =>
                              updateNoteContent(note.id, toggleChecklistLine(note.content, lineIndex))
                            }
                            onReorder={(fromIdx, toIdx) =>
                              updateNoteContent(
                                note.id,
                                reorderChecklistLines(note.content, fromIdx, toIdx)
                              )
                            }
                          />
                        </div>
                      ) : (
                        <p className="text-sm text-[#4B5174] dark:text-[#BFC4E2] mt-3 whitespace-pre-line line-clamp-5 leading-relaxed">
                          {note.content}
                        </p>
                      )}
                      <AttachmentListPreview attachments={note.attachments} compact />
                    </div>

                    <div className={`px-3.5 py-2.5 rounded-2xl text-xs space-y-1 ${idx === 0 && filterSection === 'semua' && !search ? 'obs-row' : 'paper-well text-[#7C82A6] dark:text-[#858CB2]'}`}>
                      {note.tags.length > 0 && (
                        <p className={`font-semibold truncate ${idx === 0 && filterSection === 'semua' && !search ? 'text-white dark:text-[#0E1124]' : 'text-[#746DF0] dark:text-[#9C96FB]'}`}>
                          {note.tags.map((t) => `#${t}`).join('  ')}
                        </p>
                      )}
                      <p className="tabular-nums opacity-85">
                        {isEn ? 'Date:' : 'Tanggal:'} {formatDate(note.date, data.settings.dateFormat, resolvedLanguage)} · {isEn ? 'Updated' : 'Diperbarui'}{' '}
                        {formatDate(note.updatedAt.slice(0, 10), data.settings.dateFormat, resolvedLanguage)}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: Suasana Hati & Refleksi */}
      {tab === 'mood' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
          <form
            onSubmit={saveMoodCheckin}
            className="lg:col-span-7 min-w-0 card-tasks-vibrant p-5 sm:p-7 space-y-4 sm:space-y-5 h-full"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? 'How are you feeling today?' : 'Bagaimana perasaan Anda hari ini?'}
              </h3>
              <input
                type="date"
                value={moodDate}
                max={today}
                onChange={(e) => setMoodDate(e.target.value || today)}
                className="editorial-input px-3 py-1.5 sm:py-2 text-xs"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-2.5">
                {isEn ? 'Select your mood' : 'Pilih suasana hati Anda'}
              </p>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
                {MOOD_OPTIONS.map((m) => {
                  const selected = moodForm.mood === m.val;
                  return (
                    <button
                      key={m.val}
                      type="button"
                      onClick={() => setMoodForm({ ...moodForm, mood: m.val })}
                      aria-pressed={selected}
                      className={`interactive-tile rounded-xl sm:rounded-2xl border p-1.5 sm:p-3 flex flex-col items-center gap-1 sm:gap-1.5 text-center cursor-pointer transition-all min-w-0 ${
                        selected
                          ? m.tileGlow
                          : 'bg-white/80 dark:bg-[#1D223B]/80 border-[#DCE1F7] dark:border-[#293052] hover:border-[#746DF0]/50'
                      }`}
                    >
                      {renderMoodFace(m.val)}
                      <span className={`text-[10px] sm:text-[11px] font-semibold truncate w-full ${selected ? 'text-[#14162D] dark:text-[#F0F2FF]' : 'text-[#7C82A6] dark:text-[#858CB2]'}`}>
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Gratitude List (1 item per line)' : 'Hal yang Disyukuri (1 poin per baris)'}
              </label>
              <textarea
                rows={3}
                value={moodForm.gratitudeText}
                onChange={(e) => setMoodForm({ ...moodForm, gratitudeText: e.target.value })}
                placeholder={isEn ? '1. Good health today\n2. Smooth workflow' : '1. Kesehatan hari ini\n2. Pekerjaan yang berjalan lancar'}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Short Reflection' : 'Refleksi Singkat'}
              </label>
              <textarea
                rows={3}
                value={moodForm.reflection}
                onChange={(e) => setMoodForm({ ...moodForm, reflection: e.target.value })}
                placeholder={isEn ? 'What lesson or meaningful moment stood out today?' : 'Apa pelajaran atau momen berharga hari ini?'}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              {existingWellness && (
                <button
                  type="button"
                  onClick={() => deleteWellnessEntry(existingWellness)}
                  className="editorial-btn btn-danger-soft px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Delete This Day' : 'Hapus Catatan Tanggal Ini'}</span>
                </button>
              )}
              <button
                type="submit"
                className="editorial-btn editorial-primary px-5 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5" />
                <span>{existingWellness ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : isEn ? 'Save Entry' : 'Simpan Catatan'}</span>
              </button>
            </div>
          </form>

          {/* Compact Kalender Suasana Hati Bulan Ini */}
          <div className="lg:col-span-5 min-w-0 card-notes-vibrant p-5 sm:p-6 space-y-4 h-full">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? `Mood Calendar (${currentMonth})` : `Kalender Suasana Hati (${currentMonth})`}
              </h3>
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 w-full">
              {moodMonthDays.map((d) => {
                const mObj = MOOD_OPTIONS.find((m) => m.val === d.entry?.mood);
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => setMoodDate(d.iso)}
                    title={d.entry ? `${d.iso}: ${mObj?.label}` : d.iso}
                    className={`interactive-tile h-7 sm:h-8 w-full rounded-xl text-[11px] font-mono font-semibold flex items-center justify-center cursor-pointer tabular-nums ${
                      mObj
                        ? mObj.color
                        : 'bg-[#F3F5FF] dark:bg-[#1D223B] text-[#7C82A6] dark:text-[#858CB2] hover:bg-[#ECEAFF] dark:hover:bg-[#22244A]'
                    } ${moodDate === d.iso ? 'ring-2 ring-[#746DF0] dark:ring-[#9C96FB] ring-offset-1 dark:ring-offset-[#161A2E]' : ''}`}
                  >
                    {d.day}
                  </button>
                );
              })}
            </div>
            <div className="pt-3 border-t border-[#DCE1F7] dark:border-[#293052]">
              <p className="text-xs font-bold text-[#14162D] dark:text-[#F0F2FF] mb-1">{isEn ? 'Recent History' : 'Riwayat Terbaru'}</p>
              {data.wellness.length === 0 ? (
                <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] py-2">{isEn ? 'No mood entries yet.' : 'Belum ada catatan suasana hati.'}</p>
              ) : (
                <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052]">
                  {data.wellness.slice(0, 5).map((w) => (
                    <div key={w.id} className="py-2 text-xs flex items-center justify-between gap-2 interactive-row px-1.5 -mx-1.5 rounded-xl">
                      <span className="text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                        {formatDate(w.date, data.settings.dateFormat, resolvedLanguage)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[#14162D] dark:text-[#F0F2FF]">
                          {MOOD_OPTIONS.find((m) => m.val === w.mood)?.label} ({w.mood}/5)
                        </span>
                        <button
                          type="button"
                          onClick={() => setMoodDate(w.date)}
                          className="btn-edit-icon w-6 h-6 cursor-pointer"
                          aria-label={isEn ? 'Edit mood entry' : 'Ubah catatan suasana hati'}
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteWellnessEntry(w)}
                          className="btn-danger-ghost w-6 h-6 cursor-pointer"
                          aria-label={isEn ? 'Delete mood entry' : 'Hapus catatan suasana hati'}
                        >
                          <Trash2 className="w-3 h-3" />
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

      {/* TAB 3: Tautan Tersimpan */}
      {tab === 'bookmarks' && (
        data.bookmarks.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title={isEn ? 'No saved links yet' : 'Belum ada tautan'}
            description={isEn ? 'Save important links to open them easily later.' : 'Simpan tautan penting agar mudah dibuka lagi.'}
            actionLabel={isEn ? 'New Link' : 'Tautan Baru'}
            onAction={openBookmarkCreate}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
            {data.bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="paper-card paper-card-hover p-4 sm:p-6 flex flex-col justify-between gap-4 h-full min-w-0"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#746DF0] dark:text-[#9C96FB]">
                        {translateStoredCategory(bm.category, resolvedLanguage)}
                      </p>
                      <h3 className="font-display text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] mt-0.5 truncate">
                        {bm.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openBookmarkEdit(bm)}
                        className="btn-edit-icon w-8 h-8 cursor-pointer"
                        aria-label={isEn ? 'Edit link' : 'Ubah tautan'}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: isEn ? 'Delete Link' : 'Hapus Tautan',
                            message: isEn ? `Delete link "${bm.title}"?` : `Hapus tautan "${bm.title}"?`,
                            onConfirm: () => {
                              updateData((prev) => {
                                const { kept, removed } = partitionActivities(prev.activities, {
                                  refIds: [bm.id],
                                  module: 'notes',
                                  title: bm.title,
                                });
                                const trashItem = createTrashItem({
                                  type: 'bookmark',
                                  module: 'notes',
                                  title: bm.title,
                                  subtitle: `${isEn ? 'Link' : 'Tautan'} · ${translateStoredCategory(bm.category, resolvedLanguage)}`,
                                  payload: bm,
                                  related: { activities: removed },
                                });
                                return {
                                  ...prev,
                                  bookmarks: prev.bookmarks.filter((x) => x.id !== bm.id),
                                  activities: kept,
                                  trash: [trashItem, ...(prev.trash || [])],
                                };
                              });
                            },
                          })
                        }
                        className="btn-danger-ghost w-8 h-8 cursor-pointer"
                        aria-label={isEn ? 'Delete link' : 'Hapus tautan'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {bm.description && (
                    <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-2 line-clamp-2">
                      {bm.description}
                    </p>
                  )}
                </div>
                <a
                  href={bm.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="paper-well px-3.5 py-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF] hover:underline truncate"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#4FB4D6] dark:text-[#74D2F5]" />
                  <span className="truncate">{bm.url}</span>
                </a>
              </div>
            ))}
          </div>
        )
      )}

      {/* Modal Note */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingNote ? (isEn ? 'Edit Note' : 'Ubah Catatan') : isEn ? 'New Note' : 'Catatan Baru'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-2xl">
              {formError}
            </p>
          )}
          {!editingNote && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label htmlFor="note-template-select" className="text-xs font-semibold text-[#7C82A6] dark:text-[#858CB2] shrink-0">
                {isEn ? 'Quick template' : 'Contoh cepat'}
              </label>
              <DropdownSelect
                id="note-template-select"
                value=""
                onChange={(val) => {
                  const chosen = NOTE_TEMPLATES.find((t) => t.label === val);
                  if (chosen) applyTemplate(chosen);
                }}
                placeholder={isEn ? 'Choose a template (optional)...' : 'Pilih contoh cepat (opsional)...'}
                ariaLabel={isEn ? 'Quick template' : 'Contoh cepat'}
                className="flex-1 px-3 py-2 text-xs sm:text-sm"
                options={NOTE_TEMPLATES.map((tpl) => ({
                  value: tpl.label,
                  label: tpl.label,
                }))}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Title *' : 'Judul *'}</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder={isEn ? 'Note title...' : 'Judul catatan...'}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Type' : 'Jenis'}</label>
              <DropdownSelect
                value={form.type}
                onChange={(val) => setForm({ ...form, type: val as NoteItem['type'] })}
                ariaLabel={isEn ? 'Type' : 'Jenis'}
                className="w-full px-3 py-2.5 text-sm"
                options={[
                  { value: 'catatan', label: isEn ? 'Note' : 'Catatan' },
                  { value: 'jurnal', label: isEn ? 'Journal' : 'Jurnal' },
                ]}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2]">{isEn ? 'Content *' : 'Isi *'}</label>
              <span className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] tabular-nums">{wordCount} {isEn ? 'words' : 'kata'}</span>
            </div>
            <textarea
              rows={6}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              placeholder={isEn ? 'Write a note or use "- [ ] item" for to-do...' : 'Tulis catatan atau tambahkan to-do di bawah...'}
              className="editorial-input w-full px-3.5 py-2.5 text-sm leading-relaxed"
              required
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newTodoText}
                onChange={(e) => setNewTodoText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addDraftTodo();
                  }
                }}
                placeholder={isEn ? 'Add to-do item to this note...' : 'Tambah item to-do ke catatan...'}
                className="editorial-input flex-1 px-3.5 py-2 text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={addDraftTodo}
                className="editorial-btn editorial-secondary w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer shrink-0"
                title={isEn ? 'Add to-do' : 'Tambah to-do'}
                aria-label={isEn ? 'Add to-do' : 'Tambah to-do'}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {(() => {
              const draftChecklist = parseChecklistItems(form.content).items;
              if (draftChecklist.length === 0) return null;
              return (
                <div className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF]/50 dark:bg-[#1D223B]/50 p-2.5 space-y-2">
                  <p className="text-[11px] font-medium text-[#7C82A6] dark:text-[#858CB2] px-1">
                    {isEn ? 'Drag or use arrows to reorder' : 'Seret atau tekan panah untuk memindah urutan'}
                  </p>
                  <DraggableNoteChecklist
                    items={draftChecklist}
                    isEn={isEn}
                    onToggle={(lineIndex) =>
                      setForm((prev) => ({
                        ...prev,
                        content: toggleChecklistLine(prev.content, lineIndex),
                      }))
                    }
                    onReorder={(fromIdx, toIdx) =>
                      setForm((prev) => ({
                        ...prev,
                        content: reorderChecklistLines(prev.content, fromIdx, toIdx),
                      }))
                    }
                    onRemove={(lineIndex) =>
                      setForm((prev) => ({
                        ...prev,
                        content: removeChecklistLine(prev.content, lineIndex),
                      }))
                    }
                  />
                </div>
              );
            })()}
          </div>

          <details className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-[#F3F5FF]/70 dark:bg-[#1D223B]/70 p-3.5 space-y-3">
            <summary className="text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer select-none">
              {isEn ? 'More options (group, category, tags)' : 'Opsi tambahan (kelompok, kategori, label)'}
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Group' : 'Kelompok'}</label>
                <DropdownSelect
                  value={form.paraType}
                  onChange={(val) => setForm({ ...form, paraType: val as ParaType })}
                  ariaLabel={isEn ? 'Group' : 'Kelompok'}
                  className="w-full px-3 py-2 text-sm"
                  options={SECTION_LABELS.map((p) => ({
                    value: p.id,
                    label: p.label,
                  }))}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Category' : 'Kategori'}</label>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="editorial-input w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Date' : 'Tanggal'}</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="editorial-input w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                  {isEn ? 'Tags (comma separated)' : 'Label (pisahkan dengan koma)'}
                </label>
                <input
                  type="text"
                  value={form.tagsText}
                  onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                  placeholder={isEn ? 'idea, reflection, project' : 'ide, refleksi, proyek'}
                  className="editorial-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:pt-4">
                <label className="inline-flex items-center gap-2 text-sm text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.pinned}
                    onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                    className="rounded accent-[#746DF0] dark:accent-[#9C96FB]"
                  />
                  <span>{isEn ? 'Pin note' : 'Sematkan'}</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-[#4B5174] dark:text-[#BFC4E2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.favorite}
                    onChange={(e) => setForm({ ...form, favorite: e.target.checked })}
                    className="rounded accent-[#746DF0] dark:accent-[#9C96FB]"
                  />
                  <span>{isEn ? 'Favorite' : 'Favorit'}</span>
                </label>
              </div>
            </div>
          </details>

          <AttachmentManager attachments={noteAttachments} onChange={setNoteAttachments} />

          <ReminderFields
            value={noteReminder}
            onChange={setNoteReminder}
            lang={resolvedLanguage}
            fallbackDate={form.date || today}
            fallbackTime="09:00"
          />

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer"
            >
              {editingNote ? (isEn ? 'Save' : 'Simpan') : isEn ? 'Add Note' : 'Tambah Catatan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Bookmark */}
      <Modal
        open={bmModal}
        onClose={() => setBmModal(false)}
        title={editingBm ? (isEn ? 'Edit Link' : 'Ubah Tautan') : isEn ? 'Save Reference Link' : 'Simpan Tautan Referensi'}
      >
        <form onSubmit={saveBookmark} className="space-y-4">
          {bmError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3 py-2 rounded-2xl">
              {bmError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Title *' : 'Judul *'}</label>
            <input type="text" value={bmForm.title} onChange={(e) => setBmForm({ ...bmForm, title: e.target.value })} placeholder={isEn ? 'Site or article name' : 'Nama situs atau artikel'} className="editorial-input w-full px-3.5 py-2.5 text-sm" required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Link URL (https://...) *' : 'Alamat Tautan (https://...) *'}</label>
            <input type="url" value={bmForm.url} onChange={(e) => setBmForm({ ...bmForm, url: e.target.value })} placeholder="https://example.com" className="editorial-input w-full px-3.5 py-2.5 text-sm" required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Category' : 'Kategori'}</label>
            <input type="text" value={bmForm.category} onChange={(e) => setBmForm({ ...bmForm, category: e.target.value })} className="editorial-input w-full px-3.5 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">{isEn ? 'Description (Optional)' : 'Keterangan (Opsional)'}</label>
            <input type="text" value={bmForm.description} onChange={(e) => setBmForm({ ...bmForm, description: e.target.value })} className="editorial-input w-full px-3.5 py-2.5 text-sm" />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setBmModal(false)} className="editorial-btn editorial-secondary px-4 py-2.5 text-sm font-medium cursor-pointer">{isEn ? 'Cancel' : 'Batal'}</button>
            <button type="submit" className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer">
              {editingBm ? (isEn ? 'Save Changes' : 'Simpan Perubahan') : isEn ? 'Save' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
