import React, { useMemo, useState } from 'react';
import { Edit2, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useLifeSync } from '../context/LifeSyncContext';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import { ActivityEntry, TrashEntityType, TrashItem } from '../types/lifesync';
import {
  addSuppressionKeys,
  formatRelativeTimeID,
  getActivitySuppressionKeys,
  restoreTrashItemIntoData,
  updateTrashItemTitle,
} from '../utils/storage';
import { translateTrashSubtitle } from '../utils/activitySync';

type TrashFilter = 'semua' | 'tasks' | 'calendar' | 'habits' | 'goals' | 'notes' | 'finance' | 'activity';

const FILTER_OPTIONS_ID: { id: TrashFilter; label: string }[] = [
  { id: 'semua', label: 'Semua' },
  { id: 'tasks', label: 'Tugas' },
  { id: 'calendar', label: 'Kalender' },
  { id: 'habits', label: 'Kebiasaan' },
  { id: 'goals', label: 'Tujuan' },
  { id: 'notes', label: 'Catatan' },
  { id: 'finance', label: 'Keuangan' },
  { id: 'activity', label: 'Riwayat' },
];

const FILTER_OPTIONS_EN: { id: TrashFilter; label: string }[] = [
  { id: 'semua', label: 'All' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'habits', label: 'Habits' },
  { id: 'goals', label: 'Goals' },
  { id: 'notes', label: 'Notes' },
  { id: 'finance', label: 'Finance' },
  { id: 'activity', label: 'History' },
];

const TYPE_LABEL_ID: Record<TrashEntityType, string> = {
  task: 'Tugas',
  focus: 'Fokus',
  event: 'Acara',
  importantDate: 'Tanggal Penting',
  habit: 'Kebiasaan',
  water: 'Air Minum',
  sleep: 'Tidur',
  exercise: 'Olahraga',
  goal: 'Tujuan',
  note: 'Catatan',
  wellness: 'Suasana Hati',
  bookmark: 'Tautan',
  transaction: 'Transaksi',
  wallet: 'Dompet',
  budget: 'Anggaran',
  saving: 'Tabungan',
  debt: 'Utang/Piutang',
  subscription: 'Tagihan',
  shopping: 'Belanja',
  chore: 'Pekerjaan Rumah',
  activity: 'Riwayat',
};

const TYPE_LABEL_EN: Record<TrashEntityType, string> = {
  task: 'Task',
  focus: 'Focus',
  event: 'Event',
  importantDate: 'Important Date',
  habit: 'Habit',
  water: 'Water',
  sleep: 'Sleep',
  exercise: 'Exercise',
  goal: 'Goal',
  note: 'Note',
  wellness: 'Mood',
  bookmark: 'Bookmark',
  transaction: 'Transaction',
  wallet: 'Wallet',
  budget: 'Budget',
  saving: 'Savings',
  debt: 'Debt/Loan',
  subscription: 'Bill',
  shopping: 'Shopping',
  chore: 'Chore',
  activity: 'History',
};

const MODULE_BADGE_CLASS: Record<string, string> = {
  tasks: 'bg-[#DFECFE] text-[#285B8E] dark:bg-[#192842] dark:text-[#87BAFA]',
  calendar: 'bg-[#FFF4DF] text-[#7D4B16] dark:bg-[#2E2414] dark:text-[#F2C179]',
  habits: 'bg-[#DFF8F2] text-[#0D9D8E] dark:bg-[#14302D] dark:text-[#6DE2D5]',
  goals: 'bg-[#ECEAFF] text-[#5B52D6] dark:bg-[#22244A] dark:text-[#B4AFFD]',
  notes: 'bg-[#FFE6EE] text-[#B83259] dark:bg-[#311A28] dark:text-[#F69AB6]',
  finance: 'bg-[#DFF8F2] text-[#0D9D8E] dark:bg-[#14302D] dark:text-[#6DE2D5]',
  dashboard: 'bg-[#F3F5FF] text-[#4B5174] dark:bg-[#1D223B] dark:text-[#BFC4E2]',
};

