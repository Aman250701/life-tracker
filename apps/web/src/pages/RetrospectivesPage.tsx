import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  formatMinor,
  getTodayIsoDate,
  summarizeCashflow,
  type RetrospectivePeriodType,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { useData } from '../context/DataContext';
import { useVault } from '../context/VaultContext';

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function parseLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function RetrospectivesPage() {
  const { profile } = useVault();
  const {
    journalEntries,
    goals,
    habitLogs,
    financeTransactions,
    trips,
    tripStops,
    mediaItems,
    retrospectives,
    saveRetrospective,
    deleteRetrospective,
  } = useData();

  const today = getTodayIsoDate();
  const currency = profile?.baseCurrency ?? 'INR';

  const [periodType, setPeriodType] = useState<RetrospectivePeriodType>('MONTHLY');
  const [monthKey, setMonthKey] = useState(today.slice(0, 7));
  const [yearKey, setYearKey] = useState(today.slice(0, 4));
  const [viewTab, setViewTab] = useState<'write' | 'split' | 'preview'>('split');

  const activeKey = periodType === 'MONTHLY' ? monthKey : yearKey;
  const existing = useMemo(
    () =>
      retrospectives.find(
        (r) => r.periodType === periodType && r.periodKey === activeKey,
      ) ?? null,
    [retrospectives, periodType, activeKey],
  );

  // Auto-computed client-side stats roll-up (strictly in browser RAM)
  const rollUp = useMemo(() => {
    const matchesPeriod = (key: string) =>
      periodType === 'MONTHLY'
        ? key.startsWith(activeKey)
        : key.slice(0, 4) === activeKey;

    const journals = journalEntries.filter((j) =>
      matchesPeriod(j.payload.weekStartDate ?? `${j.occurredYear}`),
    );
    const moods = journals
      .map((j) => j.payload.moodScore)
      .filter((m): m is number => m !== null);
    const avgMood =
      moods.length > 0
        ? Number((moods.reduce((a, b) => a + b, 0) / moods.length).toFixed(1))
        : null;

    const habitsDone = habitLogs.filter(
      (l) => l.payload.status === 'done' && matchesPeriod(l.periodKey),
    ).length;

    const periodGoals = goals.filter((g) => matchesPeriod(g.periodKey));
    const goalsCompleted = periodGoals.filter((g) => g.payload.status === 'COMPLETED').length;

    const cashflow = summarizeCashflow(
      financeTransactions
        .filter((t) => matchesPeriod(t.periodKey))
        .map((t) => t.payload),
    );

    const periodTrips = trips.filter((t) => matchesPeriod(t.periodKey));
    const periodTripIds = new Set(periodTrips.map((t) => t.id));
    const countries = new Set(
      tripStops
        .filter((s) => periodTripIds.has(s.tripId))
        .map((s) => s.payload.countryCode.toUpperCase()),
    );

    const mediaCompleted = mediaItems.filter(
      (m) =>
        m.payload.status === 'completed' &&
        matchesPeriod(m.payload.finishedDate ?? String(m.occurredYear ?? '')),
    ).length;

    return {
      journalWeeks: journals.length,
      avgMood,
      habitsDone,
      goalsCompleted,
      goalsTotal: periodGoals.length,
      incomeMinor: cashflow.incomeMinor,
      expenseMinor: cashflow.expenseMinor,
      netMinor: cashflow.netMinor,
      tripsCount: periodTrips.length,
      countriesVisited: countries.size,
      mediaCompleted,
    };
  }, [
    periodType,
    activeKey,
    journalEntries,
    habitLogs,
    goals,
    financeTransactions,
    trips,
    tripStops,
    mediaItems,
  ]);

  const [title, setTitle] = useState('');
  const [summaryMarkdown, setSummaryMarkdown] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [winsRaw, setWinsRaw] = useState('');
  const [challengesRaw, setChallengesRaw] = useState('');
  const [lessonsRaw, setLessonsRaw] = useState('');
  const [gratitudeRaw, setGratitudeRaw] = useState('');
  const [memoriesRaw, setMemoriesRaw] = useState('');
  const [intentionsRaw, setIntentionsRaw] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const prevPeriodRef = useRef<string | null>(null);
  useEffect(() => {
    const periodId = `${periodType}:${activeKey}`;
    if (prevPeriodRef.current !== periodId) {
      prevPeriodRef.current = periodId;
      setFeedback(null);
      setError(null);
    }
    if (existing) {
      setTitle(existing.payload.title);
      setSummaryMarkdown(existing.payload.summaryMarkdown);
      setRating(existing.payload.rating);
      setWinsRaw(existing.payload.wins.join('\n'));
      setChallengesRaw(existing.payload.challenges.join('\n'));
      setLessonsRaw(existing.payload.lessons.join('\n'));
      setGratitudeRaw(existing.payload.gratitude.join('\n'));
      setMemoriesRaw(existing.payload.topMemories.join('\n'));
      setIntentionsRaw(existing.payload.intentions.join('\n'));
    } else {
      setTitle('');
      setSummaryMarkdown('');
      setRating(null);
      setWinsRaw('');
      setChallengesRaw('');
      setLessonsRaw('');
      setGratitudeRaw('');
      setMemoriesRaw('');
      setIntentionsRaw('');
    }
  }, [activeKey, periodType, existing]);

  const isDirty = useMemo(
    () =>
      title !== (existing?.payload.title ?? '') ||
      summaryMarkdown !== (existing?.payload.summaryMarkdown ?? '') ||
      rating !== (existing?.payload.rating ?? null) ||
      winsRaw !== (existing?.payload.wins.join('\n') ?? '') ||
      challengesRaw !== (existing?.payload.challenges.join('\n') ?? '') ||
      lessonsRaw !== (existing?.payload.lessons.join('\n') ?? '') ||
      gratitudeRaw !== (existing?.payload.gratitude.join('\n') ?? '') ||
      memoriesRaw !== (existing?.payload.topMemories.join('\n') ?? '') ||
      intentionsRaw !== (existing?.payload.intentions.join('\n') ?? ''),
    [
      existing,
      title,
      summaryMarkdown,
      rating,
      winsRaw,
      challengesRaw,
      lessonsRaw,
      gratitudeRaw,
      memoriesRaw,
      intentionsRaw,
    ],
  );

  const performSave = useCallback(async () => {
    setFeedback(null);
    setError(null);
    setSaving(true);
    try {
      const saved = await saveRetrospective({
        id: existing?.id,
        expectedVersion: existing?.version,
        periodType,
        periodKey: activeKey,
        payload: {
          title: title.trim(),
          summaryMarkdown,
          rating,
          wins: parseLines(winsRaw),
          challenges: parseLines(challengesRaw),
          lessons: parseLines(lessonsRaw),
          gratitude: parseLines(gratitudeRaw),
          topMemories: parseLines(memoriesRaw),
          intentions: parseLines(intentionsRaw),
          statsSnapshot: rollUp,
        },
      });
      setFeedback(`Saved encrypted v${saved.version}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save retrospective');
    } finally {
      setSaving(false);
    }
  }, [
    activeKey,
    challengesRaw,
    existing?.id,
    existing?.version,
    gratitudeRaw,
    intentionsRaw,
    lessonsRaw,
    memoriesRaw,
    periodType,
    rating,
    rollUp,
    saveRetrospective,
    summaryMarkdown,
    title,
    winsRaw,
  ]);

  const saveRef = useRef(performSave);
  saveRef.current = performSave;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!saving) void saveRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving]);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    await performSave();
  }

  return (
    <div className="animate-fade-in mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 lg:flex-row lg:px-8">
      {/* Left rail: saved retrospectives */}
      <aside className="flex w-full shrink-0 flex-col gap-4 lg:w-64">
        <div className="card-surface space-y-3 p-4">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-zinc-300 uppercase">
            Cadence
          </p>
          <div className="segmented-track grid w-full grid-cols-2 text-xs">
            {(['MONTHLY', 'YEARLY'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPeriodType(t)}
                className={`rounded-md py-1.5 transition ${
                  periodType === t
                    ? 'bg-emerald-500/20 font-medium text-emerald-200'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t === 'MONTHLY' ? 'Monthly' : 'Yearly'}
              </button>
            ))}
          </div>
        </div>

        <div className="card-surface max-h-[420px] space-y-1 overflow-y-auto p-2">
          <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.14em] text-zinc-500 uppercase">
            Saved ({retrospectives.length})
          </p>
          {retrospectives.length === 0 ? (
            <p className="px-2 py-4 text-xs text-zinc-500">No retrospectives saved yet.</p>
          ) : (
            retrospectives.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setPeriodType(r.periodType);
                  if (r.periodType === 'MONTHLY') setMonthKey(r.periodKey);
                  else setYearKey(r.periodKey);
                }}
                className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                  r.periodType === periodType && r.periodKey === activeKey
                    ? 'border-emerald-400/35 bg-emerald-500/12'
                    : 'border-transparent hover:border-white/[0.08] hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-emerald-300">{r.periodKey}</span>
                  <span className="text-[10px] uppercase text-zinc-500">{r.periodType}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-zinc-200">
                  {r.payload.title || 'Untitled review'}
                </p>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Main content */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="card-surface flex min-w-0 flex-1 flex-col gap-5 p-5 md:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous period"
              onClick={() => {
                if (periodType === 'MONTHLY') setMonthKey((m) => shiftMonth(m, -1));
                else setYearKey((y) => String(Math.max(1900, Number(y) - 1)));
              }}
              className="btn-secondary p-1.5"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="inline-flex items-center gap-2 font-mono text-lg font-semibold text-zinc-50">
                  <Sparkles className="h-4 w-4 text-emerald-300" />
                  {activeKey}
                </h1>
                {isDirty && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                    Unsaved changes
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                {periodType === 'MONTHLY' ? 'Monthly' : 'Yearly'} Retrospective
                {existing ? ` · v${existing.version}` : ' · Draft'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Next period"
              onClick={() => {
                if (periodType === 'MONTHLY') setMonthKey((m) => shiftMonth(m, 1));
                else setYearKey((y) => String(Math.min(2200, Number(y) + 1)));
              }}
              className="btn-secondary p-1.5"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {periodType === 'MONTHLY' ? (
              <input
                aria-label="Select month"
                type="month"
                value={monthKey}
                onChange={(e) => {
                  if (/^\d{4}-\d{2}$/.test(e.target.value)) setMonthKey(e.target.value);
                }}
                className="input-base max-w-[180px] font-mono text-xs"
              />
            ) : (
              <input
                aria-label="Select year"
                type="number"
                min={1900}
                max={2200}
                value={yearKey}
                onChange={(e) => setYearKey(e.target.value.slice(0, 4))}
                className="input-base max-w-[100px] font-mono text-xs"
              />
            )}
            <div className="segmented-track text-xs">
              {(['write', 'split', 'preview'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setViewTab(tab)}
                  className={`rounded-md px-2.5 py-1 capitalize transition ${
                    viewTab === tab
                      ? 'bg-white/[0.1] font-medium text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Auto-computed Client-Side Stats Roll-up */}
        <section className="rounded-xl border border-white/[0.07] bg-[#0b0c0e]/75 p-4">
          <p className="mb-3 text-[10px] font-semibold tracking-[0.14em] text-zinc-400 uppercase">
            Auto-Computed Client-Side Roll-Up ({activeKey})
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Journal" value={`${rollUp.journalWeeks} wks`} tone="text-emerald-300" />
            <Stat label="Avg Mood" value={rollUp.avgMood !== null ? `${rollUp.avgMood}/5` : '—'} tone="text-lime-300" />
            <Stat label="Habits Done" value={String(rollUp.habitsDone)} tone="text-amber-300" />
            <Stat label="Goals" value={`${rollUp.goalsCompleted}/${rollUp.goalsTotal}`} tone="text-sky-300" />
            <Stat label="Net Cashflow" value={formatMinor(rollUp.netMinor, currency)} tone="text-zinc-100" />
            <Stat label="Travel / Media" value={`${rollUp.tripsCount} / ${rollUp.mediaCompleted}`} tone="text-violet-300" />
          </div>
        </section>

        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`Headline for ${activeKey}…`}
            className="input-base py-2.5 text-base font-medium"
          />
          <div className="space-y-1">
            <span className="block text-[11px] text-zinc-400">Overall Rating</span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${star} out of 5`}
                  onClick={() => setRating(rating === star ? null : star)}
                  className="rounded p-1 transition hover:bg-white/[0.06]"
                >
                  <Star
                    className={`h-5 w-5 ${
                      rating !== null && star <= rating
                        ? 'fill-amber-300 text-amber-300'
                        : 'text-zinc-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`grid gap-4 ${viewTab === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
          {viewTab !== 'preview' && (
            <label className="space-y-1 text-xs font-medium text-zinc-400">
              <span>Reflection Narrative (Markdown, encrypted)</span>
              <textarea
                rows={8}
                value={summaryMarkdown}
                onChange={(e) => setSummaryMarkdown(e.target.value)}
                placeholder="Tell the story of this period…"
                className="input-base font-mono text-xs leading-relaxed"
              />
            </label>
          )}
          {viewTab !== 'write' && (
            <div className="space-y-1">
              <span className="block text-xs text-zinc-400">Safe Preview</span>
              <div className="min-h-[196px] rounded-xl border border-white/[0.08] bg-[#0b0c0e]/75 p-4">
                <MarkdownPreview
                  content={summaryMarkdown}
                  emptyText="Nothing written yet. Switch to Write mode to start capturing this reflection."
                />
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Wins (one per line)</span>
            <textarea rows={3} value={winsRaw} onChange={(e) => setWinsRaw(e.target.value)} className="input-base text-xs" />
          </label>
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Challenges (one per line)</span>
            <textarea rows={3} value={challengesRaw} onChange={(e) => setChallengesRaw(e.target.value)} className="input-base text-xs" />
          </label>
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Lessons Learned (one per line)</span>
            <textarea rows={3} value={lessonsRaw} onChange={(e) => setLessonsRaw(e.target.value)} className="input-base text-xs" />
          </label>
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Gratitude (one per line)</span>
            <textarea rows={3} value={gratitudeRaw} onChange={(e) => setGratitudeRaw(e.target.value)} className="input-base text-xs" />
          </label>
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Top Memories (one per line)</span>
            <textarea rows={3} value={memoriesRaw} onChange={(e) => setMemoriesRaw(e.target.value)} className="input-base text-xs" />
          </label>
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Next Period Intentions (one per line)</span>
            <textarea rows={3} value={intentionsRaw} onChange={(e) => setIntentionsRaw(e.target.value)} className="input-base text-xs" />
          </label>
        </div>

        {feedback && (
          <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {feedback}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
          {existing ? (
            <ConfirmDeleteButton
              label="Delete review"
              ariaLabel={`Delete retrospective ${activeKey}`}
              disabled={saving}
              onConfirm={async () => {
                await deleteRetrospective(existing);
                setFeedback('Retrospective deleted.');
              }}
            />
          ) : (
            <span className="text-[11px] text-zinc-500">Tip: Ctrl/Cmd + S to save</span>
          )}
          <button type="submit" disabled={saving} className="btn-primary px-5 py-2">
            {saving ? 'Encrypting & saving…' : 'Save retrospective'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div>
      <p className="text-[10px] font-medium tracking-wide text-zinc-500 uppercase">{label}</p>
      <p className={`mt-0.5 truncate font-mono text-sm font-semibold tabular-nums ${tone}`}>
        {value}
      </p>
    </div>
  );
}
