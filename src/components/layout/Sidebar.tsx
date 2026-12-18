import React from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  CalendarDays,
  Repeat,
  Target,
  BookOpen,
  Wallet,
  BarChart3,
  Trash2,
  HelpCircle,
  Settings,
  ShieldCheck,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLifeSync } from '../../context/LifeSyncContext';
import { ModuleId } from '../../types/lifesync';
import { getNavLabel } from '../../utils/i18n';
import { DailysLogo, DailysMark } from '../ui/DailysLogo';

interface NavItem {
  id: ModuleId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Hari Ini', shortLabel: 'Hari Ini', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tugas & Fokus', shortLabel: 'Tugas', icon: CheckSquare },
  { id: 'calendar', label: 'Kalender', shortLabel: 'Kalender', icon: CalendarDays },
  { id: 'habits', label: 'Kebiasaan & Sehat', shortLabel: 'Kebiasaan', icon: Repeat },
  { id: 'goals', label: 'Tujuan', shortLabel: 'Tujuan', icon: Target },
  { id: 'notes', label: 'Jurnal & Catatan', shortLabel: 'Catatan', icon: BookOpen },
  { id: 'finance', label: 'Keuangan', shortLabel: 'Keuangan', icon: Wallet },
  { id: 'analytics', label: 'Perkembangan', shortLabel: 'Progres', icon: BarChart3 },
  { id: 'trash', label: 'Sampah', shortLabel: 'Sampah', icon: Trash2 },
  { id: 'help', label: 'FAQ & Bantuan', shortLabel: 'Bantuan', icon: HelpCircle },
  { id: 'settings', label: 'Pengaturan', shortLabel: 'Atur', icon: Settings },
];

