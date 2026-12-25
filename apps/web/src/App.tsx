import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import { ThemeProvider } from './context/ThemeContext';
import { VaultProvider, useVault } from './context/VaultContext';
import { AuthPage } from './pages/AuthPage';
import { TodayPage } from './pages/TodayPage';
import { VaultSetupPage } from './pages/VaultSetupPage';
import { VaultUnlockPage } from './pages/VaultUnlockPage';

// Route-level code-splitting so heavy dependencies (recharts, d3-geo/world-atlas,
// react-markdown) only download when the user opens those routes.
const LifeGridPage = lazy(() =>
  import('./pages/LifeGridPage').then((m) => ({ default: m.LifeGridPage })),
);
const JournalPage = lazy(() =>
  import('./pages/JournalPage').then((m) => ({ default: m.JournalPage })),
);
const GoalsPage = lazy(() =>
  import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage })),
);
const HabitsPage = lazy(() =>
  import('./pages/HabitsPage').then((m) => ({ default: m.HabitsPage })),
);
const HealthPage = lazy(() =>
  import('./pages/HealthPage').then((m) => ({ default: m.HealthPage })),
);
const FinancePage = lazy(() =>
  import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })),
);
const TravelPage = lazy(() =>
  import('./pages/TravelPage').then((m) => ({ default: m.TravelPage })),
);
const LibraryPage = lazy(() =>
  import('./pages/LibraryPage').then((m) => ({ default: m.LibraryPage })),
);
const RetrospectivesPage = lazy(() =>
  import('./pages/RetrospectivesPage').then((m) => ({
    default: m.RetrospectivesPage,
  })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-xs text-zinc-500">
      Loading view…
    </div>
  );
}

function AppRoutes() {
  const { status, me } = useAuth();
  const { isUnlocked } = useVault();

  if (status === 'booting') {
    return (
      <div className="bg-app-backdrop flex min-h-screen items-center justify-center text-sm text-zinc-400">
        Restoring session…
      </div>
    );
  }

  if (status === 'unauthenticated' || !me) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (!me.vaultConfigured) {
    return (
      <Routes>
        <Route path="/vault/setup" element={<VaultSetupPage />} />
        <Route path="*" element={<Navigate to="/vault/setup" replace />} />
      </Routes>
    );
  }

  if (!isUnlocked) {
    return (
      <Routes>
        <Route path="/vault/unlock" element={<VaultUnlockPage />} />
        <Route path="*" element={<Navigate to="/vault/unlock" replace />} />
      </Routes>
    );
  }

  return (
    <AppShell>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/life-grid" element={<LifeGridPage />} />
          <Route path="/journal" element={<JournalPage />} />
          <Route path="/journal/:periodKey" element={<JournalPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/habits" element={<HabitsPage />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/travel" element={<TravelPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/retrospectives" element={<RetrospectivesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <VaultProvider>
            <DataProvider>
              <AppRoutes />
            </DataProvider>
          </VaultProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
