import React from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  CalendarDays,
  Repeat,
  Target,
  BookOpen,
  Wallet,
  Users,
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
import { LifeSyncLogo, LifeSyncMark } from '../ui/LifeSyncLogo';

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
  { id: 'friends', label: 'Teman & Chat', shortLabel: 'Teman', icon: Users },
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
    'w-9 h-9 xl:w-10 xl:h-10 2xl:w-11 2xl:h-11 [@media(max-height:780px)]:w-8 [@media(max-height:780px)]:h-8 [@media(max-height:660px)]:w-7 [@media(max-height:660px)]:h-7 rounded-2xl [@media(max-height:660px)]:rounded-xl';
  const dockIconSize =
    'w-4 h-4 xl:w-[18px] xl:h-[18px] 2xl:w-5 2xl:h-5 [@media(max-height:780px)]:w-3.5 [@media(max-height:780px)]:h-3.5';

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#14162D]/40 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Desktop Adaptive Glass Dock */}
      <aside className="hidden lg:flex flex-col justify-center pl-3 xl:pl-4 pr-1.5 shrink-0 sticky top-[58px] h-[calc(100vh-58px)] z-20">
        <nav
          aria-label={isEn ? 'Main Navigation' : 'Navigasi Utama'}
          className="bg-white/76 dark:bg-[#161B31]/80 backdrop-blur-2xl border border-white/85 dark:border-white/12 rounded-[26px] xl:rounded-[28px] py-2 xl:py-2.5 [@media(max-height:780px)]:py-1.5 px-1.5 xl:px-2 flex flex-col items-center gap-1 xl:gap-1.5 [@media(max-height:780px)]:gap-0.5 shadow-[0_14px_34px_-12px_rgba(74,84,160,0.22)] dark:shadow-[0_18px_38px_-12px_rgba(0,0,0,0.68)]"
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            aria-label={isEn ? 'LifeSync — Home' : 'LifeSync — Beranda'}
            title="LifeSync"
            className={`group relative ${dockBtnSize} flex items-center justify-center bg-gradient-to-br from-[#FFFFFF] via-[#EEF0FF] to-[#E3F4FF] dark:from-[#212645] dark:to-[#18273F] border border-[#D4DCF8] dark:border-[#343C66] shadow-xs hover:scale-105 active:scale-95 transition-all duration-150 cursor-pointer`}
          >
            <LifeSyncMark
              className="w-[18px] h-[18px] xl:w-5 xl:h-5 2xl:w-[22px] 2xl:h-[22px] [@media(max-height:780px)]:w-4 [@media(max-height:780px)]:h-4 transition-transform duration-200 group-hover:rotate-12"
              tone="auto"
            />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-3 py-1 rounded-full bg-white/95 dark:bg-[#1C213D] border border-[#DCE1F7] dark:border-[#333A63] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold whitespace-nowrap shadow-md z-50">
              LifeSync
            </span>
          </button>

          <div className="w-5 h-px bg-[#DCE1F7] dark:bg-white/10 my-0.5" aria-hidden="true" />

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
                    ? 'bg-gradient-to-br from-[#665DF0] to-[#3EAAD0] text-white shadow-[0_6px_14px_-4px_rgba(102,93,240,0.52)] scale-[1.04]'
                    : 'text-[#6A7198] dark:text-[#8E95BD] hover:text-[#14162D] dark:hover:text-white hover:bg-[#ECEFFF]/90 dark:hover:bg-white/10 hover:scale-105'
                }`}
              >
                <Icon className={`${dockIconSize} transition-transform duration-150 group-hover:scale-110`} />
                {item.id === 'trash' && trashCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#E53E51] ring-2 ring-white dark:ring-[#161B31]" />
                )}
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-3 py-1 rounded-full bg-white/95 dark:bg-[#1C213D] border border-[#DCE1F7] dark:border-[#333A63] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold whitespace-nowrap shadow-md z-50">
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
                  ? 'bg-gradient-to-br from-[#5F6AF2] to-[#3B82F6] text-white shadow-sm scale-[1.04]'
                  : 'text-[#665DF0] dark:text-[#9D96FC] hover:text-[#14162D] dark:hover:text-white hover:bg-[#ECEFFF]/90 dark:hover:bg-white/10 hover:scale-105'
              }`}
            >
              <ShieldCheck className={`${dockIconSize} transition-transform duration-150 group-hover:scale-110`} />
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-3 py-1 rounded-full bg-white/95 dark:bg-[#1C213D] border border-[#DCE1F7] dark:border-[#333A63] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold whitespace-nowrap shadow-md z-50">
                {`Admin · ${adminLabel}`}
              </span>
            </button>
          )}

          <div className="w-5 h-px bg-[#DCE1F7] dark:bg-white/10 my-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={handleLogout}
            aria-label={isEn ? 'Sign Out' : 'Keluar'}
            title={isEn ? 'Sign Out' : 'Keluar'}
            className={`group relative ${dockBtnSize} flex items-center justify-center text-[#7C82A6] dark:text-[#8E95BD] hover:text-[#E53E51] hover:bg-[#FFECEF] dark:hover:bg-[#E53E51]/20 hover:scale-105 active:scale-90 transition-all duration-150 cursor-pointer`}
          >
            <LogOut className={dockIconSize} />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-3 py-1 rounded-full bg-white/95 dark:bg-[#1C213D] border border-[#DCE1F7] dark:border-[#333A63] text-[#14162D] dark:text-[#F0F2FF] text-xs font-semibold whitespace-nowrap shadow-md z-50">
              {isEn ? 'Sign Out' : 'Keluar Akun'}
            </span>
          </button>
        </nav>
      </aside>

      {/* Mobile Cloud-Glass Slide-Over Drawer */}
      <aside
        className={`fixed inset-y-3 left-3 z-50 flex flex-col bg-white/90 dark:bg-[#161A2E]/92 backdrop-blur-2xl text-[#14162D] dark:text-[#F0F2FF] border border-white/80 dark:border-[#2B3152] rounded-[24px] w-[240px] shadow-2xl transition-transform duration-200 lg:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        <div className="flex items-center justify-between h-14 px-4 border-b border-[#E7EBFA] dark:border-white/10">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center text-left cursor-pointer active:scale-95 transition-transform"
          >
            <LifeSyncLogo markClassName="w-7 h-7" textClassName="text-base" tone="badge" />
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
                    ? 'bg-gradient-to-r from-[#746DF0] to-[#4EB3D4] text-white font-semibold shadow-[0_6px_16px_-4px_rgba(116,109,240,0.42)]'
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
                  ? 'bg-gradient-to-r from-[#5F6AF2] to-[#3B82F6] text-white font-semibold shadow-xs'
                  : 'text-[#6D64EC] dark:text-[#9D96FC] hover:bg-[#F1F3FF] dark:hover:bg-white/10 font-medium'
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
                ? 'bg-gradient-to-br from-[#746DF0] to-[#4EB3D4] text-white font-semibold shadow-[0_4px_12px_-3px_rgba(116,109,240,0.48)]'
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
