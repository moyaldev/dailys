import React, { useMemo, useState } from 'react';
import { BellRing } from 'lucide-react';
import { ReminderConfig, ReminderLeadTime, ReminderRepeat } from '../../types/lifesync';
import { AppLanguage } from '../../utils/i18n';
import {
  getDeviceNotificationPermission,
  requestDeviceNotificationPermission,
  unlockAlarmAudio,
} from '../../utils/deviceNotifications';
import { computeEffectiveReminderTrigger } from '../../utils/reminders';
import { DropdownSelect } from './DropdownSelect';

interface ReminderFieldsProps {
  value: ReminderConfig;
  onChange: (next: ReminderConfig) => void;
  lang: AppLanguage;
  fallbackDate?: string;
  fallbackTime?: string;
  hideDate?: boolean;
}

const WEEKDAY_ITEMS = [
  { val: 1, id: 'Sen', en: 'Mon' },
  { val: 2, id: 'Sel', en: 'Tue' },
  { val: 3, id: 'Rab', en: 'Wed' },
  { val: 4, id: 'Kam', en: 'Thu' },
  { val: 5, id: 'Jum', en: 'Fri' },
  { val: 6, id: 'Sab', en: 'Sat' },
  { val: 0, id: 'Min', en: 'Sun' },
];

