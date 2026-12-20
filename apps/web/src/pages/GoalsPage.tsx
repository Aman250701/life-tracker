import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Edit3, Plus, Target } from 'lucide-react';
import {
  getIsoWeekDateRange,
  getIsoWeekKey,
  getTodayIsoDate,
  parseIsoDate,
  type GoalGranularity,
  type GoalStatus,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { ModalDialog } from '../components/ModalDialog';
import { useData, type DecryptedGoal } from '../context/DataContext';

const TABS: Array<{ id: GoalGranularity; label: string }> = [
  { id: 'YEARLY', label: 'Yearly' },
  { id: 'MONTHLY', label: 'Monthly' },
  { id: 'WEEKLY', label: 'Weekly' },
  { id: 'DAILY', label: 'Daily' },
];

const PROGRESS_PRESETS = [25, 50, 75, 100] as const;

function defaultPeriodFor(granularity: GoalGranularity, today: string): string {
  if (granularity === 'YEARLY') return today.slice(0, 4);
  if (granularity === 'MONTHLY') return today.slice(0, 7);
  if (granularity === 'WEEKLY') return getIsoWeekKey(today);
  return today;
}

const STATUS_BADGE: Record<GoalStatus, string> = {
  ACTIVE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  COMPLETED: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
  ARCHIVED: 'border-white/10 bg-white/[0.05] text-zinc-400',
  DROPPED: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
};

const PROGRESS_BAR: Record<GoalStatus, string> = {
  ACTIVE: 'bg-gradient-to-r from-emerald-500 to-emerald-300',
  COMPLETED: 'bg-gradient-to-r from-sky-500 to-sky-300',
  ARCHIVED: 'bg-zinc-500',
  DROPPED: 'bg-rose-400/80',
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
  const [checkInError, setCheckInError] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [periodKey, setPeriodKey] = useState(defaultPeriodFor('YEARLY', today));
  const [weeklyAnchorDate, setWeeklyAnchorDate] = useState(today);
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
    setWeeklyAnchorDate(today);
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
    if (goal.granularity === 'WEEKLY') {
      try {
        setWeeklyAnchorDate(getIsoWeekDateRange(goal.periodKey).startDate);
      } catch {
        setWeeklyAnchorDate(today);
      }
    }
    setParentGoalId(goal.parentGoalId ?? '');
    setStatus(goal.payload.status);
    setProgressPct(goal.payload.progressPct);
    setPriority(goal.payload.priority);
    setLifeArea(goal.payload.lifeArea ?? '');
    setError(null);
    setModalOpen(true);
  }

  function openCheckIn(goal: DecryptedGoal) {
    setCheckInGoal(goal);
    setCheckInPct(goal.payload.progressPct);
    setCheckInNote('');
    setCheckInError(null);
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
    setCheckInError(null);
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
    } catch (err) {
      setCheckInError(err instanceof Error ? err.message : 'Failed to save check-in');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-fade-in mx-auto flex max-w-5xl flex-col gap-6 px-4 py-7 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-emerald-300/90 uppercase">
            Plan · Cascading Goals
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Goals
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Connect daily actions up through weekly, monthly, and yearly goals — all encrypted in browser.
          </p>
        </div>
        <button type="button" onClick={openNew} className="btn-primary">
          <Plus className="h-3.5 w-3.5" />
          New {tab.toLowerCase()} goal
        </button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="segmented-track text-xs">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 transition ${
                tab === t.id
                  ? 'bg-emerald-500/20 font-medium text-emerald-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          aria-label="Filter goals by period"
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          placeholder={`Filter period (e.g. ${defaultPeriodFor(tab, today)})`}
          className="input-base max-w-[230px] font-mono text-xs"
        />
      </div>

      {visibleGoals.length === 0 ? (
        <div className="card-surface border-dashed p-10 text-center">
          <Target className="mx-auto h-7 w-7 text-zinc-600" />
          <p className="mt-3 text-sm text-zinc-300">No {tab.toLowerCase()} goals yet.</p>
          <p className="mt-1 text-xs text-zinc-500">
            Create one and link it to a higher-level goal to build your cascade.
          </p>
          <button type="button" onClick={openNew} className="btn-secondary mt-4">
            <Plus className="h-3.5 w-3.5" /> Create {tab.toLowerCase()} goal
          </button>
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
                className="card-surface flex flex-col gap-3 p-5 transition hover:border-white/[0.14]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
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
                        <span className="text-[11px] text-zinc-500">
                          {goal.payload.lifeArea}
                        </span>
                      )}
                    </div>
                    <h2 className="text-sm font-semibold text-zinc-100">
                      {goal.payload.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(goal)}
                    aria-label={`Edit ${goal.payload.title}`}
                    className="btn-secondary shrink-0 px-2.5 py-1 text-xs"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>
                </div>

                {parent && (
                  <p className="text-[11px] text-zinc-400">
                    ↳ Supports <span className="text-zinc-200">{parent.payload.title}</span> (
                    {parent.periodKey})
                  </p>
                )}

                {goal.payload.description && (
                  <p className="text-xs leading-relaxed text-zinc-400">{goal.payload.description}</p>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] tabular-nums text-zinc-400">
                    <span>Progress</span>
                    <span className="font-medium text-zinc-200">
                      {goal.payload.progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${PROGRESS_BAR[goal.payload.status]}`}
                      style={{ width: `${goal.payload.progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
                  <span className="text-zinc-500">
                    {childStat ? `${childStat.done}/${childStat.total} child goals` : ''}
                    {childStat && goalLogs.length > 0 ? ' · ' : ''}
                    {goalLogs.length > 0 ? `${goalLogs.length} check-in${goalLogs.length === 1 ? '' : 's'}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => openCheckIn(goal)}
                    className="btn-secondary px-2.5 py-1 text-xs"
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
        <ModalDialog
          title={editing ? 'Edit Goal' : `New ${tab.toLowerCase()} Goal`}
          subtitle="Stored encrypted with client-side keys."
          icon={<Target className="h-4 w-4 text-emerald-300" />}
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="input-base" required />
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(() => {
                const activeGranularity = editing?.granularity ?? tab;
                if (activeGranularity === 'DAILY') {
                  return (
                    <label className="block space-y-1 text-xs font-medium text-zinc-300">
                      <span>Day</span>
                      <input
                        type="date"
                        value={/^\d{4}-\d{2}-\d{2}$/.test(periodKey) ? periodKey : ''}
                        onChange={(e) => {
                          if (e.target.value) setPeriodKey(e.target.value);
                        }}
                        className="input-base font-mono"
                        required
                      />
                    </label>
                  );
                }
                if (activeGranularity === 'MONTHLY') {
                  return (
                    <label className="block space-y-1 text-xs font-medium text-zinc-300">
                      <span>Month</span>
                      <input
                        type="month"
                        value={/^\d{4}-\d{2}$/.test(periodKey) ? periodKey : ''}
                        onChange={(e) => {
                          if (e.target.value) setPeriodKey(e.target.value);
                        }}
                        className="input-base font-mono"
                        required
                      />
                    </label>
                  );
                }
                if (activeGranularity === 'WEEKLY') {
                  let rangeLabel = '';
                  try {
                    const r = getIsoWeekDateRange(periodKey);
                    rangeLabel = `${r.startDate} → ${r.endDate}`;
                  } catch {
                    rangeLabel = '';
                  }
                  return (
                    <label className="block space-y-1 text-xs font-medium text-zinc-300">
                      <span>Pick any day in week ({periodKey})</span>
                      <input
                        type="date"
                        value={weeklyAnchorDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setWeeklyAnchorDate(val);
                          if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                            try {
                              parseIsoDate(val);
                              setPeriodKey(getIsoWeekKey(val));
                            } catch {
                              // Wait for valid date
                            }
                          }
                        }}
                        className="input-base font-mono"
                        required
                      />
                      {rangeLabel && (
                        <span className="block font-mono text-[10px] text-zinc-500">
                          {rangeLabel}
                        </span>
                      )}
                    </label>
                  );
                }
                return (
                  <label className="block space-y-1 text-xs font-medium text-zinc-300">
                    <span>Year</span>
                    <input
                      type="number"
                      min={1900}
                      max={2200}
                      step={1}
                      value={periodKey}
                      onChange={(e) => setPeriodKey(e.target.value.slice(0, 4))}
                      className="input-base font-mono"
                      required
                    />
                  </label>
                );
              })()}
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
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
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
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
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Progress %</span>
                <input type="number" min={0} max={100} value={progressPct} onChange={(e) => setProgressPct(Number(e.target.value))} className="input-base" />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Priority (1–5)</span>
                <input type="number" min={1} max={5} value={priority} onChange={(e) => setPriority(Number(e.target.value))} className="input-base" />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Area</span>
                <input value={lifeArea} onChange={(e) => setLifeArea(e.target.value)} placeholder="Health" className="input-base" />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Notes</span>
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
                  ariaLabel={`Delete goal ${editing.payload.title}`}
                  onConfirm={async () => {
                    await deleteGoal(editing);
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
                  {busy ? 'Encrypting…' : 'Save goal'}
                </button>
              </div>
            </div>
          </form>
        </ModalDialog>
      )}

      {checkInGoal && (
        <ModalDialog
          title={`Check in: ${checkInGoal.payload.title}`}
          subtitle="Setting 100% automatically marks this goal completed."
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-300" />}
          maxWidthClass="max-w-sm"
          onClose={() => setCheckInGoal(null)}
        >
          <form onSubmit={(e) => void handleCheckIn(e)} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-300">
                <label htmlFor="checkInRange">Updated progress</label>
                <span className="font-mono text-emerald-300">{checkInPct}%</span>
              </div>
              <input
                id="checkInRange"
                type="range"
                min={0}
                max={100}
                value={checkInPct}
                onChange={(e) => setCheckInPct(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {PROGRESS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCheckInPct(preset)}
                    className={`rounded-md border py-1 font-mono text-[11px] transition ${
                      checkInPct === preset
                        ? preset === 100
                          ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                          : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/10 bg-[#0b0c0e]/70 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Note (encrypted)</span>
              <textarea
                rows={2}
                value={checkInNote}
                onChange={(e) => setCheckInNote(e.target.value)}
                placeholder="What moved this forward?"
                className="input-base"
              />
            </label>
            {checkInError && (
              <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {checkInError}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-white/[0.07] pt-3">
              <button type="button" onClick={() => setCheckInGoal(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-primary">
                {busy ? 'Saving…' : 'Save check-in'}
              </button>
            </div>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
