import { useMemo } from 'react';
import { ArrowRight, CalendarDays, Check, Flag, Layers, Sparkles, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  computeLifeStats,
  getIsoWeekDateRange,
  getIsoWeekKey,
  getTodayIsoDate,
} from '@life-tracker/contracts';
import { resolvePalette } from '../components/color-palette';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useVault } from '../context/VaultContext';

export function TodayPage() {
  const { me } = useAuth();
  const { profile } = useVault();
  const { eras, milestones, goals, habits, habitLogs, setHabitLog } = useData();

  const today = getTodayIsoDate();
  const currentIsoWeek = getIsoWeekKey(today);
  const weekRange = getIsoWeekDateRange(currentIsoWeek);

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

  const dailyGoals = useMemo(
    () =>
      goals.filter(
        (g) => g.granularity === 'DAILY' && g.periodKey === today && g.payload.status === 'ACTIVE',
      ),
    [goals, today],
  );

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-emerald-300 uppercase">
            Today · {today}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-50 sm:text-3xl">
            Good to see you, {profile?.displayName ?? me?.username}
          </h1>
          <p className="mt-1 text-sm text-stone-400">
            Week <span className="font-mono text-stone-200">{currentIsoWeek}</span> (
            {weekRange.startDate} to {weekRange.endDate})
          </p>
        </div>

        <Link
          to="/life-grid"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-stone-950 transition hover:bg-emerald-400"
        >
          Open Life in Weeks
          <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      {stats ? (
        <section className="rounded-2xl border border-stone-800 bg-stone-900/50 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium tracking-wide text-stone-400 uppercase">
                Life Horizon ({profile?.horizonYears} years)
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-50">
                Week {stats.weeksLived.toLocaleString()} of {stats.totalWeeks.toLocaleString()}
              </p>
              <p className="mt-0.5 text-xs text-stone-400">
                Age {stats.currentAgeYears} · {stats.weeksRemaining.toLocaleString()} weeks ahead ·{' '}
                {stats.percentLived}% elapsed
              </p>
            </div>
            <CalendarDays className="h-8 w-8 text-emerald-300/60" />
          </div>
          <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-stone-800">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all"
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
            Your birth date is encrypted client-side in your browser — NeonDB never sees it.
          </p>
          <Link
            to="/settings"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-semibold text-stone-950 hover:bg-amber-300"
          >
            Add birth date in Settings
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-stone-800 bg-stone-900/40 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-stone-300 uppercase">
              <Check className="h-4 w-4 text-emerald-300" />
              Today&apos;s Habits ({activeHabits.filter((h) => todayLogs.get(h.id)?.payload.status === 'done').length}/{activeHabits.length})
            </h2>
            <Link to="/habits" className="text-xs text-emerald-300 hover:underline">
              All habits
            </Link>
          </div>
          {activeHabits.length === 0 ? (
            <p className="text-sm text-stone-500">Add habits to check them off daily right here.</p>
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
                      onClick={() =>
                        void setHabitLog({
                          habitId: habit.id,
                          periodKey: today,
                          existing: log ?? null,
                          payload: { status: done ? 'missed' : 'done', value: done ? 0 : 1 },
                        })
                      }
                      className="flex w-full items-center justify-between rounded-lg border border-stone-800/80 bg-stone-950/60 px-3 py-2 text-left text-sm transition hover:border-stone-700"
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            done ? `${p.cellClass} text-stone-50` : 'border-stone-700'
                          }`}
                        >
                          {done && <Check className="h-3 w-3" />}
                        </span>
                        <span className={done ? 'text-stone-400 line-through' : 'text-stone-100'}>
                          {habit.payload.name}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-stone-800 bg-stone-900/40 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-stone-300 uppercase">
              <Target className="h-4 w-4 text-sky-300" />
              Today&apos;s Goals ({dailyGoals.length})
            </h2>
            <Link to="/goals" className="text-xs text-emerald-300 hover:underline">
              Manage
            </Link>
          </div>
          {dailyGoals.length === 0 ? (
            <p className="text-sm text-stone-500">No active daily goals set for {today}.</p>
          ) : (
            <ul className="space-y-2">
              {dailyGoals.map((goal) => (
                <li
                  key={goal.id}
                  className="flex items-center justify-between rounded-lg border border-stone-800/80 bg-stone-950/60 px-3 py-2 text-sm"
                >
                  <span className="truncate text-stone-100">{goal.payload.title}</span>
                  <span className="font-mono text-xs text-emerald-300">
                    {goal.payload.progressPct}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-stone-800 bg-stone-900/40 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-stone-300 uppercase">
              <Layers className="h-4 w-4 text-emerald-300" />
              Life Eras ({eras.length})
            </h2>
            <Link to="/life-grid" className="text-xs text-emerald-300 hover:underline">
              Manage
            </Link>
          </div>
          {eras.length === 0 ? (
            <p className="text-sm text-stone-500">
              No eras added yet. Define any chapters from birth onward (Childhood, School, College, Career…).
            </p>
          ) : (
            <ul className="space-y-2">
              {eras.map((era) => {
                const palette = resolvePalette(era.payload.color);
                return (
                  <li
                    key={era.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-stone-800/80 bg-stone-950/60 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`h-2.5 w-2.5 rounded-full ${palette.dotClass}`} />
                      <span className="text-sm font-medium text-stone-100">
                        {era.payload.title}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-stone-400">
                      {era.payload.startDate} → {era.payload.endDate ?? 'Present'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-stone-800 bg-stone-900/40 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-stone-300 uppercase">
              <Flag className="h-4 w-4 text-amber-300" />
              Recent Milestones ({milestones.length})
            </h2>
            <Link to="/life-grid" className="text-xs text-emerald-300 hover:underline">
              View on Grid
            </Link>
          </div>
          {recentMilestones.length === 0 ? (
            <p className="text-sm text-stone-500">
              Click any week on your Life Grid to pin important memories, achievements, and turning points.
            </p>
          ) : (
            <ul className="space-y-2">
              {recentMilestones.map((m) => {
                const palette = resolvePalette(m.payload.color);
                return (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-stone-800/80 bg-stone-950/60 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`h-2 w-2 rounded-full ${palette.dotClass}`} />
                      <span className="text-sm text-stone-100">{m.payload.title}</span>
                    </div>
                    <span className="font-mono text-xs text-stone-400">
                      {m.payload.exactDate ?? m.periodKey}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-stone-800/80 bg-stone-900/30 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-4 w-4 text-emerald-300" />
            <div className="space-y-1 text-sm">
              <p className="font-medium text-stone-200">
                Weekly Journal is live ({currentIsoWeek})
              </p>
              <p className="text-stone-400">
                Capture this week&apos;s notes or backfill any earlier week across your eras — next up is M7 (Travel &amp; Maps).
              </p>
            </div>
          </div>
          <Link
            to={`/journal/${currentIsoWeek}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
          >
            Write {currentIsoWeek}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
