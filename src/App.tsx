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
import { FriendsModule } from './modules/FriendsModule';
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
      case 'friends':
        return <FriendsModule />;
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
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-4 bg-[#EDF0FF] dark:bg-[#0D0F1D]">
        <LifeSyncLogo markClassName="w-11 h-11" textClassName="text-xl" tone="badge" />
        <p className="text-xs font-medium text-[#7C82A6] dark:text-[#858CB2]">
          {resolvedLanguage === 'en'
            ? 'Loading your LifeSync workspace...'
            : 'Memuat ruang kerja LifeSync Anda...'}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col text-[#14162D] dark:text-[#F0F2FF] transition-colors">
      <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />

      <div className="flex flex-1 min-w-0">
        <Sidebar
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-12 max-w-[1380px] w-full mx-auto">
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
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-4 bg-[#EDF0FF] dark:bg-[#0D0F1D]">
        <LifeSyncLogo markClassName="w-11 h-11" textClassName="text-xl" tone="badge" />
        <p className="text-xs font-medium text-[#7C82A6] dark:text-[#858CB2]">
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
