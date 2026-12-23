import React, { useEffect } from 'react';
import { BellRing, VolumeX } from 'lucide-react';
import { useLifeSync } from '../../context/LifeSyncContext';

export const AlarmStopBanner: React.FC = () => {
  const { timerAlarmRinging, stopTimerAlarm, resolvedLanguage } = useLifeSync();
  const isEn = resolvedLanguage === 'en';

  useEffect(() => {
    if (!timerAlarmRinging) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopTimerAlarm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [timerAlarmRinging, stopTimerAlarm]);

  if (!timerAlarmRinging) return null;

  return (
    <div
      role="alert"
      className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-[85] flex items-center gap-2.5 pl-4 pr-1.5 py-1.5 rounded-full bg-gradient-to-r from-[#E53E51] to-[#D93446] text-white border border-white/30 shadow-[0_14px_34px_-8px_rgba(229,62,81,0.58)]"
    >
      <BellRing className="w-4 h-4 shrink-0 animate-pulse" />
      <span className="text-xs font-bold whitespace-nowrap">
        {isEn ? 'Alarm ringing' : 'Alarm berbunyi'}
      </span>
      <button
        type="button"
        onClick={stopTimerAlarm}
        className="w-8 h-8 rounded-full bg-white text-[#C42537] hover:bg-[#FFECEF] flex items-center justify-center shadow-xs active:scale-90 transition-all cursor-pointer shrink-0"
        aria-label={isEn ? 'Mute alarm' : 'Matikan suara'}
        title={isEn ? 'Mute alarm (Esc)' : 'Matikan suara (Esc)'}
      >
        <VolumeX className="w-4 h-4" />
      </button>
    </div>
  );
};
