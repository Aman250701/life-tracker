import { useState, type ReactNode } from 'react';
import {
  Activity,
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Cloud,
  CloudOff,
  Compass,
  Grid3x3,
  HeartPulse,
  Home,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { getIsoWeekKey, getTodayIsoDate } from '@life-tracker/contracts';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useVault } from '../context/VaultContext';

function formatCountdown(totalSeconds: number | null): string {
  if (totalSeconds === null) return '';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const PLANNED_ITEMS = [
  { label: 'Travel', badge: 'M7', icon: Compass },
  { label: 'Library', badge: 'M8', icon: BookMarked },
  { label: 'Retrospectives', badge: 'M9', icon: Sparkles },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const { autoLockSecondsLeft, lockVault } = useVault();
  const { syncState, syncNow } = useData();
  const [collapsed, setCollapsed] = useState(false);

  const currentIsoWeek = getIsoWeekKey(getTodayIsoDate());

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
      isActive
        ? 'bg-emerald-500/12 font-medium text-emerald-200 ring-1 ring-emerald-500/25'
        : 'text-stone-400 hover:bg-stone-800/70 hover:text-stone-100'
    }`;

  return (
    <div className="flex min-h-screen bg-stone-950 text-stone-100">
      {/* Desktop sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-stone-800/80 bg-stone-950 transition-all md:flex ${
          collapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-stone-800/80 px-3.5">
          {!collapsed && (
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                <Activity className="h-4 w-4" />
              </div>
              <span className="text-sm font-semibold tracking-tight text-stone-100">
                Life Tracker
              </span>
            </div>
          )}
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-stone-400 hover:bg-stone-800 hover:text-stone-100"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          <div className="space-y-1">
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-semibold tracking-[0.16em] text-stone-500 uppercase">
                Core
              </p>
            )}
            <NavLink to="/" end className={navLinkClass} title="Today">
              <Home className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Today</span>}
            </NavLink>
            <NavLink to="/life-grid" className={navLinkClass} title="Life Grid">
              <Grid3x3 className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Life in Weeks</span>}
            </NavLink>
            <NavLink to="/journal" className={navLinkClass} title="Journal">
              <BookOpen className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Journal</span>}
            </NavLink>
            <NavLink to="/goals" className={navLinkClass} title="Goals">
              <Target className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Goals</span>}
            </NavLink>
            <NavLink to="/habits" className={navLinkClass} title="Habits">
              <CheckSquare className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Habits</span>}
            </NavLink>
            <NavLink to="/health" className={navLinkClass} title="Health">
              <HeartPulse className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Health</span>}
            </NavLink>
            <NavLink to="/finance" className={navLinkClass} title="Finance">
              <Wallet className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Finance</span>}
            </NavLink>
          </div>

          <div className="space-y-1">
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-semibold tracking-[0.16em] text-stone-500 uppercase">
                Roadmap
              </p>
            )}
            {PLANNED_ITEMS.map(({ label, badge, icon: Icon }) => (
              <div
                key={label}
                title={`${label} (Milestone ${badge})`}
                className="flex cursor-default items-center justify-between rounded-lg px-3 py-1.5 text-sm text-stone-600"
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{label}</span>}
                </span>
                {!collapsed && (
                  <span className="rounded bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] text-stone-500">
                    {badge}
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-1 border-t border-stone-800/80 pt-3">
            <NavLink to="/settings" className={navLinkClass} title="Settings">
              <Settings className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Settings & Vault</span>}
            </NavLink>
          </div>
        </nav>

        <div className="border-t border-stone-800/80 p-3">
          <button
            type="button"
            onClick={lockVault}
            title="Lock Vault (clear key from RAM)"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-stone-800 bg-stone-900/60 px-3 py-2 text-xs font-medium text-stone-300 transition hover:border-stone-600 hover:text-stone-100"
          >
            <Lock className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>Lock Vault</span>}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-stone-800/80 bg-stone-950/90 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-800 bg-stone-900/80 px-2.5 py-1 font-mono text-xs text-stone-300">
              <CalendarDays className="h-3.5 w-3.5 text-emerald-300" />
              {currentIsoWeek}
            </span>
            {autoLockSecondsLeft !== null && (
              <span className="hidden text-xs text-stone-500 sm:inline">
                Auto-lock {formatCountdown(autoLockSecondsLeft)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void syncNow()}
              title="Delta sync encrypted records"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                syncState === 'offline'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                  : 'border-stone-800 bg-stone-900 text-stone-300 hover:border-stone-600'
              }`}
            >
              {syncState === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-300" />
              ) : syncState === 'offline' ? (
                <CloudOff className="h-3.5 w-3.5" />
              ) : (
                <Cloud className="h-3.5 w-3.5 text-emerald-300" />
              )}
              <span className="hidden sm:inline">
                {syncState === 'syncing'
                  ? 'Syncing…'
                  : syncState === 'offline'
                    ? 'Offline cache'
                    : 'Synced'}
              </span>
            </button>
            <span className="hidden rounded-md bg-stone-900 px-2 py-1 text-xs text-stone-400 sm:inline">
              @{me?.username}
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden pb-20 md:pb-8">{children}</main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-stone-800 bg-stone-950/95 py-2 backdrop-blur md:hidden">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11px] ${
              isActive ? 'text-emerald-300' : 'text-stone-400'
            }`
          }
        >
          <Home className="h-4 w-4" />
          Today
        </NavLink>
        <NavLink
          to="/life-grid"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11px] ${
              isActive ? 'text-emerald-300' : 'text-stone-400'
            }`
          }
        >
          <Grid3x3 className="h-4 w-4" />
          Grid
        </NavLink>
        <NavLink
          to="/journal"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11px] ${
              isActive ? 'text-emerald-300' : 'text-stone-400'
            }`
          }
        >
          <BookOpen className="h-4 w-4" />
          Journal
        </NavLink>
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 text-[11px] ${
              isActive ? 'text-emerald-300' : 'text-stone-400'
            }`
          }
        >
          <Settings className="h-4 w-4" />
          Settings
        </NavLink>
        <button
          type="button"
          onClick={lockVault}
          className="flex flex-col items-center gap-0.5 text-[11px] text-stone-400"
        >
          <Lock className="h-4 w-4" />
          Lock
        </button>
      </nav>
    </div>
  );
}
