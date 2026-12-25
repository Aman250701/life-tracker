import { useEffect, useState, type ReactNode } from 'react';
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
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { getIsoWeekKey, getTodayIsoDate } from '@life-tracker/contracts';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useVault } from '../context/VaultContext';
import { GlobalSearchModal } from './GlobalSearchModal';

function formatCountdown(totalSeconds: number | null): string {
  if (totalSeconds === null) return '';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const CORE_LINKS = [
  { to: '/', label: 'Today', icon: Home, end: true },
  { to: '/life-grid', label: 'Life in Weeks', icon: Grid3x3, end: false },
  { to: '/journal', label: 'Journal', icon: BookOpen, end: false },
  { to: '/goals', label: 'Goals', icon: Target, end: false },
  { to: '/habits', label: 'Habits', icon: CheckSquare, end: false },
  { to: '/health', label: 'Health', icon: HeartPulse, end: false },
  { to: '/finance', label: 'Finance', icon: Wallet, end: false },
  { to: '/travel', label: 'Travel', icon: Compass, end: false },
  { to: '/library', label: 'Library', icon: BookMarked, end: false },
] as const;

const PLANNED_ITEMS = [
  { label: 'Retrospectives', badge: 'M9', icon: Sparkles },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const { autoLockSecondsLeft, lockVault } = useVault();
  const { syncState, syncNow } = useData();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentIsoWeek = getIsoWeekKey(getTodayIsoDate());

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition ${
      isActive
        ? 'bg-emerald-500/12 font-medium text-emerald-200 ring-1 ring-emerald-500/25'
        : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
    }`;

  return (
    <div className="bg-app-backdrop flex min-h-screen text-zinc-100">
      {/* Desktop sticky sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-white/[0.07] bg-[#0e1014]/95 backdrop-blur-md transition-[width] duration-200 md:flex ${
          collapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/[0.07] px-3.5">
          {!collapsed && (
            <NavLink to="/" className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400/25 to-emerald-600/10 text-emerald-300 ring-1 ring-emerald-400/35">
                <Activity className="h-4 w-4" />
              </div>
              <span className="text-sm font-semibold tracking-tight text-zinc-50">
                Life Tracker
              </span>
            </NavLink>
          )}
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((c) => !c)}
            className="mx-auto rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 md:mx-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          <div className="space-y-0.5">
            {!collapsed && (
              <p className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.16em] text-zinc-500 uppercase">
                Workspace
              </p>
            )}
            {CORE_LINKS.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={navLinkClass} title={label}>
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{label}</span>}
              </NavLink>
            ))}
          </div>

          <div className="space-y-0.5">
            {!collapsed && (
              <p className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.16em] text-zinc-500 uppercase">
                Upcoming
              </p>
            )}
            {PLANNED_ITEMS.map(({ label, badge, icon: Icon }) => (
              <div
                key={label}
                title={`${label} (planned in ${badge})`}
                className="flex cursor-default items-center justify-between rounded-lg px-3 py-1.5 text-[13px] text-zinc-600 select-none"
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{label}</span>}
                </span>
                {!collapsed && (
                  <span className="rounded bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                    {badge}
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-0.5 border-t border-white/[0.07] pt-3">
            <NavLink to="/settings" className={navLinkClass} title="Settings & Vault">
              <Settings className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Settings & Vault</span>}
            </NavLink>
          </div>
        </nav>

        <div className="border-t border-white/[0.07] p-3">
          <button
            type="button"
            onClick={lockVault}
            title="Lock Vault (wipe key from RAM)"
            className="btn-secondary w-full text-xs"
          >
            <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300/80" />
            {!collapsed && <span>Lock Vault</span>}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#0b0c0e]/85 px-4 backdrop-blur-md md:px-6">
          <div className="flex items-center gap-2.5">
            <NavLink
              to="/life-grid"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 font-mono text-xs text-zinc-200 transition hover:border-emerald-400/40 hover:bg-emerald-500/10"
            >
              <CalendarDays className="h-3.5 w-3.5 text-emerald-300" />
              {currentIsoWeek}
            </NavLink>
            {autoLockSecondsLeft !== null && (
              <span className="hidden text-xs tabular-nums text-zinc-500 sm:inline">
                Auto-lock {formatCountdown(autoLockSecondsLeft)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Global search (Ctrl+K)"
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-400 transition hover:border-emerald-400/40 hover:bg-emerald-500/10 hover:text-zinc-200"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden rounded border border-white/10 bg-white/[0.04] px-1 font-mono text-[10px] text-zinc-500 md:inline">
                Ctrl K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => void syncNow()}
              title="Delta sync encrypted records"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                syncState === 'offline'
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                  : 'border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-white/20 hover:bg-white/[0.06]'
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
                    ? 'Offline'
                    : 'Synced'}
              </span>
            </button>
            <NavLink
              to="/settings"
              className="hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/20 sm:inline-flex"
            >
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-semibold uppercase text-emerald-200">
                {(me?.username ?? 'U').slice(0, 1)}
              </span>
              {me?.username}
            </NavLink>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden pb-24 md:pb-10">{children}</main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-white/[0.08] bg-[#0e1014]/95 px-2 py-2 backdrop-blur-md md:hidden">
        {[
          { to: '/', label: 'Today', icon: Home, end: true },
          { to: '/life-grid', label: 'Grid', icon: Grid3x3, end: false },
          { to: '/journal', label: 'Journal', icon: BookOpen, end: false },
          { to: '/finance', label: 'Finance', icon: Wallet, end: false },
        ].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] transition ${
                isActive ? 'text-emerald-300' : 'text-zinc-400'
              }`
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] text-zinc-400"
        >
          <Menu className="h-4 w-4" />
          More
        </button>
      </nav>

      {/* Mobile "More" sheet */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More pages"
          className="animate-fade-in fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-full rounded-t-2xl border-t border-white/10 bg-[#12151a] p-5 pb-8">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-100">More pages</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { to: '/goals', label: 'Goals', icon: Target },
                { to: '/habits', label: 'Habits', icon: CheckSquare },
                { to: '/health', label: 'Health', icon: HeartPulse },
                { to: '/travel', label: 'Travel', icon: Compass },
                { to: '/library', label: 'Library', icon: BookMarked },
                { to: '/settings', label: 'Settings & Vault', icon: Settings },
              ].map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-3 text-sm text-zinc-200"
                >
                  <Icon className="h-4 w-4 text-emerald-300" />
                  {label}
                </NavLink>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                lockVault();
              }}
              className="btn-secondary mt-4 w-full"
            >
              <Lock className="h-4 w-4 text-amber-300" />
              Lock Vault
            </button>
          </div>
        </div>
      )}

      {searchOpen && <GlobalSearchModal onClose={() => setSearchOpen(false)} />}
    </div>
  );
}
