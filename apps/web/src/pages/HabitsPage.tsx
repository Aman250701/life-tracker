import { useMemo, useState, type FormEvent } from 'react';
import { Check, Flame, Plus } from 'lucide-react';
import {
  daysInMonth,
  getTodayIsoDate,
  type HabitFrequencyType,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { ModalDialog } from '../components/ModalDialog';
import { COLOR_PALETTE, resolvePalette } from '../components/color-palette';
import {
  useData,
  type DecryptedHabit,
  type DecryptedHabitLog,
} from '../context/DataContext';

function computeStreak(
  habitId: string,
  logsByKey: Map<string, DecryptedHabitLog>,
  today: string,
): number {
  const [y, m, d] = today.split('-').map(Number);
  let ms = Date.UTC(y!, m! - 1, d!);
  let streak = 0;

  for (let i = 0; i < 365; i++) {
    const dt = new Date(ms);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    const log = logsByKey.get(`${habitId}:${key}`);
    if (log && (log.payload.status === 'done' || log.payload.status === 'skipped')) {
      if (log.payload.status === 'done') streak += 1;
      ms -= 86_400_000;
    } else if (i === 0) {
      // Allow today to be unchecked without breaking yesterday's active streak
      ms -= 86_400_000;
    } else {
      break;
    }
  }
  return streak;
}

function isWeekendIsoDate(ymd: string): boolean {
  const [y, m, d] = ymd.split('-').map(Number);
  const dow = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  return dow === 0 || dow === 6;
}

export function HabitsPage() {
  const { habits, habitLogs, saveHabit, deleteHabit, setHabitLog } = useData();
  const today = getTodayIsoDate();
  const [monthKey, setMonthKey] = useState(today.slice(0, 7));
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DecryptedHabit | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [frequencyType, setFrequencyType] = useState<HabitFrequencyType>('daily');
  const [color, setColor] = useState(COLOR_PALETTE[0]!.hex);
  const [lifeArea, setLifeArea] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const logsByKey = useMemo(() => {
    const map = new Map<string, DecryptedHabitLog>();
    for (const log of habitLogs) {
      map.set(`${log.habitId}:${log.periodKey}`, log);
    }
    return map;
  }, [habitLogs]);

  const monthDays = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const total = daysInMonth(y!, m!);
    return Array.from({ length: total }, (_, i) => {
      const d = String(i + 1).padStart(2, '0');
      const ymd = `${monthKey}-${d}`;
      return { ymd, dayNum: i + 1, isWeekend: isWeekendIsoDate(ymd) };
    });
  }, [monthKey]);

  const elapsedDaysInMonth = useMemo(() => {
    if (monthKey > today.slice(0, 7)) return 0;
    if (monthKey < today.slice(0, 7)) return monthDays.length;
    return Number(today.slice(8, 10));
  }, [monthKey, today, monthDays.length]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.isArchived), [habits]);

  function openNew() {
    setEditing(null);
    setName('');
    setDescription('');
    setFrequencyType('daily');
    setColor(COLOR_PALETTE[0]!.hex);
    setLifeArea('');
    setError(null);
    setModalOpen(true);
  }

  function openEdit(habit: DecryptedHabit) {
    setEditing(habit);
    setName(habit.payload.name);
    setDescription(habit.payload.description ?? '');
    setFrequencyType(habit.payload.frequencyType);
    setColor(habit.payload.color);
    setLifeArea(habit.payload.lifeArea ?? '');
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await saveHabit({
        id: editing?.id,
        expectedVersion: editing?.version,
        sortOrder: editing?.sortOrder ?? habits.length,
        isArchived: editing?.isArchived ?? false,
        payload: {
          name: name.trim(),
          description: description.trim() || undefined,
          frequencyType,
          targetCount: 1,
          color,
          lifeArea: lifeArea.trim() || undefined,
          startDate: editing?.payload.startDate ?? today,
        },
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save habit');
    } finally {
      setBusy(false);
    }
  }

  async function toggleDay(habitId: string, dayKey: string) {
    const k = `${habitId}:${dayKey}`;
    if (togglingKey === k) return;
    setToggleError(null);
    setTogglingKey(k);
    try {
      const existing = logsByKey.get(k) ?? null;
      const nextStatus = existing?.payload.status === 'done' ? 'missed' : 'done';
      await setHabitLog({
        habitId,
        periodKey: dayKey,
        existing,
        payload: { status: nextStatus, value: nextStatus === 'done' ? 1 : 0 },
      });
    } catch (err) {
      setToggleError(err instanceof Error ? err.message : 'Failed to update habit log.');
    } finally {
      setTogglingKey(null);
    }
  }

  return (
    <div className="animate-fade-in mx-auto flex max-w-6xl flex-col gap-6 px-4 py-7 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-emerald-300/90 uppercase">
            Plan · Consistency Heatmap
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Habits
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Encrypted daily check-ins and streaks synced cleanly across sessions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            aria-label="Select month"
            type="month"
            value={monthKey}
            onChange={(e) => {
              if (/^\d{4}-\d{2}$/.test(e.target.value)) setMonthKey(e.target.value);
            }}
            className="input-base max-w-[180px] text-xs"
          />
          <button type="button" onClick={openNew} className="btn-primary">
            <Plus className="h-3.5 w-3.5" />
            New habit
          </button>
        </div>
      </header>

      {toggleError && (
        <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
          {toggleError}
        </p>
      )}

      {activeHabits.length === 0 ? (
        <div className="card-surface border-dashed p-10 text-center">
          <Flame className="mx-auto h-7 w-7 text-zinc-600" />
          <p className="mt-3 text-sm text-zinc-300">No habits yet.</p>
          <p className="mt-1 text-xs text-zinc-500">
            Add daily routines (Workout, Reading, Meditation, Coding…) to track streaks.
          </p>
          <button type="button" onClick={openNew} className="btn-secondary mt-4">
            <Plus className="h-3.5 w-3.5" /> Add first habit
          </button>
        </div>
      ) : (
        <div className="card-surface overflow-x-auto p-4">
          <table className="w-full min-w-[880px] border-separate border-spacing-0">
            <thead>
              <tr>
                <th className="surface-sticky sticky left-0 z-10 w-44 min-w-[11rem] border-b border-white/[0.06] pb-3 pr-3 text-left text-xs font-medium text-zinc-400">
                  Habit
                </th>
                <th className="surface-sticky sticky left-44 z-10 w-16 min-w-[4rem] border-b border-white/[0.06] pb-3 text-center text-xs font-medium text-zinc-400">
                  Streak
                </th>
                <th className="surface-sticky sticky left-60 z-10 w-14 min-w-[3.5rem] border-b border-r border-white/[0.06] pb-3 pr-2 text-center text-xs font-medium text-zinc-400">
                  Rate
                </th>
                {monthDays.map((day) => (
                  <th
                    key={day.ymd}
                    className={`border-b border-white/[0.06] pb-3 text-center font-mono text-[10px] ${
                      day.isWeekend ? 'bg-white/[0.025]' : ''
                    } ${day.ymd === today ? 'text-emerald-300' : 'text-zinc-500'}`}
                  >
                    <span
                      className={
                        day.ymd === today
                          ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 font-bold text-emerald-300 ring-1 ring-emerald-400/40'
                          : ''
                      }
                    >
                      {day.dayNum}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeHabits.map((habit) => {
                const palette = resolvePalette(habit.payload.color);
                const streak = computeStreak(habit.id, logsByKey, today);
                const doneCount = monthDays.filter(
                  (d) => logsByKey.get(`${habit.id}:${d.ymd}`)?.payload.status === 'done',
                ).length;
                const pct =
                  elapsedDaysInMonth > 0
                    ? Math.min(100, Math.round((doneCount / elapsedDaysInMonth) * 100))
                    : null;

                return (
                  <tr key={habit.id} className="group">
                    <td className="surface-sticky sticky left-0 z-10 w-44 min-w-[11rem] border-b border-white/[0.05] py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => openEdit(habit)}
                        className="flex max-w-full items-center gap-2 text-left text-sm font-medium text-zinc-100 transition hover:text-emerald-300"
                      >
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${palette.dotClass}`} />
                        <span className="truncate">{habit.payload.name}</span>
                      </button>
                    </td>
                    <td className="surface-sticky sticky left-44 z-10 w-16 min-w-[4rem] border-b border-white/[0.05] py-2.5 text-center">
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-300">
                        <Flame className="h-3.5 w-3.5" />
                        {streak}
                      </span>
                    </td>
                    <td className="surface-sticky sticky left-60 z-10 w-14 min-w-[3.5rem] border-b border-r border-white/[0.05] py-2.5 pr-2 text-center font-mono text-[11px] tabular-nums text-zinc-300">
                      {pct === null ? '—' : `${pct}%`}
                    </td>
                    {monthDays.map((day) => {
                      const log = logsByKey.get(`${habit.id}:${day.ymd}`);
                      const done = log?.payload.status === 'done';
                      return (
                        <td
                          key={day.ymd}
                          className={`border-b border-white/[0.05] px-0.5 py-2 text-center ${
                            day.isWeekend ? 'bg-white/[0.025]' : ''
                          }`}
                        >
                          <button
                            type="button"
                            aria-pressed={done}
                            aria-label={`${habit.payload.name} on ${day.ymd}`}
                            disabled={togglingKey === `${habit.id}:${day.ymd}`}
                            onClick={() => void toggleDay(habit.id, day.ymd)}
                            className={`mx-auto flex h-5 w-5 items-center justify-center rounded-[4px] border transition ${
                              done
                                ? `${palette.cellClass} text-zinc-50`
                                : day.ymd === today
                                  ? 'border-emerald-400/55 bg-emerald-500/[0.06] hover:bg-emerald-500/15'
                                  : 'surface-inset-solid border-white/[0.09] hover:border-white/25'
                            }`}
                          >
                            {done && <Check className="h-3 w-3" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <ModalDialog
          title={editing ? 'Edit Habit' : 'New Habit'}
          subtitle="Encrypted habit definitions and daily logs."
          icon={<Flame className="h-4 w-4 text-amber-300" />}
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Read 20 pages" className="input-base" required />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Frequency</span>
                <select value={frequencyType} onChange={(e) => setFrequencyType(e.target.value as HabitFrequencyType)} className="input-base">
                  <option value="daily">Daily</option>
                  <option value="weekly_count">Weekly target</option>
                  <option value="specific_days">Specific days</option>
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Life area</span>
                <input value={lifeArea} onChange={(e) => setLifeArea(e.target.value)} placeholder="Health" className="input-base" />
              </label>
            </div>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-zinc-300">Color</span>
              <div className="flex flex-wrap gap-2">
                {COLOR_PALETTE.map((option) => (
                  <button
                    key={option.hex}
                    type="button"
                    aria-label={`Select color ${option.label}`}
                    onClick={() => setColor(option.hex)}
                    className={`h-7 w-7 rounded-full transition ${option.swatchClass} ${
                      color.toLowerCase() === option.hex
                        ? 'ring-2 ring-zinc-100 ring-offset-2 ring-offset-modal'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Notes (encrypted)</span>
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="input-base" />
            </label>
            {error && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
              {editing ? (
                <ConfirmDeleteButton
                  disabled={busy}
                  ariaLabel={`Delete habit ${editing.payload.name}`}
                  onConfirm={async () => {
                    await deleteHabit(editing);
                    setModalOpen(false);
                  }}
                />
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="btn-primary">
                  {busy ? 'Encrypting…' : 'Save habit'}
                </button>
              </div>
            </div>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
