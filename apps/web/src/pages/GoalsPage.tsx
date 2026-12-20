import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, Target, Trash2, X } from 'lucide-react';
import {
  getIsoWeekKey,
  getTodayIsoDate,
  type GoalGranularity,
  type GoalStatus,
} from '@life-tracker/contracts';
import { useData, type DecryptedGoal } from '../context/DataContext';

const TABS: Array<{ id: GoalGranularity; label: string }> = [
  { id: 'YEARLY', label: 'Yearly' },
  { id: 'MONTHLY', label: 'Monthly' },
  { id: 'WEEKLY', label: 'Weekly' },
  { id: 'DAILY', label: 'Daily' },
];

function defaultPeriodFor(granularity: GoalGranularity, today: string): string {
  if (granularity === 'YEARLY') return today.slice(0, 4);
  if (granularity === 'MONTHLY') return today.slice(0, 7);
  if (granularity === 'WEEKLY') return getIsoWeekKey(today);
  return today;
}

const STATUS_BADGE: Record<GoalStatus, string> = {
  ACTIVE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  COMPLETED: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
  ARCHIVED: 'border-stone-700 bg-stone-800/60 text-stone-400',
  DROPPED: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
};

export function GoalsPage() {
  const { goals, goalCheckIns, saveGoal, deleteGoal, addGoalCheckIn } = useData();
  const today = getTodayIsoDate();

  const [tab, setTab] = useState<GoalGranularity>('YEARLY');
  const [periodFilter, setPeriodFilter] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DecryptedGoal | null>(null);
  const [checkInGoal, setCheckInGoal] = useState<DecryptedGoal | null>(null);
  const [checkInPct, setCheckInPct] = useState(50);
  const [checkInNote, setCheckInNote] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [periodKey, setPeriodKey] = useState(defaultPeriodFor('YEARLY', today));
  const [parentGoalId, setParentGoalId] = useState<string>('');
  const [status, setStatus] = useState<GoalStatus>('ACTIVE');
  const [progressPct, setProgressPct] = useState(0);
  const [priority, setPriority] = useState(3);
  const [lifeArea, setLifeArea] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleGoals = useMemo(() => {
    const q = periodFilter.trim();
    return goals.filter(
      (g) => g.granularity === tab && (!q || g.periodKey.includes(q)),
    );
  }, [goals, tab, periodFilter]);

  const parentCandidates = useMemo(() => {
    const order: GoalGranularity[] = ['YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY'];
    const idx = order.indexOf(tab);
    if (idx <= 0) return [];
    const allowed = new Set(order.slice(0, idx));
    return goals.filter((g) => allowed.has(g.granularity) && g.id !== editing?.id);
  }, [goals, tab, editing]);

  const goalById = useMemo(() => {
    const m = new Map<string, DecryptedGoal>();
    for (const g of goals) m.set(g.id, g);
    return m;
  }, [goals]);

  const childrenCount = useMemo(() => {
    const m = new Map<string, { total: number; done: number }>();
    for (const g of goals) {
      if (!g.parentGoalId) continue;
      const entry = m.get(g.parentGoalId) ?? { total: 0, done: 0 };
      entry.total += 1;
      if (g.payload.status === 'COMPLETED') entry.done += 1;
      m.set(g.parentGoalId, entry);
    }
    return m;
  }, [goals]);

  function openNew() {
    setEditing(null);
    setTitle('');
    setDescription('');
    setPeriodKey(defaultPeriodFor(tab, today));
    setParentGoalId('');
    setStatus('ACTIVE');
    setProgressPct(0);
    setPriority(3);
    setLifeArea('');
    setError(null);
    setModalOpen(true);
  }

  function openEdit(goal: DecryptedGoal) {
    setEditing(goal);
    setTitle(goal.payload.title);
    setDescription(goal.payload.description ?? '');
    setPeriodKey(goal.periodKey);
    setParentGoalId(goal.parentGoalId ?? '');
    setStatus(goal.payload.status);
    setProgressPct(goal.payload.progressPct);
    setPriority(goal.payload.priority);
    setLifeArea(goal.payload.lifeArea ?? '');
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const occurredYear = Number(periodKey.slice(0, 4));
      await saveGoal({
        id: editing?.id,
        expectedVersion: editing?.version,
        parentGoalId: parentGoalId || null,
        granularity: editing?.granularity ?? tab,
        periodKey: periodKey.trim(),
        occurredYear,
        sortOrder: editing?.sortOrder ?? visibleGoals.length,
        payload: {
          title: title.trim(),
          description: description.trim() || undefined,
          status,
          progressPct: Math.min(100, Math.max(0, Number(progressPct))),
          priority: Math.min(5, Math.max(1, Number(priority))),
          lifeArea: lifeArea.trim() || undefined,
        },
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save goal');
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckIn(event: FormEvent) {
    event.preventDefault();
    if (!checkInGoal) return;
    setBusy(true);
    try {
      await addGoalCheckIn({
        goalId: checkInGoal.id,
        periodKey: today,
        occurredYear: Number(today.slice(0, 4)),
        payload: {
          progressPct: Number(checkInPct),
          note: checkInNote.trim() || undefined,
          recordedAt: new Date().toISOString(),
        },
      });
      await saveGoal({
        id: checkInGoal.id,
        expectedVersion: checkInGoal.version,
        parentGoalId: checkInGoal.parentGoalId,
        granularity: checkInGoal.granularity,
        periodKey: checkInGoal.periodKey,
        occurredYear: checkInGoal.occurredYear,
        sortOrder: checkInGoal.sortOrder,
        payload: {
          ...checkInGoal.payload,
          progressPct: Number(checkInPct),
          status: Number(checkInPct) >= 100 ? 'COMPLETED' : checkInGoal.payload.status,
        },
      });
      setCheckInGoal(null);
      setCheckInNote('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-emerald-300 uppercase">
            Plan · Cascading Goals
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-50">
            Goals
          </h1>
          <p className="mt-0.5 text-sm text-stone-400">
            Connect daily actions up through weekly, monthly, and yearly goals — all encrypted in browser.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" />
          New {tab.toLowerCase()} goal
        </button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-stone-800 bg-stone-900 p-0.5 text-xs">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 transition ${
                tab === t.id
                  ? 'bg-emerald-500/20 font-medium text-emerald-200'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          placeholder={`Filter period (e.g. ${defaultPeriodFor(tab, today)})`}
          className="input-base max-w-[220px] font-mono text-xs"
        />
      </div>

      {visibleGoals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-800 bg-stone-900/30 p-10 text-center">
          <Target className="mx-auto h-7 w-7 text-stone-600" />
          <p className="mt-3 text-sm text-stone-300">No {tab.toLowerCase()} goals yet.</p>
          <p className="mt-1 text-xs text-stone-500">
            Create one and link it to a higher-level goal to build your cascade.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleGoals.map((goal) => {
            const parent = goal.parentGoalId ? goalById.get(goal.parentGoalId) : null;
            const childStat = childrenCount.get(goal.id);
            const goalLogs = goalCheckIns.filter((c) => c.goalId === goal.id);
            return (
              <article
                key={goal.id}
                className="flex flex-col gap-3 rounded-xl border border-stone-800 bg-stone-900/50 p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-emerald-300">
                        {goal.periodKey}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_BADGE[goal.payload.status]}`}
                      >
                        {goal.payload.status}
                      </span>
                      {goal.payload.lifeArea && (
                        <span className="text-[11px] text-stone-500">
                          {goal.payload.lifeArea}
                        </span>
                      )}
                    </div>
                    <h2 className="text-sm font-semibold text-stone-100">
                      {goal.payload.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(goal)}
                    className="rounded px-2 py-1 text-xs text-stone-400 hover:bg-stone-800 hover:text-stone-100"
                  >
                    Edit
                  </button>
                </div>

                {parent && (
                  <p className="text-[11px] text-stone-400">
                    ↳ Supports <span className="text-stone-200">{parent.payload.title}</span> (
                    {parent.periodKey})
                  </p>
                )}

                {goal.payload.description && (
                  <p className="text-xs text-stone-400">{goal.payload.description}</p>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] tabular-nums text-stone-400">
                    <span>Progress</span>
                    <span className="font-medium text-stone-200">
                      {goal.payload.progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all"
                      style={{ width: `${goal.payload.progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-800/80 pt-3 text-xs">
                  <span className="text-stone-500">
                    {childStat ? `${childStat.done}/${childStat.total} child goals` : ''}
                    {childStat && goalLogs.length > 0 ? ' · ' : ''}
                    {goalLogs.length > 0 ? `${goalLogs.length} check-ins` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckInGoal(goal);
                      setCheckInPct(goal.payload.progressPct);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-stone-700 px-2.5 py-1 text-xs text-stone-200 hover:border-emerald-500/50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                    Check in
                  </button>
                </div>
              </article>
            );
          })}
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
                {editing ? 'Edit Goal' : `New ${tab.toLowerCase()} Goal`}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close">
                <X className="h-4 w-4 text-stone-400" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
              <label className="block space-y-1 text-xs text-stone-300">
                <span>Title</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className="input-base" required />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Period key</span>
                  <input value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} className="input-base font-mono" required />
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Status</span>
                  <select value={status} onChange={(e) => setStatus(e.target.value as GoalStatus)} className="input-base">
                    <option value="ACTIVE">Active</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="ARCHIVED">Archived</option>
                    <option value="DROPPED">Dropped</option>
                  </select>
                </label>
              </div>
              {parentCandidates.length > 0 && (
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Parent goal (optional)</span>
                  <select value={parentGoalId} onChange={(e) => setParentGoalId(e.target.value)} className="input-base">
                    <option value="">None</option>
                    {parentCandidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.granularity} · {p.periodKey}] {p.payload.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Progress %</span>
                  <input type="number" min={0} max={100} value={progressPct} onChange={(e) => setProgressPct(Number(e.target.value))} className="input-base" />
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Priority (1–5)</span>
                  <input type="number" min={1} max={5} value={priority} onChange={(e) => setPriority(Number(e.target.value))} className="input-base" />
                </label>
                <label className="block space-y-1 text-xs text-stone-300">
                  <span>Area</span>
                  <input value={lifeArea} onChange={(e) => setLifeArea(e.target.value)} placeholder="Health" className="input-base" />
                </label>
              </div>
              <label className="block space-y-1 text-xs text-stone-300">
                <span>Notes</span>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="input-base" />
              </label>
              {error && <p className="text-xs text-rose-300">{error}</p>}
              <div className="flex items-center justify-between pt-2">
                {editing ? (
                  <button
                    type="button"
                    onClick={() => void deleteGoal(editing).then(() => setModalOpen(false))}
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
                  {busy ? 'Encrypting…' : 'Save goal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {checkInGoal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleCheckIn(e)}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-stone-800 bg-stone-900 p-6"
          >
            <h2 className="text-base font-semibold text-stone-100">
              Check in: {checkInGoal.payload.title}
            </h2>
            <label className="block space-y-1 text-xs text-stone-300">
              <span>Updated progress ({checkInPct}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={checkInPct}
                onChange={(e) => setCheckInPct(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </label>
            <label className="block space-y-1 text-xs text-stone-300">
              <span>Note (encrypted)</span>
              <textarea
                rows={2}
                value={checkInNote}
                onChange={(e) => setCheckInNote(e.target.value)}
                className="input-base"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCheckInGoal(null)}
                className="rounded-lg border border-stone-700 px-3 py-1.5 text-xs text-stone-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-medium text-stone-950"
              >
                Save check-in
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
