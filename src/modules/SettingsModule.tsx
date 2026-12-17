import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Calendar as CalendarIcon,
  Download,
  FileJson,
  FileSpreadsheet,
  LogOut,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLifeSync } from '../context/LifeSyncContext';
import { UserSettings } from '../types/lifesync';
import { getBirthdayOccurrenceInfo, getTodayISO, validateImportPayload } from '../utils/storage';
import { exportLifeSyncToXlsx } from '../utils/exportXlsx';
import { LIFESYNC_AVATARS, UserAvatar } from '../components/ui/UserAvatar';
import { DropdownSelect } from '../components/ui/DropdownSelect';
import { AppLanguage, saveUiLanguagePreference } from '../utils/i18n';
import {
  getDeviceNotificationPermission,
  isDeviceNotificationSupported,
  playTimerAlarmChime,
  requestDeviceNotificationPermission,
  stopTimerAlarmLoop,
  unlockAlarmAudio,
} from '../utils/deviceNotifications';

function compressImageToAvatarDataUrl(file: File, isEn = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(isEn ? 'Failed to read image file.' : 'Gagal membaca file gambar.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error(isEn ? 'Image data is empty.' : 'Data gambar kosong.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error(isEn ? 'Unsupported image format.' : 'Format gambar tidak didukung.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const SettingsModule: React.FC = () => {
  const { isAdmin, accessGrant, logout } = useAuth();
  const {
    data,
    resolvedLanguage,
    updateData,
    replaceAllData,
    resetAllData,
    setActiveModule,
    showToast,
    requestConfirm,
    sendTestDeviceNotification,
  } = useLifeSync();
  const [form, setForm] = useState<UserSettings>(data.settings);
  const [importError, setImportError] = useState('');
  const [photoError, setPhotoError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const isEn = (form.language || resolvedLanguage) === 'en';
  const birthdayInfo = getBirthdayOccurrenceInfo(form.birthday);

  useEffect(() => {
    setForm(data.settings);
  }, [data.settings]);

  const avatarMode: 'preset' | 'upload' = form.avatarType === 'upload' ? 'upload' : 'preset';

  const handleThemeChange = (nextTheme: UserSettings['theme']) => {
    setForm((prev) => ({ ...prev, theme: nextTheme }));
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: nextTheme,
      },
    }));
  };

  const handleLanguageChange = (nextLang: AppLanguage) => {
    setForm((prev) => ({ ...prev, language: nextLang }));
    saveUiLanguagePreference(nextLang);
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        language: nextLang,
      },
    }));
    showToast(nextLang === 'en' ? 'Language switched to English.' : 'Bahasa diubah ke Bahasa Indonesia.');
  };

  const handleBirthdayChange = (nextBirthday: string) => {
    setForm((prev) => ({ ...prev, birthday: nextBirthday }));
    if (nextBirthday === '' || /^\d{4}-\d{2}-\d{2}$/.test(nextBirthday)) {
      updateData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          birthday: nextBirthday,
        },
      }));
    }
  };

  const handleDeviceNotifChange = async (enable: boolean) => {
    unlockAlarmAudio();
    if (!enable) {
      setForm((prev) => ({ ...prev, deviceNotifications: false }));
      updateData((prev) => ({
        ...prev,
        settings: { ...prev.settings, deviceNotifications: false },
      }));
      showToast(isEn ? 'Device notifications disabled.' : 'Notifikasi perangkat dinonaktifkan.', 'info');
      return;
    }
    if (!isDeviceNotificationSupported()) {
      showToast(
        isEn ? 'Browser does not support device notifications.' : 'Browser tidak mendukung notifikasi perangkat.',
        'error'
      );
      return;
    }
    const perm = await requestDeviceNotificationPermission();
    const granted = perm === 'granted';
    setForm((prev) => ({ ...prev, deviceNotifications: granted }));
    updateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, deviceNotifications: granted },
    }));
    if (granted) {
      await sendTestDeviceNotification();
      showToast(isEn ? 'Device notifications enabled.' : 'Notifikasi perangkat diaktifkan.');
    } else {
      showToast(
        isEn ? 'Please allow notifications in browser settings.' : 'Mohon izinkan notifikasi di pengaturan browser.',
        'error'
      );
    }
  };

  const handleTestNotification = async () => {
    unlockAlarmAudio();
    if (!isDeviceNotificationSupported()) {
      showToast(
        isEn ? 'Browser does not support device notifications.' : 'Browser tidak mendukung notifikasi perangkat.',
        'error'
      );
      return;
    }
    if (getDeviceNotificationPermission() !== 'granted') {
      const perm = await requestDeviceNotificationPermission();
      if (perm !== 'granted') {
        showToast(
          isEn ? 'Please allow browser notifications first.' : 'Mohon izinkan notifikasi browser terlebih dahulu.',
          'error'
        );
        return;
      }
      setForm((prev) => ({ ...prev, deviceNotifications: true }));
      updateData((prev) => ({
        ...prev,
        settings: { ...prev.settings, deviceNotifications: true },
      }));
    }
    const sent = await sendTestDeviceNotification();
    showToast(
      sent
        ? isEn
          ? 'Test notification sent to your device & saved to history.'
          : 'Notifikasi uji terkirim ke perangkat & masuk ke riwayat.'
        : isEn
        ? 'Notification saved to history (enable device alerts to receive system popups).'
        : 'Notifikasi dicatat di riwayat (aktifkan izin perangkat untuk pop-up sistem).'
    );
  };

  const handleTimerSoundChange = (enable: boolean) => {
    unlockAlarmAudio();
    if (!enable) stopTimerAlarmLoop();
    setForm((prev) => ({ ...prev, timerSound: enable }));
    updateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, timerSound: enable },
    }));
    showToast(
      enable
        ? isEn
          ? 'Timer alarm sound enabled (30s loud alarm).'
          : 'Suara alarm timer diaktifkan (alarm keras 30 detik).'
        : isEn
        ? 'Timer alarm sound muted.'
        : 'Suara alarm timer dimatikan.',
      'info'
    );
  };

  const handleTestAlarmSound = () => {
    unlockAlarmAudio();
    playTimerAlarmChime(2500);
    showToast(
      isEn
        ? 'Testing loud timer alarm (rings continuously for 30s when timer ends).'
        : 'Menguji suara alarm timer (berbunyi keras berulang 30 detik saat timer habis).',
      'info'
    );
  };

  const handleSelectAvatarPreset = (presetId: string) => {
    setPhotoError('');
    setForm((prev) => ({
      ...prev,
      avatarType: 'preset',
      avatarPreset: presetId,
    }));
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        avatarType: 'preset',
        avatarPreset: presetId,
      },
    }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError(isEn ? 'Please select an image file (JPG, PNG, or WebP).' : 'Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setPhotoError(isEn ? 'Maximum image size is 10 MB.' : 'Ukuran gambar maksimal 10 MB.');
      return;
    }
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file, isEn);
      setForm((prev) => ({
        ...prev,
        avatarType: 'upload',
        avatarPhoto: dataUrl,
      }));
      updateData(
        (prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            avatarType: 'upload',
            avatarPhoto: dataUrl,
          },
        }),
        { module: 'settings', action: isEn ? 'Uploaded profile photo' : 'Mengunggah foto profil', title: form.userName.trim() || (isEn ? 'Profile Photo' : 'Foto Profil') }
      );
      showToast(isEn ? 'Profile photo updated.' : 'Foto profil berhasil diperbarui.');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : isEn ? 'Failed to process photo.' : 'Gagal memproses foto.');
      showToast(isEn ? 'Failed to upload photo.' : 'Gagal mengunggah foto.', 'error');
    }
  };

  const handleRemovePhoto = () => {
    setPhotoError('');
    setForm((prev) => ({
      ...prev,
      avatarType: 'preset',
      avatarPhoto: '',
    }));
    updateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        avatarType: 'preset',
        avatarPhoto: '',
      },
    }));
    showToast(isEn ? 'Profile photo removed.' : 'Foto profil dihapus.', 'info');
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: UserSettings = {
      ...form,
      userName: form.userName.trim(),
      birthday: form.birthday || '',
      avatarType: form.avatarType === 'upload' && form.avatarPhoto ? 'upload' : 'preset',
      avatarPreset: form.avatarPreset || 'initials',
      avatarPhoto: form.avatarPhoto || '',
      theme: form.theme === 'dark' ? 'dark' : 'light',
      language: form.language === 'en' ? 'en' : 'id',
      deviceNotifications: form.deviceNotifications !== false,
      timerSound: form.timerSound !== false,
      universalReminderEnabled: form.universalReminderEnabled !== false,
      universalReminderIntervalDays: Math.max(
        1,
        Math.min(30, Math.round(Number(form.universalReminderIntervalDays || 1)))
      ),
      universalReminderTime:
        form.universalReminderTime && /^\d{2}:\d{2}$/.test(form.universalReminderTime)
          ? form.universalReminderTime
          : '09:00',
      universalReminderAnchorDate: form.universalReminderAnchorDate || getTodayISO(),
    };
    saveUiLanguagePreference(cleaned.language || 'id');
    updateData(
      (prev) => ({
        ...prev,
        settings: cleaned,
      }),
      { module: 'settings', action: isEn ? 'Updated settings' : 'Memperbarui pengaturan', title: cleaned.userName || (isEn ? 'Preferences' : 'Preferensi') }
    );
    showToast(isEn ? 'Settings saved.' : 'Pengaturan berhasil disimpan.');
  };

  const handleExportXlsx = () => {
    try {
      exportLifeSyncToXlsx(data, resolvedLanguage);
      showToast(isEn ? 'Excel (.xlsx) file downloaded.' : 'Data Excel (.xlsx) berhasil diunduh.');
    } catch {
      showToast(isEn ? 'Failed to generate Excel file.' : 'Gagal membuat file Excel.', 'error');
    }
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(data, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LifeSync-Backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(isEn ? 'JSON backup downloaded.' : 'Cadangan data JSON berhasil diunduh.');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = validateImportPayload(content, resolvedLanguage);
      if (!result.valid || !result.data) {
        setImportError(result.error || (isEn ? 'Invalid backup file.' : 'File cadangan tidak valid.'));
        showToast(isEn ? 'Failed to import data.' : 'Gagal mengimpor data.', 'error');
        return;
      }
      requestConfirm({
        title: isEn ? 'Confirm Data Import' : 'Konfirmasi Impor Data',
        message: isEn
          ? 'Importing this backup file will replace all currently saved workspace data. Continue?'
          : 'Mengimpor file cadangan akan menggantikan seluruh data yang tersimpan saat ini. Lanjutkan?',
        confirmLabel: isEn ? 'Import & Replace' : 'Impor & Timpa',
        danger: false,
        onConfirm: () => {
          replaceAllData(result.data!);
          setForm(result.data!.settings);
          showToast(isEn ? 'Backup restored successfully.' : 'Data cadangan berhasil dipulihkan.');
        },
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleReset = () => {
    requestConfirm({
      title: isEn ? 'Reset All Workspace Data' : 'Reset Seluruh Data Aplikasi',
      message: isEn
        ? 'All tasks, schedules, habits, notes, financial records, and preferences will be permanently deleted from your workspace. This action cannot be undone.'
        : 'Seluruh tugas, jadwal, kebiasaan, catatan, transaksi keuangan, dan pengaturan akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.',
      confirmLabel: isEn ? 'Reset Workspace' : 'Reset Aplikasi',
      danger: true,
      onConfirm: () => {
        resetAllData();
        setForm({
          userName: '',
          birthday: '',
          avatarType: 'preset',
          avatarPreset: 'initials',
          avatarPhoto: '',
          theme: 'light',
          language: resolvedLanguage,
          dateFormat: 'D MMM YYYY',
          deviceNotifications: true,
          timerSound: true,
          universalReminderEnabled: true,
          universalReminderIntervalDays: 1,
          universalReminderTime: '09:00',
          universalReminderAnchorDate: getTodayISO(),
        });
        showToast(isEn ? 'All workspace data has been reset.' : 'Seluruh data aplikasi telah direset.', 'info');
      },
    });
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#14162D] dark:text-[#F0F2FF] tracking-tight">
          {isEn ? 'Settings' : 'Pengaturan'}
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: Profil, Bahasa & Tampilan */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 min-w-0 paper-card p-5 sm:p-7 space-y-5 sm:space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
              {isEn ? 'Profile & Preferences' : 'Profil & Tampilan'}
            </h3>
          </div>

          {/* Foto Profil / Avatar Section */}
          <div className="paper-well p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                <UserAvatar settings={form} sizeClass="w-14 h-14 sm:w-16 sm:h-16" textClass="text-lg sm:text-xl" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#14162D] dark:text-[#F0F2FF] truncate">
                    {form.userName.trim() || (isEn ? 'LifeSync User' : 'Pengguna LifeSync')}
                  </p>
                  <p className="text-xs text-[#7C82A6] dark:text-[#858CB2] mt-0.5">
                    {avatarMode === 'upload' && form.avatarPhoto
                      ? isEn
                        ? 'Using uploaded photo'
                        : 'Menggunakan foto unggahan'
                      : `LifeSync Avatar · ${
                          (() => {
                            const found = LIFESYNC_AVATARS.find((a) => a.id === (form.avatarPreset || 'initials'));
                            return found ? (isEn ? found.labelEn : found.label) : isEn ? 'Initials' : 'Inisial';
                          })()
                        }`}
                  </p>
                </div>
              </div>

              {/* Avatar Mode Dropdown */}
              <div className="w-full sm:w-48">
                <label className="sr-only" htmlFor="settings-avatar-mode">
                  {isEn ? 'Avatar mode' : 'Mode foto profil'}
                </label>
                <DropdownSelect
                  id="settings-avatar-mode"
                  value={avatarMode}
                  onChange={(val) => {
                    const nextMode = val === 'upload' ? 'upload' : 'preset';
                    setForm((prev) => ({ ...prev, avatarType: nextMode }));
                    if (nextMode === 'preset' || form.avatarPhoto) {
                      updateData((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, avatarType: nextMode },
                      }));
                    }
                  }}
                  ariaLabel={isEn ? 'Avatar mode' : 'Mode foto profil'}
                  className="w-full px-3 py-2 text-xs font-semibold"
                  options={[
                    { value: 'preset', label: isEn ? 'LifeSync Avatars' : 'Avatar LifeSync' },
                    { value: 'upload', label: isEn ? 'Upload Photo' : 'Upload Foto' },
                  ]}
                />
              </div>
            </div>

            {avatarMode === 'preset' ? (
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 sm:gap-2 pt-1">
                {LIFESYNC_AVATARS.map((preset) => {
                  const selected = (form.avatarPreset || 'initials') === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectAvatarPreset(preset.id)}
                      className={`interactive-tile flex flex-col items-center gap-1.5 p-1.5 sm:p-2 rounded-2xl border cursor-pointer ${
                        selected
                          ? 'bg-white dark:bg-[#161A2E] border-[#746DF0] dark:border-[#9C96FB] ring-1 ring-[#746DF0]/40 shadow-xs'
                          : 'bg-white/65 dark:bg-[#161A2E]/65 border-[#DCE1F7] dark:border-[#293052] hover:border-[#BFC7EC] dark:hover:border-[#3B4470]'
                      }`}
                      title={isEn ? preset.labelEn : preset.label}
                    >
                      <UserAvatar
                        settings={{
                          userName: form.userName,
                          avatarType: 'preset',
                          avatarPreset: preset.id,
                        }}
                        sizeClass="w-9 h-9 sm:w-10 sm:h-10"
                        textClass="text-xs"
                      />
                      <span className="text-[10px] font-semibold text-[#4B5174] dark:text-[#BFC4E2] truncate w-full text-center">
                        {isEn ? preset.labelEn : preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-xs text-[#7C82A6] dark:text-[#858CB2]">
                  {isEn
                    ? 'Upload a JPG, PNG, or WebP photo for your profile.'
                    : 'Unggah foto JPG, PNG, atau WebP untuk dijadikan foto profil.'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="editorial-btn btn-edit px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{form.avatarPhoto ? (isEn ? 'Change Photo' : 'Ganti Foto') : (isEn ? 'Choose Photo' : 'Pilih Foto')}</span>
                  </button>
                  {form.avatarPhoto && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="editorial-btn btn-danger-soft px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Remove Photo' : 'Hapus Foto'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {photoError && (
              <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 rounded-2xl">
                {photoError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Display Name' : 'Nama'}
              </label>
              <input
                type="text"
                value={form.userName}
                onChange={(e) => setForm({ ...form, userName: e.target.value })}
                placeholder={isEn ? 'Your Name' : 'Nama Anda'}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Birthday' : 'Tanggal Ulang Tahun'}
              </label>
              <input
                type="date"
                value={form.birthday || ''}
                onChange={(e) => handleBirthdayChange(e.target.value)}
                className="editorial-input w-full px-3.5 py-2.5 text-sm"
              />
              {birthdayInfo && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#746DF0] dark:text-[#9C96FB]">
                  <span>
                    {birthdayInfo.isToday
                      ? isEn
                        ? 'Synced to Calendar · Today!'
                        : 'Tersinkron ke Kalender · Hari Ini!'
                      : isEn
                      ? `Synced to Calendar · In ${birthdayInfo.daysUntil}d`
                      : `Tersinkron ke Kalender · ${birthdayInfo.daysUntil} hari lagi`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveModule('calendar')}
                    className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline cursor-pointer"
                  >
                    <CalendarIcon className="w-3 h-3" />
                    <span>{isEn ? 'Open' : 'Buka'}</span>
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Theme' : 'Tema'}
              </label>
              <DropdownSelect
                value={form.theme === 'dark' ? 'dark' : 'light'}
                onChange={(val) => handleThemeChange(val === 'dark' ? 'dark' : 'light')}
                ariaLabel={isEn ? 'Theme' : 'Tema'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'light', label: isEn ? 'Light Mode' : 'Mode Terang' },
                  { value: 'dark', label: isEn ? 'Dark Mode' : 'Mode Gelap' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Language' : 'Bahasa'}
              </label>
              <DropdownSelect
                value={form.language || resolvedLanguage}
                onChange={(val) => handleLanguageChange(val as AppLanguage)}
                ariaLabel={isEn ? 'Language' : 'Bahasa'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'id', label: 'Bahasa Indonesia' },
                  { value: 'en', label: 'English' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Date Format' : 'Format Tanggal'}
              </label>
              <DropdownSelect
                value={form.dateFormat}
                onChange={(val) => {
                  const nextFmt = val as UserSettings['dateFormat'];
                  setForm({ ...form, dateFormat: nextFmt });
                  updateData((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, dateFormat: nextFmt },
                  }));
                }}
                ariaLabel={isEn ? 'Date Format' : 'Format Tanggal'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'D MMM YYYY', label: '9 Des 2026 / 9 Dec 2026' },
                  { value: 'DD/MM/YYYY', label: '09/12/2026' },
                  { value: 'MM/DD/YYYY', label: '12/09/2026' },
                  { value: 'YYYY-MM-DD', label: '2026-12-09' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Device Notifications' : 'Notifikasi Perangkat'}
              </label>
              <DropdownSelect
                value={form.deviceNotifications !== false ? 'on' : 'off'}
                onChange={(val) => void handleDeviceNotifChange(val === 'on')}
                ariaLabel={isEn ? 'Device Notifications' : 'Notifikasi Perangkat'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'on', label: isEn ? 'Enabled (All Alerts)' : 'Aktif (Semua Notifikasi)' },
                  { value: 'off', label: isEn ? 'Disabled' : 'Nonaktif' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1.5">
                {isEn ? 'Timer Alarm Sound' : 'Suara Alarm Timer'}
              </label>
              <DropdownSelect
                value={form.timerSound !== false ? 'on' : 'off'}
                onChange={(val) => handleTimerSoundChange(val === 'on')}
                ariaLabel={isEn ? 'Timer Alarm Sound' : 'Suara Alarm Timer'}
                className="w-full px-3.5 py-2.5 text-sm"
                options={[
                  { value: 'on', label: isEn ? 'On (30s Loud Alarm)' : 'Aktif (Alarm Keras 30 Detik)' },
                  { value: 'off', label: isEn ? 'Muted' : 'Senyap' },
                ]}
              />
            </div>
          </div>

          {/* Universal Notification Schedule */}
          <div className="rounded-2xl border border-[#CAC2F8]/75 dark:border-[#2E3460] bg-[#ECEAFF]/65 dark:bg-[#1E2142]/80 p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-bold text-[#534AD6] dark:text-[#B4AFFD]">
                  {isEn ? 'Daily Reminders' : 'Pengingat Harian'}
                </p>
                <p className="text-[11px] text-[#4B5174] dark:text-[#A3AADF] mt-0.5">
                  {isEn
                    ? 'Automatic reminders to log notes, money, habits, and tasks.'
                    : 'Pengingat otomatis untuk mencatat uang, catatan, kebiasaan, dan tugas.'}
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.universalReminderEnabled !== false}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  setForm((prev) => ({
                    ...prev,
                    universalReminderEnabled: enabled,
                    universalReminderAnchorDate: prev.universalReminderAnchorDate || getTodayISO(),
                  }));
                  updateData((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      universalReminderEnabled: enabled,
                      universalReminderAnchorDate: prev.settings.universalReminderAnchorDate || getTodayISO(),
                    },
                  }));
                }}
                aria-label={isEn ? 'Enable universal notifications' : 'Aktifkan notifikasi universal'}
                className="w-4 h-4 accent-[#746DF0] dark:accent-[#9C96FB] cursor-pointer shrink-0"
              />
            </div>

            {form.universalReminderEnabled !== false && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Send Frequency' : 'Frekuensi Pengiriman'}
                  </label>
                  <DropdownSelect
                    value={String(form.universalReminderIntervalDays || 1)}
                    onChange={(val) => {
                      const days = Math.max(1, Number(val) || 1);
                      const anchor = getTodayISO();
                      setForm((prev) => ({
                        ...prev,
                        universalReminderIntervalDays: days,
                        universalReminderAnchorDate: anchor,
                      }));
                      updateData((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          universalReminderIntervalDays: days,
                          universalReminderAnchorDate: anchor,
                        },
                      }));
                    }}
                    ariaLabel={isEn ? 'Send Frequency' : 'Frekuensi Pengiriman'}
                    className="w-full px-3 py-2 text-xs sm:text-sm font-medium"
                    options={[
                      { value: '1', label: isEn ? 'Every Day' : 'Setiap Hari' },
                      { value: '2', label: isEn ? 'Every 2 Days' : 'Setiap 2 Hari Sekali' },
                      { value: '3', label: isEn ? 'Every 3 Days' : 'Setiap 3 Hari Sekali' },
                      { value: '5', label: isEn ? 'Every 5 Days' : 'Setiap 5 Hari Sekali' },
                      { value: '7', label: isEn ? 'Every 7 Days (Weekly)' : 'Setiap 7 Hari Sekali' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {isEn ? 'Notification Time' : 'Jam Pengiriman'}
                  </label>
                  <input
                    type="time"
                    value={form.universalReminderTime || '09:00'}
                    onChange={(e) => {
                      const nextTime = e.target.value || '09:00';
                      setForm((prev) => ({ ...prev, universalReminderTime: nextTime }));
                      updateData((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, universalReminderTime: nextTime },
                      }));
                    }}
                    className="editorial-input w-full px-3 py-2 text-xs sm:text-sm"
                  />
                </div>
              </div>
            )}

            <p className="text-[11px] text-[#4B5174] dark:text-[#A3AADF] leading-relaxed">
              {isEn
                ? 'Calendar events with custom alert times keep their own schedule.'
                : 'Acara kalender yang sudah diatur jam pengingatnya sendiri tetap mengikuti jadwal khususnya.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTestNotification()}
                className="editorial-btn editorial-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>{isEn ? 'Test Device Notification' : 'Uji Notifikasi Perangkat'}</span>
              </button>

              <button
                type="button"
                onClick={handleTestAlarmSound}
                className="editorial-btn editorial-secondary px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <span>{isEn ? 'Test Loud Alarm' : 'Uji Suara Timer'}</span>
              </button>
            </div>

            <button
              type="submit"
              className="editorial-btn editorial-primary px-5 py-2.5 text-sm font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isEn ? 'Save' : 'Simpan'}</span>
            </button>
          </div>
        </form>

        {/* Right: Akun, Cadangan & Reset */}
        <div className="lg:col-span-5 min-w-0 space-y-5 sm:space-y-6">
          <div className="card-notes-vibrant p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                  {isEn ? 'Account' : 'Akun Saya'}
                </h3>
                <p className="text-xs text-[#6A7198] dark:text-[#8E95BD] mt-0.5">
                  {isAdmin
                    ? isEn
                      ? 'Signed in as Admin'
                      : 'Masuk sebagai Admin'
                    : isEn
                    ? `ID: ${accessGrant?.registrationId || 'Active'}`
                    : `ID: ${accessGrant?.registrationId || 'Aktif'}`}
                </p>
              </div>
              <span className="text-[11px] font-mono font-bold text-[#5E55E8] dark:text-[#B4AFFD]">
                {isAdmin ? 'ADMIN' : accessGrant?.registrationId || 'PRO'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveModule('admin')}
                  className="editorial-btn btn-edit px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Manage IDs' : 'Kelola ID'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void logout()}
                className="editorial-btn btn-danger-soft px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isEn ? 'Sign Out' : 'Keluar Akun'}</span>
              </button>
            </div>
          </div>

          <div className="card-summary-vibrant p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF]">
                {isEn ? 'Save & Restore Data' : 'Simpan & Pulihkan Data'}
              </h3>
              <p className="text-xs text-[#6A7198] dark:text-[#8E95BD] mt-1">
                {isEn
                  ? 'Download a report or keep a personal backup file.'
                  : 'Unduh laporan rapi atau simpan cadangan data Anda.'}
              </p>
            </div>

            <div className="rounded-2xl border border-white/80 dark:border-white/10 bg-white/75 dark:bg-[#1D223B]/80 p-4 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <FileSpreadsheet className="w-4 h-4 text-[#0D9D8E] dark:text-[#6DE2D5] shrink-0 mt-0.5" />
                <p className="text-[#4B5174] dark:text-[#BFC4E2] leading-relaxed">
                  <strong className="text-[#14162D] dark:text-[#F0F2FF]">Excel (.xlsx):</strong>{' '}
                  {isEn
                    ? 'Clean report ready to open or print.'
                    : 'Laporan rapi untuk dibaca atau dicetak.'}
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <FileJson className="w-4 h-4 text-[#3B9EE8] dark:text-[#87BAFA] shrink-0 mt-0.5" />
                <p className="text-[#4B5174] dark:text-[#BFC4E2] leading-relaxed">
                  <strong className="text-[#14162D] dark:text-[#F0F2FF]">Backup (.json):</strong>{' '}
                  {isEn
                    ? 'Restore all your data anytime.'
                    : 'File cadangan untuk memulihkan seluruh data.'}
                </p>
              </div>
            </div>

            {importError && (
              <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 rounded-2xl">
                {importError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleExportXlsx}
                className="editorial-btn btn-export sm:col-span-2 lg:col-span-1 xl:col-span-2 w-full px-4 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isEn ? 'Download Excel (.xlsx)' : 'Unduh Excel (.xlsx)'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="editorial-btn btn-export-soft w-full px-4 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isEn ? 'Save Backup' : 'Simpan Cadangan'}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="editorial-btn btn-export-soft w-full px-4 py-2.5 text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{isEn ? 'Restore Backup' : 'Pulihkan Data'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          <div className="card-calendar-vibrant border-[#F5BED0] dark:border-[#532B43] p-5 sm:p-6 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#B83259] dark:text-[#F69AB6]">
                {isEn ? 'Clear All Data' : 'Hapus Semua Data'}
              </h3>
              <p className="text-xs text-[#6A7198] dark:text-[#8E95BD] mt-0.5">
                {isEn ? 'Start fresh from empty workspace' : 'Kosongkan isi akun dan mulai dari awal'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="editorial-btn btn-danger px-4 py-2 text-xs font-semibold cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isEn ? 'Reset' : 'Kosongkan'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