const MOBILE_PRIMARY_IDS: ModuleId[] = ['dashboard', 'tasks', 'habits', 'notes', 'finance'];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const { isAdmin, logout } = useAuth();
  const { data, activeModule, setActiveModule, resolvedLanguage } = useLifeSync();
  const trashCount = data.trash?.length || 0;
  const isEn = resolvedLanguage === 'en';

  const handleSelect = (id: ModuleId) => {
    setActiveModule(id);
    onCloseMobile();
  };

  const handleLogout = () => {
    onCloseMobile();
    void logout();
  };

  const adminLabel = getNavLabel('admin', resolvedLanguage).label;

  const dockBtnSize =
    'w-11 h-11 xl:w-12 xl:h-12 2xl:w-[54px] 2xl:h-[54px] [@media(max-height:920px)]:w-11 [@media(max-height:920px)]:h-11 [@media(max-height:800px)]:w-10 [@media(max-height:800px)]:h-10 [@media(max-height:680px)]:w-8 [@media(max-height:680px)]:h-8 rounded-[18px] 2xl:rounded-[20px] [@media(max-height:800px)]:rounded-2xl';
  const dockIconSize =
    'w-5 h-5 xl:w-[22px] xl:h-[22px] 2xl:w-6 2xl:h-6 [@media(max-height:920px)]:w-5 [@media(max-height:920px)]:h-5 [@media(max-height:800px)]:w-[18px] [@media(max-height:800px)]:h-[18px] [@media(max-height:680px)]:w-4 [@media(max-height:680px)]:h-4';

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#14162D]/40 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Desktop Balanced Large Glass Dock */}
      <aside className="hidden lg:flex flex-col justify-center pl-4 xl:pl-6 pr-2 shrink-0 sticky top-[62px] h-[calc(100vh-62px)] z-20">
        <nav
          aria-label={isEn ? 'Main Navigation' : 'Navigasi Utama'}
          className="bg-white/78 dark:bg-[#161B31]/82 backdrop-blur-2xl border border-white/88 dark:border-white/12 rounded-[30px] xl:rounded-[34px] py-3 xl:py-3.5 [@media(max-height:800px)]:py-2 px-2.5 xl:px-3 [@media(max-height:800px)]:px-2 flex flex-col items-center gap-1.5 xl:gap-2 [@media(max-height:920px)]:gap-1.5 [@media(max-height:800px)]:gap-1 shadow-[0_18px_40px_-14px_rgba(74,84,160,0.24)] dark:shadow-[0_20px_42px_-12px_rgba(0,0,0,0.7)]"
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            aria-label={isEn ? 'Dailys — Home' : 'Dailys — Beranda'}
            title="Dailys"
            className={`group relative ${dockBtnSize} flex items-center justify-center bg-gradient-to-br from-[#FFFFFF] via-[#EEF0FF] to-[#E3F4FF] dark:from-[#212645] dark:to-[#18273F] border border-[#D4DCF8] dark:border-[#343C66] shadow-xs hover:scale-105 active:scale-95 transition-all duration-150 cursor-pointer`}
          >
            <DailysMark
              className="w-6 h-6 xl:w-[26px] xl:h-[26px] 2xl:w-7 2xl:h-7 [@media(max-height:800px)]:w-5 [@media(max-height:800px)]:h-5 transition-transform duration-200 group-hover:rotate-6"
              tone="auto"
            />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3.5 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#1C213D] border border-[#DCE1F7] dark:border-[#333A63] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold whitespace-nowrap shadow-md z-50">
              Dailys
            </span>
          </button>

          <div className="w-7 h-px bg-[#DCE1F7] dark:bg-white/10 my-0.5" aria-hidden="true" />

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            const label = getNavLabel(item.id, resolvedLanguage).label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-label={label}
                title={label}
                className={`group relative ${dockBtnSize} flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-90 ${
                  active
                    ? 'tab-pill-active scale-[1.04]'
                    : 'text-[#6A7198] dark:text-[#8E95BD] hover:text-[#14162D] dark:hover:text-white hover:bg-[#ECEFFF]/90 dark:hover:bg-white/10 hover:scale-105'
                }`}
              >
                <Icon className={`${dockIconSize} transition-transform duration-150 group-hover:scale-110`} />
                {item.id === 'trash' && trashCount > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#E53E51] ring-2 ring-white dark:ring-[#161B31]" />
                )}
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3.5 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#1C213D] border border-[#DCE1F7] dark:border-[#333A63] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold whitespace-nowrap shadow-md z-50">
                  {item.id === 'trash' && trashCount > 0 ? `${label} (${trashCount})` : label}
                </span>
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleSelect('admin')}
              aria-label={adminLabel}
              title={adminLabel}
              className={`group relative ${dockBtnSize} flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-90 ${
                activeModule === 'admin'
                  ? 'tab-pill-active scale-[1.04]'
                  : 'text-[#5B6CF0] dark:text-[#9D96FC] hover:text-[#14162D] dark:hover:text-white hover:bg-[#ECEFFF]/90 dark:hover:bg-white/10 hover:scale-105'
              }`}
            >
              <ShieldCheck className={`${dockIconSize} transition-transform duration-150 group-hover:scale-110`} />
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3.5 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#1C213D] border border-[#DCE1F7] dark:border-[#333A63] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold whitespace-nowrap shadow-md z-50">
                {`Admin · ${adminLabel}`}
              </span>
            </button>
          )}

          <div className="w-7 h-px bg-[#DCE1F7] dark:bg-white/10 my-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={handleLogout}
            aria-label={isEn ? 'Sign Out' : 'Keluar'}
            title={isEn ? 'Sign Out' : 'Keluar'}
            className={`group relative ${dockBtnSize} flex items-center justify-center text-[#7C82A6] dark:text-[#8E95BD] hover:text-[#E53E51] hover:bg-[#FFECEF] dark:hover:bg-[#E53E51]/20 hover:scale-105 active:scale-90 transition-all duration-150 cursor-pointer`}
          >
            <LogOut className={dockIconSize} />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3.5 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#1C213D] border border-[#DCE1F7] dark:border-[#333A63] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold whitespace-nowrap shadow-md z-50">
              {isEn ? 'Sign Out' : 'Keluar Akun'}
            </span>
          </button>
        </nav>
      </aside>

      {/* Mobile Cloud-Glass Slide-Over Drawer */}
      <aside
        className={`fixed inset-y-3 left-3 z-50 flex flex-col bg-white/90 dark:bg-[#161A2E]/92 backdrop-blur-2xl text-[#14162D] dark:text-[#F0F2FF] border border-white/80 dark:border-[#2B3152] rounded-[24px] w-[248px] shadow-2xl transition-transform duration-200 lg:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        <div className="flex items-center justify-between h-14 px-4 border-b border-[#E7EBFA] dark:border-white/10">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center text-left cursor-pointer active:scale-95 transition-transform"
          >
            <DailysLogo markClassName="w-7 h-7" textClassName="text-base" tone="badge" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="w-8 h-8 rounded-full bg-[#F3F5FF] dark:bg-[#212645] text-[#6A7198] dark:text-[#BFC4E2] hover:text-[#14162D] dark:hover:text-white flex items-center justify-center active:scale-90 transition-all cursor-pointer"
            aria-label={isEn ? 'Close menu' : 'Tutup menu'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            const label = getNavLabel(item.id, resolvedLanguage).label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-[13px] transition-all cursor-pointer active:scale-[0.98] ${
                  active
                    ? 'tab-pill-active font-semibold'
                    : 'text-[#4B5174] dark:text-[#BFC4E2] hover:text-[#14162D] dark:hover:text-white hover:bg-[#F1F3FF] dark:hover:bg-white/10 font-medium'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate flex-1 text-left">{label}</span>
                {item.id === 'trash' && trashCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                      active ? 'bg-white/25 text-white' : 'bg-[#FFECEF] dark:bg-[#34181F] text-[#B4253A] dark:text-[#F69AA6]'
                    }`}
                  >
                    {trashCount}
                  </span>
                )}
              </button>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleSelect('admin')}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-[13px] transition-all cursor-pointer active:scale-[0.98] ${
                activeModule === 'admin'
                  ? 'tab-pill-active font-semibold'
                  : 'text-[#5B6CF0] dark:text-[#9D96FC] hover:bg-[#F1F3FF] dark:hover:bg-white/10 font-medium'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1 text-left">{`Admin · ${adminLabel}`}</span>
            </button>
          )}
        </nav>

        <div className="p-3.5 border-t border-[#E7EBFA] dark:border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-[13px] text-[#B4253A] dark:text-[#F69AA6] hover:bg-[#FFECEF] dark:hover:bg-[#34181F] font-semibold transition-all cursor-pointer active:scale-[0.98]"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{isEn ? 'Sign Out' : 'Keluar Akun'}</span>
          </button>
        </div>
      </aside>
    </>
  );
};

