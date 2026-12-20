import { useMemo, useState, type FormEvent } from 'react';
import { Check, Flame, Plus, Trash2, X } from 'lucide-react';
import {
  daysInMonth,
  getTodayIsoDate,
  type HabitFrequencyType,
} from '@life-tracker/contracts';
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
      return `${monthKey}-${d}`;
    });
  }, [monthKey]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.isArchived), [habits]);

  function openNew() {
    setEditing(null);
    setName('');
    setDescription('');
    setFrequencyType('daily');
    setColor(COLOR_PALETTE[0]!.hex);
    setLifeArea('');
    setModalOpen(true);
  }

  function openEdit(habit: DecryptedHabit) {
    setEditing(habit);
    setName(habit.payload.name);
    setDescription(habit.payload.description ?? '');
    setFrequencyType(habit.payload.frequencyType);
    setColor(habit.payload.color);
    setLifeArea(habit.payload.lifeArea ?? '');
    setModalOpen(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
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
    } finally {
      setBusy(false);
    }
  }

  async function toggleDay(habitId: string, dayKey: string) {
    const k = `${habitId}:${dayKey}`;
    if (togglingKey === k) return;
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
    } finally {
      setTogglingKey(null);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-emerald-300 uppercase">
            Plan · Consistency Heatmap
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-50">
            Habits
          </h1>
          <p className="mt-0.5 text-sm text-stone-400">
            Encrypted daily check-ins and streaks synced cleanly across sessions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="input-base max-w-[155px] text-xs"
          />
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            New habit
          </button>
        </div>
      </header>

      {activeHabits.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-800 bg-stone-900/30 p-10 text-center">
          <p className="text-sm text-stone-300">No habits yet.</p>
          <p className="mt-1 text-xs text-stone-500">
            Add daily routines (Workout, Reading, Meditation, Coding…) to track streaks.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-800 bg-stone-900/40 p-4">
          <table className="w-full min-w-[780px] border-collapse">
            <thead>
              <tr>
                <th className="w-48 pb-3 text-left text-xs font-medium text-stone-400">
                  Habit
                </th>
                <th className="w-16 pb-3 text-center text-xs font-medium text-stone-400">
                  Streak
                </th>
                {monthDays.map((day) => (
                  <th
                    key={day}
                    className={`pb-3 text-center font-mono text-[10px] ${
                      day === today ? 'font-bold text-emerald-300' : 'text-stone-500'
                    }`}
                  >
                    {Number(day.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/70">
              {activeHabits.map((habit) => {
                const palette = resolvePalette(habit.payload.color);
                const streak = computeStreak(habit.id, logsByKey, today);
                return (
                  <tr key={habit.id}>
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        onClick={() => openEdit(habit)}
                        className="flex items-center gap-2 text-left text-sm font-medium text-stone-100 hover:text-emerald-300"
                      >
                        <span className={`h-2.5 w-2.5 rounded-full ${palette.dotClass}`} />
                        <span className="truncate">{habit.payload.name}</span>
                      </button>
                    </td>
                    <td className="py-3 text-center">
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-300">
                        <Flame className="h-3.5 w-3.5" />
                        {streak}
                      </span>
                    </td>
                    {monthDays.map((day) => {
                      const log = logsByKey.get(`${habit.id}:${day}`);
                      const done = log?.payload.status === 'done';
                      return (
                        <td key={day} className="px-0.5 py-2 text-center">
                          <button
                            type="button"
                            aria-label={`${habit.payload.name} on ${day}`}
                            disabled={togglingKey === `${habit.id}:${day}`}
                            onClick={() => void toggleDay(habit.id, day)}
                            className={`mx-auto flex h-5 w-5 items-center justify-center rounded-[4px] border transition ${
                              done
                                ? `${palette.cellClass} text-stone-50`
                                : day === today
                                  ? 'border-emerald-500/50 bg-stone-900 hover:bg-stone-800'
                                  : 'border-stone-800 bg-stone-950 hover:border-stone-600'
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
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-800 bg-stone-900 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-stone-100">
                {editing ? 'Edit Habit' : 'New Habit'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close">
                <X className="h-4 w-4 text-stone-400" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <label className="block space-y-1 text-xs text-stone-300">
                <span>Name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Read 20 pages" className="input-base" required />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Frequency</span>
                  <select value={frequencyType} onChange={(e) => setFrequencyType(e.target.value as HabitFrequencyType)} className="input-base">
                    <option value="daily">Daily</option>
                    <option value="weekly_count">Weekly target</option>
                    <option value="specific_days">Specific days</option>
                  </select>
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Life area</span>
                  <input value={lifeArea} onChange={(e) => setLifeArea(e.target.value)} placeholder="Health" className="input-base" />
                </label>
              </div>
              <div className="space-y-1.5">
                <span className="text-xs text-stone-300">Color</span>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PALETTE.map((option) => (
                    <button
                      key={option.hex}
                      type="button"
                      onClick={() => setColor(option.hex)}
                      className={`h-7 w-7 rounded-full ${option.swatchClass} ${
                        color.toLowerCase() === option.hex
                          ? 'ring-2 ring-stone-100 ring-offset-2 ring-offset-stone-900'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <label className="block space-y-1 text-xs text-stone-300">
                <span>Notes (encrypted)</span>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="input-base" />
              </label>
              <div className="flex items-center justify-between pt-2">
                {editing ? (
                  <button
                    type="button"
                    onClick={() => void deleteHabit(editing).then(() => setModalOpen(false))}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400"
                >
                  {busy ? 'Encrypting…' : 'Save habit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
