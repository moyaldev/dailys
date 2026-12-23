import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Check,
  Copy,
  Edit2,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLifeSync } from '../context/LifeSyncContext';
import {
  cleanupLegacyCollections,
  createBulkRegistrations,
  createCustomRegistration,
  deleteRegistrationPermanently,
  listAllRegistrations,
  normalizeRegistrationId,
  resetRegistrationPasswordInPlace,
  toggleRegistrationStatus,
  updateRegistrationBuyerLabel,
} from '../lib/authService';
import { RegistrationDoc, RegistrationStatus } from '../types/auth';
import { getTodayISO } from '../utils/storage';
import { DropdownSelect } from '../components/ui/DropdownSelect';

type StatusFilter = 'all' | RegistrationStatus;

export const AdminModule: React.FC = () => {
  const { isAdmin } = useAuth();
  const { showToast, requestConfirm, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';

  const [registrations, setRegistrations] = useState<RegistrationDoc[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [createMode, setCreateMode] = useState<'bulk' | 'custom'>('bulk');
  const [bulkCount, setBulkCount] = useState(5);
  const [bulkPrefix, setBulkPrefix] = useState('LS');
  const [customId, setCustomId] = useState('');
  const [buyerLabel, setBuyerLabel] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [recentlyCreated, setRecentlyCreated] = useState<string[]>([]);
  const [cleaningLegacy, setCleaningLegacy] = useState(false);
  const [editingBuyerId, setEditingBuyerId] = useState<string | null>(null);
  const [editingBuyerValue, setEditingBuyerValue] = useState('');
  const [savingBuyer, setSavingBuyer] = useState(false);

  const loadList = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingList(true);
    try {
      const items = await listAllRegistrations();
      setRegistrations(items);
    } catch {
      showToast(isEn ? 'Failed to load Registration ID list.' : 'Gagal memuat daftar ID Registrasi.', 'error');
    } finally {
      setLoadingList(false);
    }
  }, [isAdmin, showToast, isEn]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const stats = useMemo(() => {
    const total = registrations.length;
    const pending = registrations.filter((r) => r.status === 'pending').length;
    const active = registrations.filter((r) => r.status === 'active').length;
    const revoked = registrations.filter((r) => r.status === 'revoked').length;
    return { total, pending, active, revoked };
  }, [registrations]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.registrationId.toLowerCase().includes(q) ||
        (r.buyerLabel || '').toLowerCase().includes(q)
      );
    });
  }, [registrations, searchQuery, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (createMode === 'bulk') {
        const created = await createBulkRegistrations({
          count: bulkCount,
          prefix: bulkPrefix || 'LS',
          buyerLabel,
        });
        setRecentlyCreated(created.map((c) => c.registrationId));
        showToast(
          isEn
            ? `${created.length} new Pro Plan Registration IDs created.`
            : `${created.length} ID Registrasi Paket Pro baru berhasil dibuat.`
        );
      } else {
        const created = await createCustomRegistration({
          rawId: customId,
          buyerLabel,
        });
        setRecentlyCreated([created.registrationId]);
        setCustomId('');
        showToast(
          isEn
            ? `Registration ID ${created.registrationId} (Pro Plan) created.`
            : `ID Registrasi ${created.registrationId} (Paket Pro) berhasil dibuat.`
        );
      }
      setBuyerLabel('');
      await loadList();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isEn ? 'Failed to create Registration ID.' : 'Gagal membuat ID Registrasi.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = async (text: string, marker: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(marker);
      showToast(msg);
      setTimeout(() => setCopiedId((curr) => (curr === marker ? null : curr)), 2000);
    } catch {
      showToast(isEn ? 'Failed to copy to clipboard.' : 'Gagal menyalin ke clipboard.', 'error');
    }
  };

  const handleCopyInviteMessage = (reg: RegistrationDoc) => {
    const isReset = (reg.resetVersion || 0) > 0 && reg.status === 'pending';
    const message = isEn
      ? [
          'Dailyst Access (Pro Plan)',
          `Registration ID: ${reg.registrationId}`,
          isReset
            ? 'Instructions: Open Dailyst, choose the "Create Password" tab, enter the Registration ID above, and create a new password (or reuse your previous password). All your data remains safe.'
            : 'Instructions: Open Dailyst, choose the "Create Password" tab, enter the Registration ID above, and create a personal password of at least 8 characters.',
        ].join('\n')
      : [
          'Akses Dailyst (Paket Pro)',
          `ID Registrasi: ${reg.registrationId}`,
          isReset
            ? 'Petunjuk: Buka aplikasi Dailyst, pilih tab "Buat Password", masukkan ID Registrasi di atas, lalu buat password baru (atau gunakan kembali password sebelumnya). Seluruh data Anda tetap aman.'
            : 'Petunjuk: Buka aplikasi Dailyst, pilih tab "Buat Password", masukkan ID Registrasi di atas, dan buat password pribadi minimal 8 karakter.',
        ].join('\n');
    void handleCopyText(
      message,
      `msg-${reg.registrationId}`,
      isEn ? 'Buyer activation message copied.' : 'Pesan aktivasi untuk pembeli disalin.'
    );
  };

  const handleToggleStatus = async (reg: RegistrationDoc) => {
    if (reg.status === 'pending') {
      showToast(
        isEn
          ? 'ID status is Pending — the user has not created a password yet.'
          : 'ID berstatus Belum Aktif — pengguna belum membuat password.',
        'info'
      );
      return;
    }
    try {
      const nextStatus = await toggleRegistrationStatus(reg);
      showToast(
        nextStatus === 'revoked'
          ? isEn
            ? `Access for ${reg.registrationId} disabled immediately.`
            : `Akses ${reg.registrationId} dinonaktifkan seketika.`
          : isEn
          ? `Access for ${reg.registrationId} re-enabled.`
          : `Akses ${reg.registrationId} diaktifkan kembali.`
      );
      await loadList();
    } catch {
      showToast(isEn ? 'Failed to update Registration ID status.' : 'Gagal mengubah status ID Registrasi.', 'error');
    }
  };

  const startEditBuyer = (reg: RegistrationDoc) => {
    setEditingBuyerId(reg.registrationId);
    setEditingBuyerValue(reg.buyerLabel || '');
  };

  const cancelEditBuyer = () => {
    setEditingBuyerId(null);
    setEditingBuyerValue('');
  };

  const handleSaveBuyerLabel = async (reg: RegistrationDoc) => {
    if (savingBuyer) return;
    const nextLabel = editingBuyerValue.trim().slice(0, 80);
    if (nextLabel === (reg.buyerLabel || '').trim()) {
      cancelEditBuyer();
      return;
    }
    setSavingBuyer(true);
    try {
      const saved = await updateRegistrationBuyerLabel(reg.registrationId, nextLabel);
      setRegistrations((prev) =>
        prev.map((item) =>
          item.registrationId === reg.registrationId ? { ...item, buyerLabel: saved } : item
        )
      );
      showToast(isEn ? 'Buyer info updated.' : 'Info pembeli berhasil diperbarui.');
      cancelEditBuyer();
    } catch {
      showToast(isEn ? 'Failed to update buyer info.' : 'Gagal memperbarui info pembeli.', 'error');
    } finally {
      setSavingBuyer(false);
    }
  };

  const handleResetPassword = (reg: RegistrationDoc) => {
    requestConfirm({
      title: isEn ? `Reset Password ${reg.registrationId}` : `Reset Password ${reg.registrationId}`,
      message: isEn
        ? 'Previous access will be revoked and status returns to "Pending". The buyer can open the "Create Password" tab with the same Registration ID to set a new password or reuse their previous one without losing any data. Continue?'
        : 'Akses lama akan dicabut dan status kembali ke "Belum Aktif". Pembeli dapat membuka tab "Buat Password" dengan ID Registrasi yang sama untuk membuat password baru maupun menggunakan kembali password sebelumnya tanpa kehilangan data apa pun. Lanjutkan?',
      confirmLabel: isEn ? 'Reset Password' : 'Reset Password',
      danger: false,
      onConfirm: async () => {
        try {
          const res = await resetRegistrationPasswordInPlace(reg);
          showToast(
            isEn
              ? `Password for ${res.registrationId} reset. Buyer can set a password in the "Create Password" tab.`
              : `Password ${res.registrationId} berhasil direset. Pembeli dapat mengatur ulang password di tab "Buat Password".`
          );
          await loadList();
        } catch {
          showToast(isEn ? 'Failed to reset Registration ID password.' : 'Gagal mereset password ID Registrasi.', 'error');
        }
      },
    });
  };

  const handleDelete = (reg: RegistrationDoc) => {
    requestConfirm({
      title: isEn ? `Permanently Delete ${reg.registrationId}` : `Hapus Permanen ${reg.registrationId}`,
      message: isEn
        ? 'This Registration ID, related access permissions, and all workspace data linked to it will be permanently deleted from the database. The buyer will no longer be able to sign in with this ID.'
        : 'ID Registrasi, izin akses terkait, serta seluruh data ruang kerja pemilik ID ini akan dihapus permanen dari database. Pembeli tidak akan bisa masuk lagi dengan ID ini.',
      confirmLabel: isEn ? 'Permanently Delete' : 'Hapus Permanen',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteRegistrationPermanently(reg);
          showToast(isEn ? `ID ${reg.registrationId} permanently deleted.` : `ID ${reg.registrationId} dihapus permanen.`, 'info');
          await loadList();
        } catch {
          showToast(isEn ? 'Failed to delete Registration ID.' : 'Gagal menghapus ID Registrasi.', 'error');
        }
      },
    });
  };

  const handleCleanupLegacy = () => {
    requestConfirm({
      title: isEn ? 'Clean Up Legacy Data' : 'Bersihkan Sisa Data Lama',
      message: isEn
        ? 'Deletes all unused legacy system documents. Your current Dailyst account data will not be affected.'
        : 'Menghapus seluruh dokumen sisa dari sistem versi lama yang sudah tidak terpakai. Data akun Dailyst terbaru Anda tidak akan terpengaruh.',
      confirmLabel: isEn ? 'Clean Up Legacy Data' : 'Bersihkan Data Lama',
      danger: true,
      onConfirm: async () => {
        setCleaningLegacy(true);
        try {
          const result = await cleanupLegacyCollections();
          if (result.deletedDocs > 0) {
            showToast(
              isEn
                ? `${result.deletedDocs} legacy items cleaned up.`
                : `${result.deletedDocs} sisa data lama berhasil dibersihkan.`
            );
          } else {
            showToast(
              isEn
                ? 'No legacy data found — system is already clean.'
                : 'Tidak ada sisa data lama yang ditemukan — sistem sudah bersih.',
              'info'
            );
          }
        } catch {
          showToast(isEn ? 'Failed to clean up some legacy data.' : 'Gagal membersihkan sebagian data lama.', 'error');
        } finally {
          setCleaningLegacy(false);
        }
      },
    });
  };

  const handleExportXlsx = () => {
    try {
      const rows = registrations.map((r) =>
        isEn
          ? {
              'Registration ID': r.registrationId,
              Plan: 'PRO',
              Status:
                r.status === 'active'
                  ? 'Active'
                  : r.status === 'revoked'
                  ? 'Disabled'
                  : 'Pending (No password yet)',
              'Buyer Note': r.buyerLabel || '-',
            }
          : {
              'ID Registrasi': r.registrationId,
              Paket: 'PRO',
              Status:
                r.status === 'active'
                  ? 'Aktif'
                  : r.status === 'revoked'
                  ? 'Dinonaktifkan'
                  : 'Belum Aktif (Belum buat password)',
              'Catatan Pembeli': r.buyerLabel || '-',
            }
      );
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, isEn ? 'Registration IDs' : 'ID Registrasi');
      XLSX.writeFile(wb, `Dailyst-${isEn ? 'Registration' : 'Registrasi'}-${getTodayISO()}.xlsx`);
      showToast(isEn ? 'Registration IDs exported to Excel (.xlsx).' : 'Daftar ID Registrasi diekspor ke Excel (.xlsx).');
    } catch {
      showToast(isEn ? 'Failed to export Excel.' : 'Gagal mengekspor Excel.', 'error');
    }
  };

  const formatTimestamp = (ts: unknown) => {
    if (!ts || typeof ts !== 'object' || !('toDate' in ts)) return '—';
    try {
      const dt = (ts as { toDate: () => Date }).toDate();
      return dt.toLocaleDateString(isEn ? 'en-US' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return '—';
    }
  };

  if (!isAdmin) {
    return (
      <div className="paper-card p-6 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-[#E24A72] mx-auto" />
        <h2 className="font-display text-lg font-bold text-[#14162D] dark:text-[#F0F2FF]">{isEn ? 'Restricted Access' : 'Akses Terbatas'}</h2>
        <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
          {isEn ? 'This page is available for license managers only.' : 'Halaman ini hanya tersedia untuk pengelola lisensi.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF] tracking-tight">
            {isEn ? 'Registration ID Management' : 'Manajemen ID Registrasi'}
          </h2>
          <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
            {isEn
              ? 'Create, monitor, disable, or reset Dailyst Pro buyer access directly.'
              : 'Buat, pantau, nonaktifkan, atau reset akses pembeli Dailyst Pro secara langsung.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={cleaningLegacy}
            onClick={handleCleanupLegacy}
            className="editorial-btn btn-danger-soft px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
            title={isEn ? 'Remove unused legacy version data' : 'Hapus sisa data versi lama'}
          >
            <Trash2 className={`w-3.5 h-3.5 ${cleaningLegacy ? 'animate-pulse' : ''}`} />
            <span>
              {cleaningLegacy
                ? isEn
                  ? 'Cleaning...'
                  : 'Membersihkan...'
                : isEn
                ? 'Clean Up Legacy Data'
                : 'Bersihkan Data Lama'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void loadList()}
            className="editorial-btn editorial-secondary px-3 py-2 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            <span>{isEn ? 'Reload' : 'Muat Ulang'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="editorial-btn btn-export px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{isEn ? 'Export (.xlsx)' : 'Ekspor (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
        <div className="paper-card p-4 sm:p-5">
          <p className="text-[11px] font-semibold text-[#7C82A6] dark:text-[#858CB2]">
            {isEn ? 'Total IDs' : 'Total ID'}
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF] tabular-nums mt-1">
            {stats.total}
          </p>
        </div>
        <div className="paper-card p-4 sm:p-5">
          <p className="text-[11px] font-semibold text-[#B56E18] dark:text-[#F2C179]">
            {isEn ? 'Pending' : 'Belum Aktif'}
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-[#B56E18] dark:text-[#F2C179] tabular-nums mt-1">
            {stats.pending}
          </p>
          <p className="text-[10px] text-[#7C82A6] dark:text-[#858CB2] mt-0.5">
            {isEn ? "User hasn't set password" : 'Belum buat password'}
          </p>
        </div>
        <div className="paper-card p-4 sm:p-5">
          <p className="text-[11px] font-semibold text-[#0D9D8E] dark:text-[#6DE2D5]">
            {isEn ? 'Active' : 'Aktif'}
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-[#0D9D8E] dark:text-[#6DE2D5] tabular-nums mt-1">
            {stats.active}
          </p>
        </div>
        <div className="paper-card p-4 sm:p-5">
          <p className="text-[11px] font-semibold text-[#B83259] dark:text-[#F69AB6]">
            {isEn ? 'Disabled' : 'Dinonaktifkan'}
          </p>
          <p className="font-mono text-xl sm:text-2xl font-bold text-[#B83259] dark:text-[#F69AB6] tabular-nums mt-1">
            {stats.revoked}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: Create Registration ID Form */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-4 paper-card p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
              {isEn ? 'Create New Registration ID' : 'Buat ID Registrasi Baru'}
            </h3>
            <span className="text-[11px] font-bold text-[#746DF0] dark:text-[#9C96FB]">
              {isEn ? 'Pro Plan' : 'Paket Pro'}
            </span>
          </div>

          <div>
            <label htmlFor="admin-create-mode" className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Creation Mode' : 'Metode Pembuatan'}
            </label>
            <DropdownSelect
              id="admin-create-mode"
              value={createMode}
              onChange={(val) => setCreateMode(val as 'bulk' | 'custom')}
              ariaLabel={isEn ? 'Creation Mode' : 'Metode Pembuatan'}
              className="w-full px-3 py-2 text-xs sm:text-sm font-semibold"
              options={[
                { value: 'bulk', label: isEn ? 'Random Generate (1–50 IDs)' : 'Generate Acak (1–50 ID)' },
                { value: 'custom', label: isEn ? 'Custom Registration ID' : 'ID Registrasi Kustom' },
              ]}
            />
          </div>

          {createMode === 'bulk' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                  {isEn ? 'Count (1–50)' : 'Jumlah (1–50)'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={bulkCount}
                  onChange={(e) => setBulkCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="editorial-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                  Prefix
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={bulkPrefix}
                  onChange={(e) => setBulkPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="LS"
                  className="editorial-input w-full px-3 py-2 text-sm font-mono uppercase"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Custom Registration ID' : 'ID Registrasi Kustom'}
              </label>
              <input
                type="text"
                required
                value={customId}
                onChange={(e) => setCustomId(e.target.value.toUpperCase())}
                onBlur={() => setCustomId(normalizeRegistrationId(customId))}
                placeholder={isEn ? 'e.g., VIP-ALEX-2026' : 'Contoh: VIP-BUDI-2026'}
                className="editorial-input w-full px-3 py-2 text-sm font-mono uppercase"
              />
              <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] mt-1">
                {isEn
                  ? '4–64 uppercase letters A–Z, numbers, or hyphens (-).'
                  : '4–64 karakter huruf kapital A–Z, angka, atau tanda hubung (-).'}
              </p>
            </div>
          )}

          <div className="rounded-xl border border-[#DCE1F7] dark:border-[#2E3460] bg-[#ECEAFF]/70 dark:bg-[#1E2142] px-3 py-2 text-xs flex items-center justify-between">
            <span className="text-[#4B5174] dark:text-[#BFC4E2] font-medium">
              {isEn ? 'License Plan' : 'Paket Lisensi'}
            </span>
            <span className="font-bold text-[#5B52D6] dark:text-[#B4AFFD]">
              {isEn ? 'Pro Plan (Automatic)' : 'Paket Pro (Otomatis)'}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
              {isEn ? 'Buyer Label / Note (Optional)' : 'Label Pembeli / Catatan (Opsional)'}
            </label>
            <input
              type="text"
              maxLength={80}
              value={buyerLabel}
              onChange={(e) => setBuyerLabel(e.target.value)}
              placeholder={isEn ? 'e.g., Alex — Order #1042' : 'Contoh: Rina — Order #1042'}
              className="editorial-input w-full px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="editorial-btn editorial-primary w-full py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>
              {submitting
                ? isEn
                  ? 'Saving...'
                  : 'Menyimpan...'
                : isEn
                ? 'Create Pro Registration ID'
                : 'Buat ID Registrasi Pro'}
            </span>
          </button>

          {recentlyCreated.length > 0 && (
            <div className="paper-well p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#746DF0] dark:text-[#9C96FB]">
                  {isEn
                    ? `New IDs Ready to Send (${recentlyCreated.length})`
                    : `ID Baru Siap Dikirim (${recentlyCreated.length})`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      recentlyCreated.join('\n'),
                      'recent-all',
                      isEn ? 'All new IDs copied.' : 'Semua ID baru disalin.'
                    )
                  }
                  className="text-[11px] font-semibold text-[#285B8E] dark:text-[#87BAFA] hover:underline cursor-pointer"
                >
                  {isEn ? 'Copy All' : 'Salin Semua'}
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {recentlyCreated.map((id) => (
                  <div
                    key={id}
                    className="flex items-center justify-between text-xs font-mono bg-white dark:bg-[#161A2E] px-2.5 py-1 rounded-lg border border-[#DCE1F7] dark:border-[#293052]"
                  >
                    <span>{id}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(id, `rec-${id}`, isEn ? `ID ${id} copied.` : `ID ${id} disalin.`)}
                      className="text-[#7C82A6] hover:text-[#746DF0] cursor-pointer"
                      aria-label={isEn ? `Copy ${id}` : `Salin ${id}`}
                    >
                      {copiedId === `rec-${id}` ? (
                        <Check className="w-3.5 h-3.5 text-[#746DF0]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>

        {/* Right: Registration Directory */}
        <div className="lg:col-span-8 paper-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7C82A6] dark:text-[#858CB2] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isEn ? 'Search Registration ID or buyer note...' : 'Cari ID Registrasi atau catatan pembeli...'}
                className="editorial-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm"
              />
            </div>

            <DropdownSelect
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as StatusFilter)}
              ariaLabel={isEn ? 'Filter registration status' : 'Filter status ID'}
              className="px-3 py-2 text-xs sm:text-sm font-semibold"
              options={[
                { value: 'all', label: isEn ? 'All Statuses' : 'Semua Status' },
                { value: 'pending', label: isEn ? 'Pending' : 'Belum Aktif' },
                { value: 'active', label: isEn ? 'Active' : 'Aktif' },
                { value: 'revoked', label: isEn ? 'Disabled' : 'Nonaktif' },
              ]}
            />
          </div>

          {loadingList ? (
            <div className="py-10 text-center text-xs text-[#7C82A6] dark:text-[#858CB2]">
              {isEn ? 'Loading Registration IDs...' : 'Memuat daftar ID Registrasi...'}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <KeyRound className="w-8 h-8 text-[#7C82A6] dark:text-[#858CB2] mx-auto" />
              <p className="text-sm font-semibold text-[#14162D] dark:text-[#F0F2FF]">
                {registrations.length === 0
                  ? isEn
                    ? 'No Registration IDs created yet'
                    : 'Belum ada ID Registrasi dibuat'
                  : isEn
                  ? 'No matching IDs found'
                  : 'Tidak ada ID yang cocok dengan pencarian'}
              </p>
              <p className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
                {isEn
                  ? 'Create Registration IDs in the left panel to share with your buyers.'
                  : 'Buat ID Registrasi di panel sebelah kiri untuk diberikan kepada pembeli Anda.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-0.5">
              {filtered.map((reg) => {
                const statusBadge =
                  reg.status === 'active'
                    ? 'bg-[#DFF8F2] text-[#0D9D8E] dark:bg-[#14302D] dark:text-[#6DE2D5]'
                    : reg.status === 'revoked'
                    ? 'bg-[#FFE6EE] text-[#B83259] dark:bg-[#311A28] dark:text-[#F69AB6]'
                    : 'bg-[#FFF4DF] text-[#B56E18] dark:bg-[#2E2414] dark:text-[#F2C179]';

                const statusText =
                  reg.status === 'active'
                    ? isEn
                      ? 'Active'
                      : 'Aktif'
                    : reg.status === 'revoked'
                    ? isEn
                      ? 'Disabled'
                      : 'Dinonaktifkan'
                    : isEn
                    ? 'Pending · User has not created a password'
                    : 'Belum Aktif · Pengguna belum membuat password';

                return (
                  <div
                    key={reg.registrationId}
                    className="rounded-2xl border border-[#DCE1F7] dark:border-[#293052] bg-[#F8F9FF] dark:bg-[#191E36] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] tracking-wide">
                          {reg.registrationId}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge}`}>
                          {statusText}
                        </span>
                        <span className="text-[10px] font-bold text-[#3B9EE8] dark:text-[#87BAFA] uppercase">
                          PRO
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#7C82A6] dark:text-[#858CB2]">
                        {editingBuyerId === reg.registrationId ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleSaveBuyerLabel(reg);
                            }}
                            className="inline-flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              maxLength={80}
                              disabled={savingBuyer}
                              value={editingBuyerValue}
                              onChange={(e) => setEditingBuyerValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') cancelEditBuyer();
                              }}
                              placeholder={isEn ? 'Buyer label...' : 'Label pembeli...'}
                              aria-label={isEn ? 'Edit buyer label' : 'Ubah label pembeli'}
                              className="editorial-input px-2.5 py-1 text-[11px] w-44 sm:w-52 bg-white dark:bg-[#14182B]"
                            />
                            <button
                              type="submit"
                              disabled={savingBuyer}
                              aria-label={isEn ? 'Save buyer label' : 'Simpan label pembeli'}
                              title={isEn ? 'Save' : 'Simpan'}
                              className="w-6 h-6 rounded-full flex items-center justify-center bg-[#746DF0] dark:bg-[#9C96FB] text-white dark:text-[#12152A] cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={savingBuyer}
                              onClick={cancelEditBuyer}
                              aria-label={isEn ? 'Cancel edit' : 'Batal ubah'}
                              title={isEn ? 'Cancel' : 'Batal'}
                              className="w-6 h-6 rounded-full flex items-center justify-center border border-[#DCE1F7] dark:border-[#293052] text-[#7C82A6] hover:text-[#14162D] dark:hover:text-white cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </form>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <span className={reg.buyerLabel ? 'text-[#4B5174] dark:text-[#BFC4E2] font-medium' : ''}>
                              {reg.buyerLabel || (isEn ? 'No buyer label' : 'Tanpa label pembeli')}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditBuyer(reg)}
                              aria-label={isEn ? 'Edit buyer info' : 'Edit info pembeli'}
                              title={isEn ? 'Edit buyer info' : 'Edit info pembeli'}
                              className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[#7C82A6] hover:text-[#746DF0] dark:hover:text-[#9C96FB] hover:bg-[#ECEAFF] dark:hover:bg-[#252B4A] transition-colors cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          </span>
                        )}
                        <span>&middot;</span>
                        <span>
                          {isEn ? 'Created' : 'Dibuat'} {formatTimestamp(reg.createdAt)}
                        </span>
                        {reg.claimedAt ? (
                          <>
                            <span>&middot;</span>
                            <span>
                              {isEn ? 'Activated' : 'Diaktifkan'} {formatTimestamp(reg.claimedAt)}
                            </span>
                          </>
                        ) : reg.status === 'pending' ? (
                          <>
                            <span>&middot;</span>
                            <span className="text-[#B56E18] dark:text-[#F2C179] font-medium">
                              {isEn ? 'Waiting for user to create password' : 'Menunggu pengguna membuat password'}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            reg.registrationId,
                            `id-${reg.registrationId}`,
                            isEn ? `ID ${reg.registrationId} copied.` : `ID ${reg.registrationId} disalin.`
                          )
                        }
                        className="editorial-btn editorial-secondary px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                        title={isEn ? 'Copy Registration ID' : 'Salin ID Registrasi'}
                      >
                        {copiedId === `id-${reg.registrationId}` ? (
                          <Check className="w-3.5 h-3.5 text-[#746DF0]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{isEn ? 'Copy ID' : 'Salin ID'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyInviteMessage(reg)}
                        className="editorial-btn btn-edit px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                        title={isEn ? 'Copy activation instructions to send to buyer' : 'Salin teks panduan untuk dikirim ke pembeli'}
                      >
                        {copiedId === `msg-${reg.registrationId}` ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{isEn ? 'Copy Invite' : 'Info Kirim'}</span>
                      </button>

                      {reg.status !== 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(reg)}
                          className={`editorial-btn px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                            reg.status === 'revoked' ? 'btn-export-soft' : 'btn-danger-soft'
                          }`}
                          title={reg.status === 'revoked' ? (isEn ? 'Re-enable access' : 'Aktifkan kembali') : (isEn ? 'Disable access' : 'Nonaktifkan akses')}
                        >
                          {reg.status === 'revoked' ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>{isEn ? 'Enable' : 'Aktifkan'}</span>
                            </>
                          ) : (
                            <>
                              <UserX className="w-3.5 h-3.5" />
                              <span>{isEn ? 'Disable' : 'Nonaktifkan'}</span>
                            </>
                          )}
                        </button>
                      )}

                      {(reg.status === 'active' || reg.status === 'revoked') && (
                        <button
                          type="button"
                          onClick={() => handleResetPassword(reg)}
                          className="editorial-btn editorial-secondary px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                          title={isEn ? 'Reset buyer password without deleting data' : 'Reset password pembeli tanpa menghapus data'}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset PW</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDelete(reg)}
                        className="editorial-btn btn-danger-soft p-1.5 cursor-pointer"
                        title={isEn ? 'Permanently delete Registration ID' : 'Hapus permanen ID Registrasi'}
                        aria-label={isEn ? `Delete ${reg.registrationId}` : `Hapus ${reg.registrationId}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
