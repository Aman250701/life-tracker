import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  Flag,
  Layers,
  Target,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  computeLifeStats,
  formatMinor,
  getIsoWeekDateRange,
  getIsoWeekKey,
  getTodayIsoDate,
  summarizeCashflow,
} from '@life-tracker/contracts';
import { resolvePalette } from '../components/color-palette';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useVault } from '../context/VaultContext';

export function TodayPage() {
  const { me } = useAuth();
  const { profile } = useVault();
  const {
    eras,
    milestones,
    journalEntries,
    goals,
    habits,
    habitLogs,
    financeTransactions,
    setHabitLog,
  } = useData();

  const today = getTodayIsoDate();
  const [togglingHabitId, setTogglingHabitId] = useState<string | null>(null);
  const [habitError, setHabitError] = useState<string | null>(null);
  const currentMonth = today.slice(0, 7);
  const currentIsoWeek = getIsoWeekKey(today);
  const weekRange = getIsoWeekDateRange(currentIsoWeek);
  const currency = profile?.baseCurrency ?? 'INR';

  const stats = useMemo(() => {
    if (!profile?.birthDate) return null;
    return computeLifeStats(profile.birthDate, profile.horizonYears, today);
  }, [profile?.birthDate, profile?.horizonYears, today]);

  const recentMilestones = useMemo(
    () => [...milestones].reverse().slice(0, 5),
    [milestones],
  );

  const activeHabits = useMemo(() => habits.filter((h) => !h.isArchived), [habits]);
  const todayLogs = useMemo(() => {
    const m = new Map<string, (typeof habitLogs)[number]>();
    for (const l of habitLogs) {
      if (l.periodKey === today) m.set(l.habitId, l);
    }
    return m;
  }, [habitLogs, today]);

  const habitsDoneToday = activeHabits.filter(
    (h) => todayLogs.get(h.id)?.payload.status === 'done',
  ).length;

  const dailyGoals = useMemo(
    () =>
      goals.filter(
        (g) =>
          g.granularity === 'DAILY' &&
          g.periodKey === today &&
          g.payload.status === 'ACTIVE',
      ),
    [goals, today],
  );

  const activeGoalsCount = useMemo(
    () => goals.filter((g) => g.payload.status === 'ACTIVE').length,
    [goals],
  );

  const thisWeekJournal = useMemo(
    () =>
      journalEntries.find(
        (e) => e.periodType === 'WEEKLY' && e.periodKey === currentIsoWeek,
      ) ?? null,
    [journalEntries, currentIsoWeek],
  );

  const monthCashflow = useMemo(
    () =>
      summarizeCashflow(
        financeTransactions
          .filter((t) => t.periodKey === currentMonth)
          .map((t) => t.payload),
      ),
    [financeTransactions, currentMonth],
  );

  return (
    <div className="animate-fade-in mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-medium tracking-[0.16em] text-emerald-300 uppercase">
            Today · {today}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            Good to see you, {profile?.displayName ?? me?.username}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Week <span className="font-mono text-zinc-200">{currentIsoWeek}</span> ·{' '}
            {weekRange.startDate} to {weekRange.endDate}
          </p>
        </div>

        <Link to="/life-grid" className="btn-primary px-4 py-2.5">
          Open Life in Weeks
          <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      {/* Life horizon hero */}
      {stats ? (
        <section className="card-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-zinc-400 uppercase">
                Life Horizon · {profile?.horizonYears} Years
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight text-zinc-50">
                Week {stats.weeksLived.toLocaleString()}{' '}
                <span className="font-normal text-zinc-500">
                  of {stats.totalWeeks.toLocaleString()}
                </span>
              </p>
              <p className="mt-1 text-xs tabular-nums text-zinc-400">
                Age {stats.currentAgeYears} · {stats.weeksRemaining.toLocaleString()} weeks ahead ·{' '}
                <span className="text-emerald-300">{stats.percentLived}% elapsed</span>
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-300 ring-1 ring-emerald-500/25">
              <CalendarDays className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, stats.percentLived))}%` }}
            />
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6">
          <h2 className="text-base font-semibold text-amber-100">
            Set your birth date to unlock your Life-in-Weeks grid
          </h2>
          <p className="mt-1 text-sm text-amber-200/80">
            Your birth date is encrypted client-side before leaving your browser.
          </p>
          <Link
            to="/settings"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
          >
            Add birth date in Settings
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      )}

      {/* Glanceable snapshot cards */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/habits"
          className="card-surface p-4 transition hover:border-emerald-500/35"
        >
          <p className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
            Habits Today
          </p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-zinc-50">
            {habitsDoneToday}/{activeHabits.length}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            {activeHabits.length === 0
              ? 'Add your first habit'
              : habitsDoneToday === activeHabits.length
                ? 'All complete'
                : `${activeHabits.length - habitsDoneToday} remaining`}
          </p>
        </Link>

        <Link
          to="/goals"
          className="card-surface p-4 transition hover:border-sky-500/35"
        >
          <p className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
            Active Goals
          </p>
          <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-zinc-50">
            {activeGoalsCount}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            {dailyGoals.length} scheduled today
          </p>
        </Link>

        <Link
          to={`/journal/${currentIsoWeek}`}
          className="card-surface p-4 transition hover:border-emerald-500/35"
        >
          <p className="text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
            Weekly Journal
          </p>
          <p className="mt-1.5 text-xl font-semibold tracking-tight text-zinc-50">
            {thisWeekJournal ? 'Logged' : 'Open'}
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            {thisWeekJournal
              ? `${thisWeekJournal.payload.wordCount} words · ${currentIsoWeek}`
              : `Write ${currentIsoWeek}`}
          </p>
        </Link>

        <Link
          to="/finance"
          className="card-surface p-4 transition hover:border-emerald-500/35"
        >
          <p className="inline-flex items-center gap-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
            <Wallet className="h-3 w-3" /> Month Net
          </p>
          <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-emerald-300">
            {formatMinor(monthCashflow.netMinor, currency)}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-zinc-400">
            {monthCashflow.savingsRatePct}% savings rate
          </p>
        </Link>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card-surface flex flex-col p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
              <Check className="h-4 w-4 text-emerald-300" />
              Today&apos;s Habits ({habitsDoneToday}/{activeHabits.length})
            </h2>
            <Link to="/habits" className="text-xs text-emerald-300 hover:underline">
              All habits
            </Link>
          </div>
          {activeHabits.length === 0 ? (
            <p className="text-sm text-zinc-500">
              Add habits to check them off daily right here.
            </p>
          ) : (
            <ul className="space-y-2">
              {activeHabits.slice(0, 6).map((habit) => {
                const log = todayLogs.get(habit.id);
                const done = log?.payload.status === 'done';
                const p = resolvePalette(habit.payload.color);
                return (
                  <li key={habit.id}>
                    <button
                      type="button"
                      disabled={togglingHabitId === habit.id}
                      onClick={() => {
                        setHabitError(null);
                        setTogglingHabitId(habit.id);
                        void setHabitLog({
                          habitId: habit.id,
                          periodKey: today,
                          existing: log ?? null,
                          payload: { status: done ? 'missed' : 'done', value: done ? 0 : 1 },
                        })
                          .catch((err) => {
                            setHabitError(
                              err instanceof Error
                                ? err.message
                                : 'Could not update habit. Check connection and retry.',
                            );
                          })
                          .finally(() => setTogglingHabitId(null));
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-left text-sm transition hover:border-white/[0.14] hover:bg-white/[0.04] disabled:opacity-60"
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border transition ${
                            done ? `${p.cellClass} text-zinc-50` : 'border-zinc-700'
                          }`}
                        >
                          {done && <Check className="h-3 w-3" />}
                        </span>
                        <span
                          className={
                            done ? 'text-zinc-500 line-through' : 'text-zinc-100'
                          }
                        >
                          {habit.payload.name}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {habitError && (
            <p role="alert" className="mt-2 text-xs text-rose-300">
              {habitError}
            </p>
          )}
        </section>

        <section className="card-surface flex flex-col p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
              <Target className="h-4 w-4 text-sky-300" />
              Today&apos;s Goals ({dailyGoals.length})
            </h2>
            <Link to="/goals" className="text-xs text-emerald-300 hover:underline">
              Manage
            </Link>
          </div>
          {dailyGoals.length === 0 ? (
            <div className="flex flex-1 flex-col items-start justify-center gap-2 rounded-lg border border-dashed border-white/[0.08] bg-white/[0.015] p-4">
              <p className="text-sm text-zinc-400">No daily goals set yet.</p>
              <Link to="/goals" className="text-xs font-medium text-emerald-300 hover:underline">
                Plan your day →
              </Link>
            </div>
          ) : (
            <ul className="space-y-2">
              {dailyGoals.map((goal) => (
                <li key={goal.id}>
                  <Link
                    to="/goals"
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-sm transition hover:border-white/[0.14] hover:bg-white/[0.04]"
                  >
                    <span className="truncate text-zinc-100">{goal.payload.title}</span>
                    <span className="font-mono text-xs tabular-nums text-emerald-300">
                      {goal.payload.progressPct}%
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card-surface p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
              <Layers className="h-4 w-4 text-emerald-300" />
              Life Eras ({eras.length})
            </h2>
            <Link to="/life-grid" className="text-xs text-emerald-300 hover:underline">
              Manage
            </Link>
          </div>
          {eras.length === 0 ? (
            <p className="text-sm text-zinc-500">
              Define any chapters from birth onward (Childhood, School, College, Career…).
            </p>
          ) : (
            <ul className="space-y-2">
              {eras.map((era) => {
                const palette = resolvePalette(era.payload.color);
                return (
                  <li
                    key={era.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`h-2.5 w-2.5 rounded-full ${palette.dotClass}`} />
                      <span className="text-sm font-medium text-zinc-100">
                        {era.payload.title}
                      </span>
                    </div>
                    <span className="whitespace-nowrap font-mono text-xs text-zinc-400">
                      {era.payload.startDate} → {era.payload.endDate ?? 'Present'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {habitError && (
            <p role="alert" className="mt-2 text-xs text-rose-300">
              {habitError}
            </p>
          )}
        </section>

        <section className="card-surface p-5">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-zinc-300 uppercase">
              <Flag className="h-4 w-4 text-amber-300" />
              Recent Milestones ({milestones.length})
            </h2>
            <Link to="/life-grid" className="text-xs text-emerald-300 hover:underline">
              View on Grid
            </Link>
          </div>
          {recentMilestones.length === 0 ? (
            <p className="text-sm text-zinc-500">
              Click any week on your Life Grid to pin important memories and turning points.
            </p>
          ) : (
            <ul className="space-y-2">
              {recentMilestones.map((m) => {
                const palette = resolvePalette(m.payload.color);
                return (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`h-2 w-2 rounded-full ${palette.dotClass}`} />
                      <span className="text-sm text-zinc-100">{m.payload.title}</span>
                    </div>
                    <span className="whitespace-nowrap font-mono text-xs text-zinc-400">
                      {m.payload.exactDate ?? m.periodKey}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {habitError && (
            <p role="alert" className="mt-2 text-xs text-rose-300">
              {habitError}
            </p>
          )}
        </section>
      </div>

      <section className="card-surface flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-300">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="space-y-0.5 text-sm">
            <p className="font-medium text-zinc-100">
              Weekly Journal · {currentIsoWeek}
            </p>
            <p className="text-xs text-zinc-400">
              {thisWeekJournal
                ? `Headline: ${thisWeekJournal.payload.title || 'Untitled week'}`
                : 'Capture a quick reflection for this week or backfill any earlier chapter.'}
            </p>
          </div>
        </div>
        <Link to={`/journal/${currentIsoWeek}`} className="btn-secondary text-xs">
          {thisWeekJournal ? 'Open entry' : `Write ${currentIsoWeek}`}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    </div>
  );
}
