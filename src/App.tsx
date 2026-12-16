import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LifeSyncProvider, useLifeSync } from './context/LifeSyncContext';
import { Sidebar, MobileBottomNav } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { CommandPalette } from './components/ui/CommandPalette';
import { ConfirmModal } from './components/ui/ConfirmModal';
import { ToastContainer } from './components/ui/ToastContainer';
import { WeeklyReviewModal } from './components/ui/WeeklyReviewModal';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoginPage } from './components/auth/LoginPage';
import { LifeSyncLogo } from './components/ui/LifeSyncLogo';
import { DashboardModule } from './modules/DashboardModule';
import { TasksModule } from './modules/TasksModule';
import { CalendarModule } from './modules/CalendarModule';
import { HabitsModule } from './modules/HabitsModule';
import { GoalsModule } from './modules/GoalsModule';
import { NotesModule } from './modules/NotesModule';
import { FinanceModule } from './modules/FinanceModule';
import { AnalyticsModule } from './modules/AnalyticsModule';
import { TrashModule } from './modules/TrashModule';
import { SettingsModule } from './modules/SettingsModule';
import { AdminModule } from './modules/AdminModule';
import { HelpModule } from './modules/HelpModule';
import { getStoredUiLanguage } from './utils/i18n';

const AppContent: React.FC = () => {
  const { isAdmin } = useAuth();
  const { activeModule, setCommandOpen, workspaceLoading, resolvedLanguage } = useLifeSync();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandOpen]);

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule />;
      case 'tasks':
        return <TasksModule />;
      case 'calendar':
        return <CalendarModule />;
      case 'habits':
        return <HabitsModule />;
      case 'goals':
        return <GoalsModule />;
      case 'notes':
        return <NotesModule />;
      case 'finance':
        return <FinanceModule />;
      case 'analytics':
        return <AnalyticsModule />;
      case 'trash':
        return <TrashModule />;
      case 'help':
        return <HelpModule />;
      case 'settings':
        return <SettingsModule />;
      case 'admin':
        return isAdmin ? <AdminModule /> : <DashboardModule />;
      default:
        return <DashboardModule />;
    }
  };

  if (workspaceLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-4 bg-[#F4F8F5] dark:bg-[#0E1412]">
        <LifeSyncLogo markClassName="w-11 h-11" textClassName="text-xl" tone="badge" />
        <p className="text-xs font-medium text-[#62756C] dark:text-[#84998F]">
          {resolvedLanguage === 'en'
            ? 'Loading your LifeSync workspace...'
            : 'Memuat ruang kerja LifeSync Anda...'}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex text-[#13201B] dark:text-[#EEF4F0] transition-colors">
      <Sidebar
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="flex-1 px-4 sm:px-7 lg:px-10 pt-3 sm:pt-5 pb-24 lg:pb-12 max-w-[1440px] w-full mx-auto">
          <div key={activeModule} className="module-enter">
            {renderModule()}
          </div>
        </main>
      </div>

      <MobileBottomNav />
      <CommandPalette />
      <ConfirmModal />
      <WeeklyReviewModal />
      <ToastContainer />
    </div>
  );
};

const AuthGate: React.FC = () => {
  const { authReady, user, workspaceId } = useAuth();
  const uiLang = getStoredUiLanguage();

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-4 bg-[#F4F8F5] dark:bg-[#0E1412]">
        <LifeSyncLogo markClassName="w-11 h-11" textClassName="text-xl" tone="badge" />
        <p className="text-xs font-medium text-[#62756C] dark:text-[#84998F]">
          {uiLang === 'en' ? 'Checking session...' : 'Memeriksa sesi autentikasi...'}
        </p>
      </div>
    );
  }

  if (!user || !workspaceId) {
    return (
      <>
        <LoginPage />
        <ToastContainer />
      </>
    );
  }

  return <AppContent />;
};

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <LifeSyncProvider>
          <AuthGate />
        </LifeSyncProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
