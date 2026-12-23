import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LifeSyncProvider, useLifeSync } from './context/LifeSyncContext';
import { Sidebar, MobileBottomNav } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { CommandPalette } from './components/ui/CommandPalette';
import { ConfirmModal } from './components/ui/ConfirmModal';
import { ToastContainer } from './components/ui/ToastContainer';
import { WeeklyReviewModal } from './components/ui/WeeklyReviewModal';
import { AlarmStopBanner } from './components/ui/AlarmStopBanner';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoginPage } from './components/auth/LoginPage';
import { DailystLogo } from './components/ui/DailystLogo';
import { DashboardModule } from './modules/DashboardModule';
import { getStoredUiLanguage } from './utils/i18n';

const TasksModule = lazy(() =>
  import('./modules/TasksModule').then((m) => ({ default: m.TasksModule }))
);
const CalendarModule = lazy(() =>
  import('./modules/CalendarModule').then((m) => ({ default: m.CalendarModule }))
);
const HabitsModule = lazy(() =>
  import('./modules/HabitsModule').then((m) => ({ default: m.HabitsModule }))
);
const GoalsModule = lazy(() =>
  import('./modules/GoalsModule').then((m) => ({ default: m.GoalsModule }))
);
const NotesModule = lazy(() =>
  import('./modules/NotesModule').then((m) => ({ default: m.NotesModule }))
);
const FinanceModule = lazy(() =>
  import('./modules/FinanceModule').then((m) => ({ default: m.FinanceModule }))
);
const AnalyticsModule = lazy(() =>
  import('./modules/AnalyticsModule').then((m) => ({ default: m.AnalyticsModule }))
);
const TrashModule = lazy(() =>
  import('./modules/TrashModule').then((m) => ({ default: m.TrashModule }))
);
const SettingsModule = lazy(() =>
  import('./modules/SettingsModule').then((m) => ({ default: m.SettingsModule }))
);
const AdminModule = lazy(() =>
  import('./modules/AdminModule').then((m) => ({ default: m.AdminModule }))
);
const HelpModule = lazy(() =>
  import('./modules/HelpModule').then((m) => ({ default: m.HelpModule }))
);

const ModuleFallback: React.FC<{ isEn: boolean }> = ({ isEn }) => (
  <div className="min-h-[40vh] flex items-center justify-center p-6">
    <div className="inline-flex items-center gap-2.5 text-xs font-medium text-[#7C82A6] dark:text-[#858CB2]">
      <span className="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
      <span>{isEn ? 'Opening section...' : 'Membuka halaman...'}</span>
    </div>
  </div>
);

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
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-4">
        <DailystLogo markClassName="w-11 h-11" textClassName="text-xl" tone="badge" />
        <p className="text-xs font-medium text-[#7C82A6] dark:text-[#858CB2]">
          {resolvedLanguage === 'en'
            ? 'Loading your Dailyst workspace...'
            : 'Memuat ruang kerja Dailyst Anda...'}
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
            <Suspense fallback={<ModuleFallback isEn={resolvedLanguage === 'en'} />}>
              {renderModule()}
            </Suspense>
          </div>
        </main>
      </div>

      <MobileBottomNav />
      <CommandPalette />
      <ConfirmModal />
      <WeeklyReviewModal />
      <AlarmStopBanner />
      <ToastContainer />
    </div>
  );
};

const AuthGate: React.FC = () => {
  const { authReady, user, workspaceId } = useAuth();
  const uiLang = getStoredUiLanguage();

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-4">
        <DailystLogo markClassName="w-11 h-11" textClassName="text-xl" tone="badge" />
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
