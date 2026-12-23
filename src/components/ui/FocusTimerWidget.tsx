import React, { useState } from 'react';
import { Bell, BellOff, Check, Edit2, Pause, Play, Plus, RotateCcw, SlidersHorizontal, Timer, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { useLifeSync } from '../../context/LifeSyncContext';
import { FocusPreset } from '../../types/lifesync';
import { generateId, getDefaultFocusPresets } from '../../utils/storage';
import {
  getDeviceNotificationPermission,
  isDeviceNotificationSupported,
  requestDeviceNotificationPermission,
  unlockAlarmAudio,
} from '../../utils/deviceNotifications';
import { Modal } from './Modal';
import { DropdownSelect } from './DropdownSelect';

export const FocusTimerWidget: React.FC<{ compact?: boolean; className?: string }> = ({
  compact = false,
  className = '',
}) => {
  const {
    data,
    resolvedLanguage,
    updateData,
    showToast,
    dismissToast,
    focusTimer,
    timerAlarmRinging,
    stopTimerAlarm,
    startFocusTimer,
    pauseFocusTimer,
    resumeFocusTimer,
    resetFocusTimer,
    completeFocusNow,
  } = useLifeSync();

  const isEn = resolvedLanguage === 'en';
  const defaultPresets = getDefaultFocusPresets(resolvedLanguage);
  const presets: FocusPreset[] =
    data.settings.focusPresets && data.settings.focusPresets.length > 0
      ? data.settings.focusPresets
      : defaultPresets;

  const displayPresetLabel = (p: FocusPreset): string => {
    if (!isEn) return p.label;
    if (p.id === 'preset-25') return 'Focus 25m';
    if (p.id === 'preset-50') return 'Focus 50m';
    if (p.id === 'preset-5') return 'Break 5m';
    return p.label;
  };

  const displayTimerLabel = (rawLabel: string): string => {
    if (isEn) {
      if (rawLabel === 'Sesi Fokus') return 'Focus Session';
      if (rawLabel === 'Istirahat Singkat') return 'Short Break';
      if (rawLabel === 'Fokus 25m') return 'Focus 25m';
      if (rawLabel === 'Fokus 50m') return 'Focus 50m';
      if (rawLabel === 'Istirahat 5m') return 'Break 5m';
      return rawLabel;
    }
    if (rawLabel === 'Focus Session') return 'Sesi Fokus';
    if (rawLabel === 'Short Break') return 'Istirahat Singkat';
    if (rawLabel === 'Focus 25m') return 'Fokus 25m';
    if (rawLabel === 'Focus 50m') return 'Fokus 50m';
    if (rawLabel === 'Break 5m') return 'Istirahat 5m';
    return rawLabel;
  };

  const [customMinutes, setCustomMinutes] = useState('25');
  const [customLabel, setCustomLabel] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<FocusPreset | null>(null);
  const [presetForm, setPresetForm] = useState({
    label: '',
    minutes: '25',
    mode: 'focus' as FocusPreset['mode'],
  });

  const mins = String(Math.floor(focusTimer.secondsLeft / 60)).padStart(2, '0');
  const secs = String(focusTimer.secondsLeft % 60).padStart(2, '0');
  const totalMins = Math.max(1, Math.round(focusTimer.totalSeconds / 60));
  const pct = Math.round(((focusTimer.totalSeconds - focusTimer.secondsLeft) / Math.max(1, focusTimer.totalSeconds)) * 100);

  const applyCustomDuration = (e: React.FormEvent) => {
    e.preventDefault();
    const m = Math.max(1, Math.min(240, Number(customMinutes) || 25));
    const lbl = customLabel.trim() || (isEn ? `Focus ${m} min` : `Fokus ${m} menit`);
    resetFocusTimer(m, 'focus', lbl);
    showToast(isEn ? `Focus timer set to ${m} minutes.` : `Waktu fokus diatur ke ${m} menit.`);
  };

  const openPresetCreate = () => {
    setEditingPreset(null);
    setPresetForm({ label: '', minutes: '30', mode: 'focus' });
    setPresetModalOpen(true);
  };

  const openPresetEdit = (p: FocusPreset) => {
    setEditingPreset(p);
    setPresetForm({ label: displayPresetLabel(p), minutes: String(p.minutes), mode: p.mode });
    setPresetModalOpen(true);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const minutes = Math.max(1, Math.min(240, Number(presetForm.minutes) || 25));
    const label =
      presetForm.label.trim() ||
      (presetForm.mode === 'break'
        ? isEn
          ? `Break ${minutes}m`
          : `Istirahat ${minutes}m`
        : isEn
        ? `Focus ${minutes}m`
        : `Fokus ${minutes}m`);

    if (editingPreset) {
      const nextList = presets.map((p) =>
        p.id === editingPreset.id ? { ...p, label, minutes, mode: presetForm.mode } : p
      );
      updateData((prev) => ({
        ...prev,
        settings: { ...prev.settings, focusPresets: nextList },
      }));
      if (Math.round(focusTimer.totalSeconds / 60) === editingPreset.minutes && !focusTimer.running) {
        resetFocusTimer(minutes, presetForm.mode, label);
      }
      showToast(isEn ? 'Focus preset updated.' : 'Pilihan waktu fokus diperbarui.');
    } else {
      const created: FocusPreset = { id: generateId(), label, minutes, mode: presetForm.mode };
      updateData((prev) => ({
        ...prev,
        settings: { ...prev.settings, focusPresets: [...presets, created] },
      }));
      showToast(isEn ? 'Focus preset added.' : 'Pilihan waktu fokus ditambahkan.');
    }
    setEditingPreset(null);
    setPresetForm({ label: '', minutes: '25', mode: 'focus' });
  };

  const handleDeletePreset = (p: FocusPreset) => {
    if (presets.length <= 1) {
      showToast(isEn ? 'At least 1 timer preset is required.' : 'Minimal harus ada 1 pilihan waktu.', 'error');
      return;
    }
    const deletedIndex = presets.findIndex((x) => x.id === p.id);
    const nextList = presets.filter((x) => x.id !== p.id);
    const pLabel = displayPresetLabel(p);
    updateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, focusPresets: nextList },
    }));
    const tid = showToast(isEn ? `Preset "${pLabel}" deleted` : `Pilihan "${pLabel}" dihapus`, 'info', {
      durationMs: 7000,
      action: {
        label: isEn ? 'Undo' : 'Urungkan',
        onClick: () => {
          dismissToast(tid);
          updateData((prev) => {
            const current = prev.settings.focusPresets || defaultPresets;
            if (current.some((x) => x.id === p.id)) return prev;
            const copy = [...current];
            const insertAt = deletedIndex >= 0 && deletedIndex <= copy.length ? deletedIndex : copy.length;
            copy.splice(insertAt, 0, p);
            return {
              ...prev,
              settings: { ...prev.settings, focusPresets: copy },
            };
          });
          showToast(isEn ? `"${pLabel}" restored.` : `"${pLabel}" dipulihkan.`, 'success');
        },
      },
    });
  };

  const isBreak = focusTimer.mode === 'break';
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - pct / 100);

  if (compact) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#ECEBFF] dark:bg-[#222449] border border-[#C8C4FA] dark:border-[#3A3D73] text-xs">
        <Timer className="w-3.5 h-3.5 text-[#625BE2] dark:text-[#9C96FB]" />
        <span className="font-mono font-semibold text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
          {mins}:{secs}
        </span>
        <button
          type="button"
          onClick={() => {
            unlockAlarmAudio();
            if (focusTimer.running) {
              pauseFocusTimer();
            } else {
              if (data.settings.deviceNotifications !== false && getDeviceNotificationPermission() === 'default') {
                void requestDeviceNotificationPermission();
              }
              resumeFocusTimer();
            }
          }}
          className="p-0.5 text-[#14162D] dark:text-[#F0F2FF] hover:opacity-75 cursor-pointer"
          aria-label={
            focusTimer.running
              ? isEn
                ? 'Pause timer'
                : 'Jeda timer'
              : isEn
              ? 'Resume timer'
              : 'Lanjutkan timer'
          }
        >
          {focusTimer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>
      </div>
    );
  }

  const matchedPreset = presets.find(
    (p) => totalMins === p.minutes && (focusTimer.mode === 'break') === (p.mode === 'break')
  );
  const timerSoundEnabled = data.settings.timerSound !== false;
  const deviceNotifEnabled = data.settings.deviceNotifications !== false;
  const deviceNotifSupported = isDeviceNotificationSupported();

  const handleToggleSound = () => {
    unlockAlarmAudio();
    const next = !timerSoundEnabled;
    updateData((prev) => ({
      ...prev,
      settings: { ...prev.settings, timerSound: next },
    }));
    showToast(
      next
        ? isEn
          ? 'Timer alarm sound enabled.'
          : 'Suara alarm timer diaktifkan.'
        : isEn
        ? 'Timer alarm sound muted.'
        : 'Suara alarm timer dimatikan.',
      'info'
    );
  };

  const handleToggleDeviceNotif = async () => {
    unlockAlarmAudio();
    if (!deviceNotifSupported) {
      showToast(
        isEn ? 'Device notifications are not supported by this browser.' : 'Notifikasi perangkat tidak didukung browser ini.',
        'error'
      );
      return;
    }
    if (!deviceNotifEnabled) {
      const perm = await requestDeviceNotificationPermission();
      updateData((prev) => ({
        ...prev,
        settings: { ...prev.settings, deviceNotifications: perm === 'granted' },
      }));
      if (perm === 'granted') {
        showToast(isEn ? 'Live timer notification enabled for this device.' : 'Notifikasi timer ke perangkat diaktifkan.', 'success');
      } else {
        showToast(
          isEn ? 'Allow notification permission in browser settings.' : 'Izinkan notifikasi di pengaturan browser Anda.',
          'error'
        );
      }
    } else {
      updateData((prev) => ({
        ...prev,
        settings: { ...prev.settings, deviceNotifications: false },
      }));
      showToast(isEn ? 'Device timer notifications paused.' : 'Notifikasi timer ke perangkat dijeda.', 'info');
    }
  };

  return (
    <div className={`card-notes-vibrant p-5 sm:p-6 space-y-4 sm:space-y-5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div
            className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold ${
              isBreak
                ? 'text-[#0D6B63] dark:text-[#6CD8CE]'
                : 'text-[#1D4ED8] dark:text-[#82B6FA]'
            }`}
          >
            <Timer className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isBreak ? (isEn ? 'Break' : 'Istirahat') : isEn ? 'Focus' : 'Fokus'} · {totalMins}{' '}
              {isEn ? 'min' : 'mnt'}
            </span>
          </div>
          <h3 className="font-display text-sm sm:text-base font-bold text-[#14162D] dark:text-[#F0F2FF] mt-0.5 truncate">
            {displayTimerLabel(focusTimer.label)}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleSound}
            className={`editorial-btn w-8 h-8 p-0 cursor-pointer ${
              timerSoundEnabled ? 'btn-income-soft' : 'editorial-secondary opacity-75'
            }`}
            title={
              timerSoundEnabled
                ? isEn
                  ? 'Alarm sound ON (click to mute)'
                  : 'Suara alarm AKTIF (klik untuk senyapkan)'
                : isEn
                ? 'Alarm sound OFF (click to enable)'
                : 'Suara alarm MATI (klik untuk aktifkan)'
            }
            aria-label={isEn ? 'Toggle timer alarm sound' : 'Aktif/matikan suara alarm timer'}
          >
            {timerSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void handleToggleDeviceNotif()}
            className={`editorial-btn w-8 h-8 p-0 cursor-pointer ${
              deviceNotifEnabled && getDeviceNotificationPermission() === 'granted'
                ? 'btn-restore-soft'
                : 'editorial-secondary'
            }`}
            title={
              isEn ? 'Device live timer notification' : 'Notifikasi timer ke perangkat'
            }
            aria-label={isEn ? 'Toggle device timer notification' : 'Aktif/matikan notifikasi timer perangkat'}
          >
            {deviceNotifEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={openPresetCreate}
            className="editorial-btn btn-edit w-8 h-8 p-0 shrink-0 cursor-pointer"
            title={isEn ? 'Manage timer presets' : 'Kelola pilihan waktu'}
            aria-label={isEn ? 'Manage timer presets' : 'Kelola pilihan waktu'}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Preset Duration Dropdown */}
      <div>
        <label className="sr-only" htmlFor="focus-preset-select">
          {isEn ? 'Select timer preset' : 'Pilih durasi timer'}
        </label>
        <DropdownSelect
          id="focus-preset-select"
          value={matchedPreset ? matchedPreset.id : 'custom'}
          onChange={(val) => {
            const found = presets.find((p) => p.id === val);
            if (!found) return;
            setCustomMinutes(String(found.minutes));
            resetFocusTimer(found.minutes, found.mode, displayPresetLabel(found));
          }}
          ariaLabel={isEn ? 'Select timer preset' : 'Pilih durasi timer'}
          className="w-full px-3.5 py-2.5 text-xs font-semibold"
          options={[
            ...presets.map((p) => {
              const lbl = displayPresetLabel(p);
              const modeTag = p.mode === 'break' ? (isEn ? 'Break' : 'Istirahat') : isEn ? 'Focus' : 'Fokus';
              return {
                value: p.id,
                label: `${lbl} · ${p.minutes} ${isEn ? 'min' : 'mnt'} (${modeTag})`,
              };
            }),
            ...(!matchedPreset
              ? [
                  {
                    value: 'custom',
                    label: `${displayTimerLabel(focusTimer.label)} · ${totalMins} ${isEn ? 'min' : 'mnt'}`,
                  },
                ]
              : []),
          ]}
        />
      </div>

      {/* Main Countdown & Live Circular Ring */}
      <div
        className={`rounded-2xl border px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 transition-colors duration-200 ${
          isBreak
            ? 'bg-gradient-to-r from-[#E6F8FC] to-[#ECEBFF] dark:from-[#15283C] dark:to-[#1E2242] border-[#B4E0EE] dark:border-[#284D6B]'
            : 'bg-gradient-to-r from-[#EFF0FF] to-[#E6F4FE] dark:from-[#1C1F3E] dark:to-[#162742] border-[#CCC9FA] dark:border-[#323A6E]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-12 h-12 sm:w-14 sm:h-14 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 54 54" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle
                cx="27"
                cy="27"
                r={ringRadius}
                fill="none"
                className={isBreak ? 'stroke-[#2CB5B0]/20 dark:stroke-[#58C2E4]/20' : 'stroke-[#746DF0]/20 dark:stroke-[#9C96FB]/20'}
                strokeWidth="4.5"
              />
              <circle
                cx="27"
                cy="27"
                r={ringRadius}
                fill="none"
                stroke={isBreak ? '#2799D6' : '#746DF0'}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-300"
              />
            </svg>
            <span
              className={`absolute font-mono text-[10px] sm:text-[11px] font-bold tabular-nums ${
                isBreak ? 'text-[#166596] dark:text-[#7AC7F8]' : 'text-[#4D45C7] dark:text-[#A5A1FA]'
              }`}
            >
              {pct}%
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-[#14162D] dark:text-[#F0F2FF] tabular-nums">
            {mins}:{secs}
          </div>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {focusTimer.running ? (
            <button
              type="button"
              onClick={pauseFocusTimer}
              className={`editorial-btn w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer ${
                isBreak ? 'btn-restore' : 'btn-focus'
              }`}
              aria-label={isEn ? 'Pause timer' : 'Jeda timer'}
              title={isEn ? 'Pause' : 'Jeda'}
            >
              <Pause className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                unlockAlarmAudio();
                if (data.settings.deviceNotifications !== false && getDeviceNotificationPermission() === 'default') {
                  void requestDeviceNotificationPermission();
                }
                if (focusTimer.secondsLeft === focusTimer.totalSeconds) {
                  startFocusTimer({
                    taskId: focusTimer.taskId,
                    label: focusTimer.label,
                    minutes: totalMins,
                    mode: focusTimer.mode,
                  });
                } else {
                  resumeFocusTimer();
                }
              }}
              className={`editorial-btn w-9 h-9 sm:w-10 sm:h-10 p-0 cursor-pointer ${
                isBreak ? 'btn-restore' : 'btn-focus'
              }`}
              aria-label={isEn ? 'Start timer' : 'Mulai timer'}
              title={isEn ? 'Start' : 'Mulai'}
            >
              <Play className="w-4 h-4" />
            </button>
          )}
          {focusTimer.secondsLeft < focusTimer.totalSeconds && focusTimer.mode !== 'break' && (
            <button
              type="button"
              onClick={completeFocusNow}
              title={isEn ? 'Save focus session now' : 'Simpan sesi fokus sekarang'}
              className="editorial-btn btn-income-soft w-8 h-8 sm:w-9 sm:h-9 p-0 cursor-pointer"
              aria-label={isEn ? 'Finish & save' : 'Selesaikan & simpan'}
            >
              <Check className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => resetFocusTimer()}
            className="editorial-btn btn-restore-soft w-8 h-8 sm:w-9 sm:h-9 p-0 cursor-pointer"
            aria-label={isEn ? 'Reset timer' : 'Ulangi timer'}
            title={isEn ? 'Reset timer' : 'Ulangi timer'}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {timerAlarmRinging && (
        <button
          type="button"
          onClick={stopTimerAlarm}
          className="w-full editorial-btn btn-danger px-4 py-2.5 text-xs font-bold cursor-pointer justify-center animate-pulse"
        >
          <VolumeX className="w-4 h-4 shrink-0" />
          <span>{isEn ? 'Stop Timer Alarm Sound' : 'Matikan Suara Alarm Timer'}</span>
        </button>
      )}

      {/* Toggleable Custom Duration */}
      <div className="pt-3 border-t border-[#DCE1F7] dark:border-[#293052]">
        {!showCustom ? (
          <button
            type="button"
            onClick={() => setShowCustom(true)}
            className="text-xs font-semibold text-[#7C82A6] hover:text-[#14162D] dark:text-[#858CB2] dark:hover:text-[#F0F2FF] cursor-pointer"
          >
            {isEn ? '+ Set custom duration' : '+ Atur waktu sendiri'}
          </button>
        ) : (
          <form onSubmit={applyCustomDuration} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder={isEn ? 'Session label...' : 'Nama kegiatan...'}
              className="editorial-input flex-1 min-w-[120px] px-3 py-1.5 text-xs"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="1"
                max="240"
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                className="editorial-input w-16 px-2 py-1.5 text-xs font-mono text-center"
                aria-label={isEn ? 'Duration in minutes' : 'Durasi menit'}
              />
              <span className="text-[11px] text-[#7C82A6] dark:text-[#858CB2]">{isEn ? 'min' : 'mnt'}</span>
              <button
                type="submit"
                className="editorial-btn btn-restore-soft w-8 h-8 p-0 cursor-pointer shrink-0"
                aria-label={isEn ? 'Apply duration' : 'Pakai durasi'}
                title={isEn ? 'Apply' : 'Pakai'}
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowCustom(false)}
                className="editorial-btn editorial-secondary w-8 h-8 p-0 cursor-pointer shrink-0"
                aria-label={isEn ? 'Close' : 'Tutup'}
                title={isEn ? 'Close' : 'Tutup'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        )}
      </div>

      {/* CRUD Modal for Timer Presets */}
      <Modal
        open={presetModalOpen}
        onClose={() => setPresetModalOpen(false)}
        title={isEn ? 'Manage Focus Timer Presets' : 'Kelola Pilihan Waktu Fokus'}
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF]">
              {isEn ? 'Current Presets' : 'Daftar Pilihan Saat Ini'}
            </p>
            <div className="divide-y divide-[#DCE1F7] dark:divide-[#293052] paper-well overflow-hidden">
              {presets.map((p) => {
                const lbl = displayPresetLabel(p);
                return (
                  <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#14162D] dark:text-[#F0F2FF]">{lbl}</p>
                      <p className="text-[#7C82A6] dark:text-[#858CB2] tabular-nums">
                        {p.minutes} {isEn ? 'minutes' : 'menit'} ·{' '}
                        {p.mode === 'break' ? (isEn ? 'Break' : 'Istirahat') : isEn ? 'Focus' : 'Fokus'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openPresetEdit(p)}
                        className="btn-edit-icon w-7 h-7 cursor-pointer"
                        aria-label={isEn ? `Edit ${lbl}` : `Ubah ${lbl}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(p)}
                        className="btn-danger-ghost w-7 h-7 cursor-pointer"
                        aria-label={isEn ? `Delete ${lbl}` : `Hapus ${lbl}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSavePreset} className="space-y-4 pt-4 border-t border-[#DCE1F7] dark:border-[#293052]">
            <p className="text-xs font-semibold text-[#14162D] dark:text-[#F0F2FF]">
              {editingPreset
                ? isEn
                  ? `Edit Preset: ${displayPresetLabel(editingPreset)}`
                  : `Ubah Pilihan: ${editingPreset.label}`
                : isEn
                ? 'Add New Preset'
                : 'Tambah Pilihan Baru'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={presetForm.label}
                onChange={(e) => setPresetForm({ ...presetForm, label: e.target.value })}
                placeholder={isEn ? 'Name (e.g. Study 45m)' : 'Nama (contoh: Belajar 45m)'}
                className="editorial-input sm:col-span-1 px-3 py-2 text-xs"
              />
              <input
                type="number"
                min="1"
                max="240"
                value={presetForm.minutes}
                onChange={(e) => setPresetForm({ ...presetForm, minutes: e.target.value })}
                placeholder={isEn ? 'Minutes' : 'Menit'}
                className="editorial-input px-3 py-2 text-xs font-mono"
                required
              />
              <DropdownSelect
                value={presetForm.mode}
                onChange={(val) => setPresetForm({ ...presetForm, mode: val as FocusPreset['mode'] })}
                ariaLabel={isEn ? 'Timer mode' : 'Mode waktu'}
                className="w-full px-3 py-2 text-xs"
                options={[
                  { value: 'focus', label: isEn ? 'Focus Time' : 'Waktu Fokus' },
                  { value: 'break', label: isEn ? 'Break Time' : 'Waktu Istirahat' },
                ]}
              />
            </div>
            <div className="flex justify-end gap-2">
              {editingPreset && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPreset(null);
                    setPresetForm({ label: '', minutes: '25', mode: 'focus' });
                  }}
                  className="editorial-btn editorial-secondary px-3 py-1.5 text-xs cursor-pointer"
                >
                  {isEn ? 'Cancel Edit' : 'Batal Ubah'}
                </button>
              )}
              <button
                type="submit"
                className="editorial-btn editorial-primary px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {editingPreset
                    ? isEn
                      ? 'Save Changes'
                      : 'Simpan Perubahan'
                    : isEn
                    ? 'Add Preset'
                    : 'Tambah Pilihan'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
};
