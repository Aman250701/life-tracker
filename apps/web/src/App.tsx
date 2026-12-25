import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import { VaultProvider, useVault } from './context/VaultContext';
import { AuthPage } from './pages/AuthPage';
import { FinancePage } from './pages/FinancePage';
import { GoalsPage } from './pages/GoalsPage';
import { HabitsPage } from './pages/HabitsPage';
import { HealthPage } from './pages/HealthPage';
import { JournalPage } from './pages/JournalPage';
import { LibraryPage } from './pages/LibraryPage';
import { LifeGridPage } from './pages/LifeGridPage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';
import { TravelPage } from './pages/TravelPage';
import { VaultSetupPage } from './pages/VaultSetupPage';
import { VaultUnlockPage } from './pages/VaultUnlockPage';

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
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <VaultProvider>
          <DataProvider>
            <AppRoutes />
          </DataProvider>
        </VaultProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