export const MobileBottomNav: React.FC = () => {
  const { activeModule, setActiveModule, resolvedLanguage } = useLifeSync();
  const items = NAV_ITEMS.filter((item) => MOBILE_PRIMARY_IDS.includes(item.id));

  return (
    <nav
      aria-label={resolvedLanguage === 'en' ? 'Quick bottom navigation' : 'Navigasi cepat bawah'}
      className="lg:hidden fixed bottom-3 left-4 right-4 max-w-md mx-auto z-30 h-[56px] bg-white/90 dark:bg-[#171A2F]/92 backdrop-blur-xl border border-white/85 dark:border-[#2B3152] rounded-full px-2 grid grid-cols-5 shadow-[0_14px_34px_-10px_rgba(74,84,160,0.28)] dark:shadow-[0_16px_36px_-10px_rgba(0,0,0,0.7)]"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeModule === item.id;
        const shortLabel = getNavLabel(item.id, resolvedLanguage).shortLabel;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveModule(item.id)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-full transition-all duration-150 cursor-pointer my-1 active:scale-95 ${
              active
                ? 'tab-pill-active font-semibold'
                : 'text-[#7C82A6] dark:text-[#8E95BD] hover:text-[#14162D] dark:hover:text-white font-medium'
            }`}
          >
            <Icon className="w-[15px] h-[15px]" />
            <span className="text-[10px] leading-none">{shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
};