export const TrashModule: React.FC = () => {
  const { data, updateData, showToast, requestConfirm, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';
  const typeLabels = isEn ? TYPE_LABEL_EN : TYPE_LABEL_ID;
  const filterOptions = isEn ? FILTER_OPTIONS_EN : FILTER_OPTIONS_ID;

  const [filter, setFilter] = useState<TrashFilter>('semua');
  const [search, setSearch] = useState('');

  const [editingItem, setEditingItem] = useState<TrashItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editError, setEditError] = useState('');

  const allTrash = useMemo(() => data.trash || [], [data.trash]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTrash.filter((item) => {
      if (filter === 'activity') {
        if (item.type !== 'activity') return false;
      } else if (filter !== 'semua') {
        if (item.type === 'activity' || item.module !== filter) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.subtitle || ''} ${typeLabels[item.type] || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allTrash, filter, search, typeLabels]);

  const handleRestoreOne = (item: TrashItem) => {
    updateData((prev) => restoreTrashItemIntoData(prev, item));
    showToast(isEn ? `"${item.title}" restored.` : `"${item.title}" dipulihkan.`);
  };

  const handleDeleteOne = (item: TrashItem) => {
    requestConfirm({
      title: isEn ? 'Delete Permanently' : 'Hapus Permanen',
      message: isEn
        ? `Permanently delete "${item.title}"? This action cannot be undone.`
        : `Hapus "${item.title}" secara permanen? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: isEn ? 'Delete Permanently' : 'Hapus Permanen',
      onConfirm: () => {
        updateData((prev) => {
          const extraKeys =
            item.type === 'activity'
              ? getActivitySuppressionKeys(item.payload as Partial<ActivityEntry>)
              : [];
          return {
            ...prev,
            suppressedActivities: extraKeys.length
              ? addSuppressionKeys(prev.suppressedActivities, extraKeys)
              : prev.suppressedActivities,
            trash: (prev.trash || []).filter((x) => x.id !== item.id),
          };
        });
        showToast(isEn ? 'Item permanently deleted.' : 'Item dihapus permanen.', 'info');
      },
    });
  };

  const handleRestoreAll = () => {
    const targets = filteredItems;
    if (targets.length === 0) return;
    requestConfirm({
      title: isEn ? 'Restore All' : 'Pulihkan Semua',
      message: isEn
        ? `Restore ${targets.length} items back to their modules?`
        : `Pulihkan ${targets.length} item ke menu masing-masing?`,
      confirmLabel: isEn ? 'Restore All' : 'Pulihkan Semua',
      danger: false,
      onConfirm: () => {
        updateData((prev) => {
          const targetIds = new Set(targets.map((t) => t.id));
          let next = prev;
          for (const item of prev.trash || []) {
            if (targetIds.has(item.id)) {
              next = restoreTrashItemIntoData(next, item);
            }
          }
          return next;
        });
        showToast(isEn ? `${targets.length} items restored.` : `${targets.length} item berhasil dipulihkan.`);
      },
    });
  };

  const handleDeleteAll = () => {
    const targets = filteredItems;
    if (targets.length === 0) return;
    requestConfirm({
      title: isEn ? 'Delete All Permanently' : 'Hapus Semua Permanen',
      message: isEn
        ? `Permanently delete ${targets.length} items from Trash? They cannot be recovered.`
        : `Hapus permanen ${targets.length} item dari sampah? Semua item ini tidak akan bisa dipulihkan kembali.`,
      confirmLabel: isEn ? 'Delete All' : 'Hapus Semua',
      onConfirm: () => {
        const targetIds = new Set(targets.map((t) => t.id));
        const extraKeys = targets
          .filter((t) => t.type === 'activity')
          .flatMap((t) => getActivitySuppressionKeys(t.payload as Partial<ActivityEntry>));
        updateData((prev) => ({
          ...prev,
          suppressedActivities: extraKeys.length
            ? addSuppressionKeys(prev.suppressedActivities, extraKeys)
            : prev.suppressedActivities,
          trash: (prev.trash || []).filter((x) => !targetIds.has(x.id)),
        }));
        showToast(isEn ? `${targets.length} items permanently deleted.` : `${targets.length} item dihapus permanen.`, 'info');
      },
    });
  };

  const openEditModal = (item: TrashItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditError('');
  };

  const saveEdit = (restoreAlso: boolean) => {
    if (!editingItem) return;
    const trimmed = editTitle.trim();
    if (!trimmed) {
      setEditError(isEn ? 'Item name cannot be empty.' : 'Nama item tidak boleh kosong.');
      return;
    }
    const updated = updateTrashItemTitle(editingItem, trimmed);
    updateData((prev) => {
      if (restoreAlso) {
        const swapped = {
          ...prev,
          trash: (prev.trash || []).map((x) => (x.id === editingItem.id ? updated : x)),
        };
        return restoreTrashItemIntoData(swapped, updated);
      }
      return {
        ...prev,
        trash: (prev.trash || []).map((x) => (x.id === editingItem.id ? updated : x)),
      };
    });
    showToast(
      restoreAlso
        ? isEn
          ? `"${trimmed}" updated and restored.`
          : `"${trimmed}" diganti dan dipulihkan.`
        : isEn
        ? 'Item name updated.'
        : 'Nama item diperbarui.'
    );
    setEditingItem(null);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4">
        <div>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF] tracking-tight">
            {isEn ? 'Trash' : 'Sampah'}
          </h2>
          <p className="text-xs sm:text-sm text-[#7C82A6] dark:text-[#858CB2] mt-0.5 sm:mt-1 tabular-nums">
            {allTrash.length === 0
              ? isEn
                ? 'Deleted items appear here.'
                : 'Item yang dihapus akan muncul di sini.'
              : isEn
              ? `${allTrash.length} items · restore or clear permanently`
              : `${allTrash.length} item · bisa dipulihkan atau dihapus permanen`}
          </p>
        </div>

        {filteredItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreAll}
              className="editorial-btn btn-restore min-h-[34px] sm:min-h-[40px] px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isEn ? `Restore All (${filteredItems.length})` : `Pulihkan Semua (${filteredItems.length})`}</span>
            </button>
            <button
              type="button"
              onClick={handleDeleteAll}
              className="editorial-btn btn-danger-soft min-h-[34px] sm:min-h-[40px] px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isEn ? 'Delete All' : 'Hapus Semua'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      {allTrash.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="w-full sm:w-56">
            <label className="sr-only" htmlFor="trash-filter-select">
              {isEn ? 'Filter category' : 'Filter kategori'}
            </label>
            <DropdownSelect
              id="trash-filter-select"
              value={filter}
              onChange={(val) => setFilter(val as TrashFilter)}
              ariaLabel={isEn ? 'Filter category' : 'Filter kategori'}
              className="w-full px-3.5 py-2 text-xs font-semibold"
              options={filterOptions.map((opt) => ({
                value: opt.id,
                label: isEn ? `Category: ${opt.label}` : `Kategori: ${opt.label}`,
              }))}
            />
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-[#7C82A6] dark:text-[#858CB2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isEn ? 'Search trash...' : 'Cari di sampah...'}
              className="editorial-input w-full pl-9 pr-3.5 py-2 text-xs"
            />
          </div>
        </div>
      )}

      {/* List / Empty State */}
      {allTrash.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title={isEn ? 'Trash is empty' : 'Sampah masih kosong'}
          description={
            isEn
              ? 'Items deleted from any module appear here so you can restore or permanently remove them.'
              : 'Setiap data yang Anda hapus dari modul mana pun akan masuk ke sini agar bisa dipulihkan atau dihapus permanen.'
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={Search}
          title={isEn ? 'No matching items' : 'Tidak ada item yang cocok'}
          description={isEn ? 'Try another keyword or category.' : 'Coba ubah kata kunci pencarian atau pilih kategori lain.'}
          actionLabel={isEn ? 'Show All' : 'Tampilkan Semua'}
          onAction={() => {
            setFilter('semua');
            setSearch('');
          }}
        />
      ) : (
        <div className="paper-card p-4 sm:p-6 divide-y divide-[#DCE1F7] dark:divide-[#293052]">
          {filteredItems.map((item) => {
            const badgeCls =
              item.type === 'activity'
                ? MODULE_BADGE_CLASS.dashboard
                : MODULE_BADGE_CLASS[item.module] || MODULE_BADGE_CLASS.dashboard;
            return (
              <div
                key={item.id}
                className="py-3.5 sm:py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeCls}`}>
                      {typeLabels[item.type] || item.module}
                    </span>
                    <p className="text-xs sm:text-sm font-semibold text-[#14162D] dark:text-[#F0F2FF] truncate">
                      {item.title}
                    </p>
                  </div>
                  <p className="text-[11px] sm:text-xs text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                    {item.subtitle ? `${translateTrashSubtitle(item.subtitle, resolvedLanguage)} · ` : ''}
                    {isEn ? 'Deleted' : 'Dihapus'} {formatRelativeTimeID(item.deletedAt, resolvedLanguage)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRestoreOne(item)}
                    className="editorial-btn btn-restore-soft px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Restore' : 'Pulihkan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="btn-edit-icon w-8 h-8 cursor-pointer"
                    aria-label={isEn ? 'Rename item' : 'Ganti judul item'}
                    title={isEn ? 'Rename' : 'Ganti'}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteOne(item)}
                    className="btn-danger-ghost w-8 h-8 cursor-pointer"
                    aria-label={isEn ? 'Delete permanently' : 'Hapus permanen'}
                    title={isEn ? 'Delete Permanently' : 'Hapus Permanen'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Ganti Nama Item */}
      <Modal
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title={isEn ? 'Rename Item' : 'Ganti Nama Item'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveEdit(true);
          }}
          className="space-y-4"
        >
          {editError && (
            <p className="text-xs text-[#B83259] dark:text-[#F69AB6] bg-[#FFE6EE] dark:bg-[#311A28] border border-[#FBCAD9] dark:border-[#532B43] px-3 py-2 rounded-xl">
              {editError}
            </p>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
              {isEn ? 'New Name / Title' : 'Nama / Judul Baru'}
            </label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => {
                setEditTitle(e.target.value);
                if (editError) setEditError('');
              }}
              className="editorial-input w-full px-3.5 py-2.5 text-sm"
              autoFocus
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="editorial-btn editorial-secondary px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="button"
              onClick={() => saveEdit(false)}
              className="editorial-btn editorial-secondary px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              {isEn ? 'Save Only' : 'Simpan Saja'}
            </button>
            <button
              type="submit"
              className="editorial-btn btn-restore px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              {isEn ? 'Rename & Restore' : 'Ganti & Pulihkan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
