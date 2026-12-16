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

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0C1914]/50 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Desktop Signature Floating Botanical Dock */}
      <aside className="hidden lg:flex flex-col justify-center pl-4 xl:pl-6 pr-2 shrink-0 sticky top-0 h-screen z-30">
        <nav
          aria-label={isEn ? 'Main Navigation' : 'Navigasi Utama'}
          className="bg-gradient-to-b from-[#15342B] to-[#11262A] border border-[#244D43] rounded-full py-2.5 xl:py-3 px-2 flex flex-col items-center gap-1.5 xl:gap-2 shadow-[0_16px_36px_-12px_rgba(14,42,35,0.48)]"
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            aria-label={isEn ? 'LifeSync — Home' : 'LifeSync — Beranda'}
            title="LifeSync"
            className="group relative w-9 h-9 xl:w-10 xl:h-10 rounded-full flex items-center justify-center bg-gradient-to-br from-[#FFFDF4] via-[#ECF8F1] to-[#E4F0FB] border border-[#C8E0D2] shadow-xs hover:scale-105 active:scale-95 transition-all duration-150 cursor-pointer"
          >
            <LifeSyncMark className="w-5 h-5 xl:w-6 xl:h-6 transition-transform duration-200 group-hover:rotate-12" tone="auto" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-3 py-1.5 rounded-full bg-[#15342B] border border-[#28594D] text-white text-xs font-semibold whitespace-nowrap shadow-md z-50">
              {isEn ? 'LifeSync · Balanced Every Day' : 'LifeSync · Selaras Setiap Hari'}
            </span>
          </button>

          <div className="w-5 h-px bg-white/15 my-0.5" aria-hidden="true" />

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
                className={`group relative w-9 h-9 xl:w-10 xl:h-10 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-90 ${
                  active
                    ? 'bg-gradient-to-br from-[#239468] to-[#147973] text-white shadow-[0_4px_12px_-2px_rgba(35,148,104,0.55)] scale-[1.04]'
                    : 'text-[#A4BFB4] hover:text-white hover:bg-white/12 hover:scale-105'
                }`}
              >
                <Icon className="w-[17px] h-[17px] xl:w-[18px] xl:h-[18px] transition-transform duration-150 group-hover:scale-110" />
                {item.id === 'trash' && trashCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#EB5A68] ring-2 ring-[#132C26]" />
                )}
                <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-3 py-1.5 rounded-full bg-[#15342B] border border-[#28594D] text-white text-xs font-semibold whitespace-nowrap shadow-md z-50">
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
              className={`group relative w-9 h-9 xl:w-10 xl:h-10 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-90 ${
                activeModule === 'admin'
                  ? 'bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-sm scale-[1.04]'
                  : 'text-[#93C5FD] hover:text-white hover:bg-white/12 hover:scale-105'
              }`}
            >
              <ShieldCheck className="w-[17px] h-[17px] xl:w-[18px] xl:h-[18px] transition-transform duration-150 group-hover:scale-110" />
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-3 py-1.5 rounded-full bg-[#15342B] border border-[#28594D] text-white text-xs font-semibold whitespace-nowrap shadow-md z-50">
                {`Admin · ${adminLabel}`}
              </span>
            </button>
          )}

          <div className="w-5 h-px bg-white/15 my-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={handleLogout}
            aria-label={isEn ? 'Sign Out' : 'Keluar'}
            title={isEn ? 'Sign Out' : 'Keluar'}
            className="group relative w-9 h-9 xl:w-10 xl:h-10 rounded-full flex items-center justify-center text-[#A4BFB4] hover:text-[#FCA5A5] hover:bg-[#DC2626]/20 hover:scale-105 active:scale-90 transition-all duration-150 cursor-pointer"
          >
            <LogOut className="w-[16px] h-[16px] xl:w-[17px] xl:h-[17px]" />
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 translate-x-1 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-3 py-1.5 rounded-full bg-[#15342B] border border-[#28594D] text-white text-xs font-semibold whitespace-nowrap shadow-md z-50">
              {isEn ? 'Sign Out' : 'Keluar Akun'}
            </span>
          </button>
        </nav>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <aside
        className={`fixed inset-y-3 left-3 z-50 flex flex-col bg-gradient-to-b from-[#15342B] to-[#11262A] text-[#EEF4F0] border border-[#244D43] rounded-[24px] w-[256px] shadow-2xl transition-transform duration-200 lg:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        <div className="flex items-center justify-between h-15 px-5 border-b border-white/10">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center text-left cursor-pointer active:scale-95 transition-transform"
          >
            <LifeSyncLogo markClassName="w-8 h-8" textClassName="text-base" tone="badge" wordmarkOnDark />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-2 rounded-full text-[#9BA8A1] hover:text-white hover:bg-white/10 active:scale-90 transition-all cursor-pointer"
            aria-label={isEn ? 'Close menu' : 'Tutup menu'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            const label = getNavLabel(item.id, resolvedLanguage).label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] transition-all cursor-pointer active:scale-[0.98] ${
                  active
                    ? 'bg-gradient-to-r from-[#239468] to-[#147973] text-white font-semibold shadow-xs'
                    : 'text-[#BED4CA] hover:text-white hover:bg-white/10 font-medium'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate flex-1 text-left">{label}</span>
                {item.id === 'trash' && trashCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[#DC2626]/30 text-[#FCA5A5]'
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
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] transition-all cursor-pointer active:scale-[0.98] ${
                activeModule === 'admin'
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white font-semibold shadow-xs'
                  : 'text-[#93C5FD] hover:text-white hover:bg-white/10 font-medium'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1 text-left">{`Admin · ${adminLabel}`}</span>
            </button>
          )}
        </nav>

        <div className="p-3.5 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[13px] text-[#FCA5A5] hover:bg-[#DC2626]/25 font-semibold transition-all cursor-pointer active:scale-[0.98]"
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
      className="lg:hidden fixed bottom-3 left-3 right-3 z-30 h-[54px] bg-[#15342B]/95 backdrop-blur-md border border-[#244D43] rounded-full px-2 grid grid-cols-5 shadow-[0_12px_28px_-8px_rgba(14,42,35,0.45)]"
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
                ? 'bg-gradient-to-br from-[#239468] to-[#147973] text-white font-semibold shadow-xs'
                : 'text-[#A4BFB4] hover:text-white font-medium'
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