export const ReminderFields: React.FC<ReminderFieldsProps> = ({
  value,
  onChange,
  lang,
  fallbackDate = '',
  fallbackTime = '09:00',
  hideDate = false,
}) => {
  const isEn = lang === 'en';
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getDeviceNotificationPermission()
  );
  const leadTime: ReminderLeadTime = value.leadTime || 'at_time';
  const hasBaseSchedule = Boolean(fallbackDate && /^\d{4}-\d{2}-\d{2}$/.test(fallbackDate));
  const showDateAndTimeInputs = leadTime === 'custom' || !hasBaseSchedule;
  const effectiveDate = value.date || fallbackDate;
  const effectiveTime = value.time || fallbackTime || '09:00';
  const daysOfWeek = value.daysOfWeek || [];

  const triggerPreview = useMemo(() => {
    if (!value.enabled) return null;
    if (leadTime === 'custom') {
      if (!effectiveDate) return null;
      return { dateISO: effectiveDate, timeHHMM: effectiveTime };
    }
    if (!hasBaseSchedule) return null;
    return computeEffectiveReminderTrigger(
      { ...value, enabled: true, leadTime },
      fallbackDate,
      fallbackTime || effectiveTime
    );
  }, [value, leadTime, hasBaseSchedule, fallbackDate, fallbackTime, effectiveDate, effectiveTime]);

  const handleToggleEnabled = (enabled: boolean) => {
    const defaultDay = effectiveDate
      ? new Date(`${effectiveDate}T00:00:00`).getDay()
      : new Date().getDay();
    onChange({
      ...value,
      enabled,
      leadTime: value.leadTime || 'at_time',
      date: effectiveDate,
      time: effectiveTime,
      daysOfWeek:
        value.repeat === 'weekly' && daysOfWeek.length === 0
          ? [defaultDay]
          : value.daysOfWeek,
    });
    if (enabled) {
      unlockAlarmAudio();
      if (getDeviceNotificationPermission() === 'default') {
        void requestDeviceNotificationPermission().then((p) => setPerm(p));
      } else {
        setPerm(getDeviceNotificationPermission());
      }
    }
  };

  const handleLeadTimeChange = (nextLead: ReminderLeadTime) => {
    if (nextLead === 'custom') {
      const computed = hasBaseSchedule
        ? computeEffectiveReminderTrigger({ ...value, enabled: true }, fallbackDate, fallbackTime || effectiveTime)
        : null;
      onChange({
        ...value,
        leadTime: 'custom',
        date: value.date || computed?.dateISO || fallbackDate,
        time: value.time || computed?.timeHHMM || fallbackTime || '09:00',
      });
      return;
    }
    onChange({
      ...value,
      leadTime: nextLead,
      date: fallbackDate || value.date,
      time: fallbackTime || value.time || '09:00',
    });
  };

  const handleRepeatChange = (repeat: ReminderRepeat) => {
    const defaultDay = effectiveDate
      ? new Date(`${effectiveDate}T00:00:00`).getDay()
      : new Date().getDay();
    onChange({
      ...value,
      repeat,
      daysOfWeek:
        repeat === 'weekly'
          ? daysOfWeek.length > 0
            ? daysOfWeek
            : [defaultDay]
          : value.daysOfWeek,
    });
  };

  const toggleDay = (dayVal: number) => {
    const exists = daysOfWeek.includes(dayVal);
    const next = exists
      ? daysOfWeek.filter((d) => d !== dayVal)
      : [...daysOfWeek, dayVal].sort((a, b) => a - b);
    if (next.length === 0) return;
    onChange({ ...value, daysOfWeek: next });
  };

  const formatPreviewDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return iso;
    return new Date(y, m - 1, d).toLocaleDateString(isEn ? 'en-US' : 'id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="rounded-2xl border border-[#CAC5FB] dark:border-[#383B73] bg-[#F3F5FF]/90 dark:bg-[#1D203E]/85 p-3.5 space-y-3">
      <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#4D45C7] dark:text-[#A5A1FA]">
          <BellRing className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isEn ? 'Device Notification Schedule' : 'Jadwal Notifikasi Perangkat'}
          </span>
        </span>
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => handleToggleEnabled(e.target.checked)}
          className="w-4 h-4 accent-[#746DF0] dark:accent-[#827BF5] cursor-pointer"
        />
      </label>

      {value.enabled && (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Notify Before / Timing' : 'Waktu Muncul Notifikasi'}
              </label>
              <DropdownSelect
                value={leadTime}
                onChange={(val) => handleLeadTimeChange(val as ReminderLeadTime)}
                ariaLabel={isEn ? 'Notify Before / Timing' : 'Waktu Muncul Notifikasi'}
                className="w-full px-2.5 py-1.5 text-xs sm:text-sm font-medium"
                options={[
                  { value: 'at_time', label: isEn ? 'At scheduled time' : 'Tepat saat jadwal dimulai' },
                  { value: '15m', label: isEn ? '15 minutes before' : '15 menit sebelumnya' },
                  { value: '30m', label: isEn ? '30 minutes before' : '30 menit sebelumnya' },
                  { value: '1h', label: isEn ? '1 hour before' : '1 jam sebelumnya' },
                  { value: '2h', label: isEn ? '2 hours before' : '2 jam sebelumnya' },
                  { value: '1d', label: isEn ? '1 day before' : '1 hari sebelumnya' },
                  { value: '2d', label: isEn ? '2 days before' : '2 hari sebelumnya' },
                  { value: '1w', label: isEn ? '1 week before' : '1 minggu sebelumnya' },
                  { value: 'custom', label: isEn ? 'Custom date & time' : 'Atur tanggal & jam sendiri' },
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                {isEn ? 'Repeat' : 'Pengulangan'}
              </label>
              <DropdownSelect
                value={value.repeat}
                onChange={(val) => handleRepeatChange(val as ReminderRepeat)}
                ariaLabel={isEn ? 'Repeat' : 'Pengulangan'}
                className="w-full px-2.5 py-1.5 text-xs sm:text-sm font-medium"
                options={[
                  { value: 'once', label: isEn ? 'Once' : 'Sekali' },
                  { value: 'daily', label: isEn ? 'Daily' : 'Setiap Hari' },
                  { value: 'weekly', label: isEn ? 'Weekly (Pick Days)' : 'Mingguan (Pilih Hari)' },
                  { value: 'monthly', label: isEn ? 'Monthly' : 'Setiap Bulan' },
                  { value: 'yearly', label: isEn ? 'Yearly' : 'Setiap Tahun' },
                ]}
              />
            </div>
          </div>

          {showDateAndTimeInputs && (
            <div className={`grid gap-2.5 ${hideDate ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
              {!hideDate && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                    {value.repeat === 'once'
                      ? isEn
                        ? 'Notify Date'
                        : 'Tanggal Notifikasi'
                      : isEn
                      ? 'Start Date'
                      : 'Mulai Tanggal'}
                  </label>
                  <input
                    type="date"
                    value={effectiveDate}
                    onChange={(e) => onChange({ ...value, date: e.target.value })}
                    className="editorial-input w-full px-2.5 py-1.5 text-xs sm:text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#4B5174] dark:text-[#BFC4E2] mb-1">
                  {isEn ? 'Notify Time' : 'Jam Notifikasi'}
                </label>
                <input
                  type="time"
                  value={effectiveTime}
                  onChange={(e) => onChange({ ...value, time: e.target.value })}
                  className="editorial-input w-full px-2.5 py-1.5 text-xs sm:text-sm"
                  required
                />
              </div>
            </div>
          )}

          {value.repeat === 'weekly' && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-[#4B5174] dark:text-[#BFC4E2]">
                {isEn ? 'Notify on Days' : 'Munculkan di Hari'}
              </p>
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAY_ITEMS.map((d) => {
                  const active = daysOfWeek.includes(d.val);
                  return (
                    <button
                      key={d.val}
                      type="button"
                      onClick={() => toggleDay(d.val)}
                      className={`py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer border ${
                        active
                          ? 'bg-gradient-to-br from-[#746DF0] to-[#4FB4D6] text-white border-transparent shadow-2xs'
                          : 'bg-white dark:bg-[#161A2E] text-[#4B5174] dark:text-[#BFC4E2] border-[#DCE1F7] dark:border-[#293052] hover:border-[#746DF0]/50'
                      }`}
                    >
                      {isEn ? d.en : d.id}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {triggerPreview && (
            <div className="rounded-xl bg-white/85 dark:bg-[#161A2E] border border-[#CAC5FB] dark:border-[#383B73] px-3 py-2 text-[11px] font-medium text-[#4D45C7] dark:text-[#A5A1FA]">
              {isEn ? 'Will notify device at: ' : 'Notifikasi perangkat akan muncul: '}
              <span className="font-bold tabular-nums">
                {formatPreviewDate(triggerPreview.dateISO)} · {triggerPreview.timeHHMM}
              </span>
              {!hasBaseSchedule ? '' : isEn ? ' (independent from universal schedule)' : ' (mandiri, tidak ikut jadwal universal)'}
            </div>
          )}

          {perm === 'denied' ? (
            <p className="text-[11px] text-[#E24A72] dark:text-[#F69AB6] leading-relaxed">
              {isEn
                ? 'Device notification permission is blocked in your browser. Enable it in site settings to receive alerts.'
                : 'Izin notifikasi perangkat diblokir di browser. Aktifkan izin notifikasi pada pengaturan situs.'}
            </p>
          ) : (
            <p className="text-[11px] text-[#7C82A6] dark:text-[#858CB2] leading-relaxed">
              {isEn
                ? 'Alerts will be dispatched to your device and recorded in bell history at this exact schedule.'
                : 'Notifikasi akan dikirim langsung ke perangkat dan tersimpan di riwayat lonceng sesuai jadwal ini.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
