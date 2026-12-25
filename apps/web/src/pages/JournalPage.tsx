import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  expandPartialDate,
  getIsoWeekDateRange,
  getIsoWeekKey,
  getIsoWeeksInYear,
  getTodayIsoDate,
  PERIOD_KEY_PATTERNS,
  type DatePrecision,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { MarkdownPreview } from '../components/MarkdownPreview';
import { useData } from '../context/DataContext';

const MOOD_OPTIONS = [
  { score: 1, label: 'Low', activeClass: 'border-rose-400/70 bg-rose-500/20 text-rose-200' },
  { score: 2, label: 'Rough', activeClass: 'border-orange-400/70 bg-orange-500/20 text-orange-200' },
  { score: 3, label: 'Okay', activeClass: 'border-amber-400/70 bg-amber-500/20 text-amber-200' },
  { score: 4, label: 'Good', activeClass: 'border-lime-400/70 bg-lime-500/20 text-lime-200' },
  { score: 5, label: 'Great', activeClass: 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' },
] as const;

const ENERGY_OPTIONS = [
  { score: 1, label: 'Drained', activeClass: 'border-rose-400/70 bg-rose-500/20 text-rose-200' },
  { score: 2, label: 'Low', activeClass: 'border-orange-400/70 bg-orange-500/20 text-orange-200' },
  { score: 3, label: 'Steady', activeClass: 'border-amber-400/70 bg-amber-500/20 text-amber-200' },
  { score: 4, label: 'High', activeClass: 'border-sky-400/70 bg-sky-500/20 text-sky-200' },
  { score: 5, label: 'Peak', activeClass: 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200' },
] as const;

function shiftIsoWeek(periodKey: string, delta: number): string {
  const { startDate } = getIsoWeekDateRange(periodKey);
  const [y, m, d] = startDate.split('-').map(Number);
  const ms = Date.UTC(y!, m! - 1, d!) + delta * 7 * 86_400_000;
  const dt = new Date(ms);
  const ymd = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  return getIsoWeekKey(ymd);
}

function enumerateIsoWeeks(startYmd: string, endYmd: string): string[] {
  const start = getIsoWeekKey(startYmd);
  const end = getIsoWeekKey(endYmd);
  const weeks: string[] = [];
  let current = start;
  let guard = 0;
  while (current <= end && guard < 1000) {
    weeks.push(current);
    current = shiftIsoWeek(current, 1);
    guard += 1;
  }
  return weeks;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function parseLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function JournalPage() {
  const { periodKey: paramKey } = useParams<{ periodKey?: string }>();
  const navigate = useNavigate();
  const { eras, journalEntries, saveWeeklyJournal, deleteJournalEntry } = useData();

  const today = getTodayIsoDate();
  const currentIsoWeek = getIsoWeekKey(today);
  const activeKey =
    paramKey && PERIOD_KEY_PATTERNS.isoWeek.test(paramKey)
      ? paramKey
      : currentIsoWeek;

  const activeRange = useMemo(() => {
    try {
      return getIsoWeekDateRange(activeKey);
    } catch {
      return getIsoWeekDateRange(currentIsoWeek);
    }
  }, [activeKey, currentIsoWeek]);

  const existingEntry = useMemo(
    () =>
      journalEntries.find(
        (e) => e.periodType === 'WEEKLY' && e.periodKey === activeKey,
      ) ?? null,
    [journalEntries, activeKey],
  );

  // Flexible backfill filter: All entries, any user-defined era, or a single calendar year.
  const [backfillScope, setBackfillScope] = useState<string>('current-year');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewTab, setViewTab] = useState<'write' | 'split' | 'preview'>('split');

  // Editor form state
  const [title, setTitle] = useState('');
  const [bodyMarkdown, setBodyMarkdown] = useState('');
  const [moodScore, setMoodScore] = useState<number | null>(null);
  const [energyScore, setEnergyScore] = useState<number | null>(null);
  const [highlightsRaw, setHighlightsRaw] = useState('');
  const [lowlightsRaw, setLowlightsRaw] = useState('');
  const [gratitudeRaw, setGratitudeRaw] = useState('');
  const [location, setLocation] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [datePrecision, setDatePrecision] = useState<DatePrecision>('EXACT');
  const [isBackfilled, setIsBackfilled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingNavKey, setPendingNavKey] = useState<string | null>(null);

  // Sync editor fields when switching week or loading updated entry.
  // Only clear save/error feedback when the active week actually changes,
  // so saving an entry keeps its confirmation banner visible.
  const prevWeekRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevWeekRef.current !== activeKey) {
      prevWeekRef.current = activeKey;
      setFeedback(null);
      setError(null);
    }
    if (existingEntry) {
      setTitle(existingEntry.payload.title);
      setBodyMarkdown(existingEntry.payload.bodyMarkdown);
      setMoodScore(existingEntry.payload.moodScore);
      setEnergyScore(existingEntry.payload.energyScore);
      setHighlightsRaw(existingEntry.payload.highlights.join('\n'));
      setLowlightsRaw(existingEntry.payload.lowlights.join('\n'));
      setGratitudeRaw(existingEntry.payload.gratitude.join('\n'));
      setLocation(existingEntry.payload.location ?? '');
      setTagsRaw(existingEntry.payload.tags.join(', '));
      setDatePrecision(existingEntry.datePrecision);
      setIsBackfilled(existingEntry.isBackfilled);
    } else {
      setTitle('');
      setBodyMarkdown('');
      setMoodScore(null);
      setEnergyScore(null);
      setHighlightsRaw('');
      setLowlightsRaw('');
      setGratitudeRaw('');
      setLocation('');
      setTagsRaw('');
      setDatePrecision('EXACT');
      setIsBackfilled(activeKey < currentIsoWeek);
    }
  }, [activeKey, existingEntry, currentIsoWeek]);

  const isDirty = useMemo(() => {
    const baseTitle = existingEntry?.payload.title ?? '';
    const baseBody = existingEntry?.payload.bodyMarkdown ?? '';
    const baseMood = existingEntry?.payload.moodScore ?? null;
    const baseEnergy = existingEntry?.payload.energyScore ?? null;
    const baseHighlights = existingEntry?.payload.highlights.join('\n') ?? '';
    const baseLowlights = existingEntry?.payload.lowlights.join('\n') ?? '';
    const baseGratitude = existingEntry?.payload.gratitude.join('\n') ?? '';
    const baseLocation = existingEntry?.payload.location ?? '';
    const baseTags = existingEntry?.payload.tags.join(', ') ?? '';
    const basePrecision: DatePrecision = existingEntry?.datePrecision ?? 'EXACT';
    const baseBackfilled = existingEntry?.isBackfilled ?? activeKey < currentIsoWeek;

    return (
      title !== baseTitle ||
      bodyMarkdown !== baseBody ||
      moodScore !== baseMood ||
      energyScore !== baseEnergy ||
      highlightsRaw !== baseHighlights ||
      lowlightsRaw !== baseLowlights ||
      gratitudeRaw !== baseGratitude ||
      location !== baseLocation ||
      tagsRaw !== baseTags ||
      datePrecision !== basePrecision ||
      isBackfilled !== baseBackfilled
    );
  }, [
    existingEntry,
    activeKey,
    currentIsoWeek,
    title,
    bodyMarkdown,
    moodScore,
    energyScore,
    highlightsRaw,
    lowlightsRaw,
    gratitudeRaw,
    location,
    tagsRaw,
    datePrecision,
    isBackfilled,
  ]);

  // Backfill stats for selected era or year (works for ANY era from birth onward)
  const backfillInfo = useMemo(() => {
    const loggedSet = new Set(
      journalEntries
        .filter((e) => e.periodType === 'WEEKLY')
        .map((e) => e.periodKey),
    );

    if (backfillScope === 'current-year') {
      const year = Number(today.slice(0, 4));
      const total = getIsoWeeksInYear(year);
      const weeks = enumerateIsoWeeks(`${year}-01-04`, today);
      const logged = weeks.filter((w) => loggedSet.has(w)).length;
      const nextEmpty = [...weeks].reverse().find((w) => !loggedSet.has(w)) ?? null;
      return {
        label: `${year} YTD`,
        logged,
        total: weeks.length || total,
        nextEmpty,
      };
    }

    if (backfillScope.startsWith('era:')) {
      const eraId = backfillScope.slice(4);
      const era = eras.find((e) => e.id === eraId);
      if (!era) return null;
      const start = expandPartialDate(era.payload.startDate, 'start');
      const rawEnd = era.payload.endDate
        ? expandPartialDate(era.payload.endDate, 'end')
        : today;
      const end = rawEnd > today ? today : rawEnd;
      const weeks = enumerateIsoWeeks(start, end);
      const logged = weeks.filter((w) => loggedSet.has(w)).length;
      const nextEmpty = weeks.find((w) => !loggedSet.has(w)) ?? null;
      return {
        label: era.payload.title,
        logged,
        total: weeks.length,
        nextEmpty,
      };
    }

    if (/^year:\d{4}$/.test(backfillScope)) {
      const year = Number(backfillScope.slice(5));
      const total = getIsoWeeksInYear(year);
      const start = `${year}-01-04`;
      const end = `${year}-12-28` > today ? today : `${year}-12-28`;
      const weeks = start <= end ? enumerateIsoWeeks(start, end) : [];
      const logged = weeks.filter((w) => loggedSet.has(w)).length;
      const nextEmpty = weeks.find((w) => !loggedSet.has(w)) ?? null;
      return { label: `${year}`, logged, total: weeks.length || total, nextEmpty };
    }

    return null;
  }, [backfillScope, eras, journalEntries, today]);

  // Client-side search across decrypted entries held in RAM
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return journalEntries;
    return journalEntries.filter((entry) => {
      const haystack = [
        entry.periodKey,
        entry.payload.title,
        entry.payload.bodyMarkdown,
        entry.payload.location ?? '',
        ...entry.payload.tags,
        ...entry.payload.highlights,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [journalEntries, searchQuery]);

  const performSave = useCallback(async () => {
    setFeedback(null);
    setError(null);
    setSaving(true);

    try {
      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

      const saved = await saveWeeklyJournal({
        id: existingEntry?.id,
        periodKey: activeKey,
        expectedVersion: existingEntry?.version,
        datePrecision,
        isBackfilled,
        payload: {
          title: title.trim(),
          bodyMarkdown,
          moodScore,
          energyScore,
          highlights: parseLines(highlightsRaw),
          lowlights: parseLines(lowlightsRaw),
          gratitude: parseLines(gratitudeRaw),
          location: location.trim() || undefined,
          tags,
          weekStartDate: activeRange.startDate,
          weekEndDate: activeRange.endDate,
          wordCount: countWords(bodyMarkdown),
        },
      });
      setFeedback(`Saved encrypted v${saved.version}.`);
      if (paramKey !== activeKey) {
        navigate(`/journal/${activeKey}`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save journal entry');
    } finally {
      setSaving(false);
    }
  }, [
    activeKey,
    activeRange.endDate,
    activeRange.startDate,
    bodyMarkdown,
    datePrecision,
    energyScore,
    existingEntry?.id,
    existingEntry?.version,
    gratitudeRaw,
    highlightsRaw,
    isBackfilled,
    location,
    lowlightsRaw,
    moodScore,
    navigate,
    paramKey,
    saveWeeklyJournal,
    tagsRaw,
    title,
  ]);

  const saveRef = useRef(performSave);
  saveRef.current = performSave;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!saving) {
          void saveRef.current();
        }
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

  function requestNavigateWeek(targetKey: string) {
    if (targetKey === activeKey) return;
    if (isDirty) {
      setPendingNavKey(targetKey);
      return;
    }
    setPendingNavKey(null);
    navigate(`/journal/${targetKey}`);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    await performSave();
  }

  async function handleDelete() {
    if (!existingEntry) return;
    setError(null);
    setSaving(true);
    try {
      await deleteJournalEntry(existingEntry);
      setFeedback('Entry deleted (soft-deleted tombstone synced).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete entry');
    } finally {
      setSaving(false);
    }
  }

  const pct =
    backfillInfo && backfillInfo.total > 0
      ? Math.round((backfillInfo.logged / backfillInfo.total) * 100)
      : 0;

  return (
    <div className="animate-fade-in mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 lg:flex-row lg:px-8">
      {/* Left rail: Backfill + Search + Timeline */}
      <aside className="flex w-full shrink-0 flex-col gap-4 lg:w-72">
        <div className="card-surface space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold tracking-[0.12em] text-zinc-300 uppercase">
              Backfill Progress
            </h2>
            <span className="font-mono text-xs text-emerald-300">{pct}%</span>
          </div>
          <select
            aria-label="Backfill progress scope"
            value={backfillScope}
            onChange={(e) => setBackfillScope(e.target.value)}
            className="input-base text-xs"
          >
            <option value="current-year">{today.slice(0, 4)} (This Year)</option>
            {eras.map((era) => (
              <option key={era.id} value={`era:${era.id}`}>
                Era: {era.payload.title}
              </option>
            ))}
            {[0, 1, 2, 3, 4, 5].map((offset) => {
              const yr = Number(today.slice(0, 4)) - offset - 1;
              return (
                <option key={yr} value={`year:${yr}`}>
                  Year: {yr}
                </option>
              );
            })}
          </select>
          {backfillInfo && (
            <>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="truncate">
                  {backfillInfo.logged} / {backfillInfo.total} wks ({backfillInfo.label})
                </span>
                {backfillInfo.nextEmpty && (
                  <button
                    type="button"
                    onClick={() => requestNavigateWeek(backfillInfo.nextEmpty!)}
                    className="inline-flex shrink-0 items-center gap-1 text-emerald-300 hover:underline"
                  >
                    <Sparkles className="h-3 w-3" /> Next empty
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            aria-label="Search decrypted journal entries"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search decrypted entries…"
            className="input-base pl-8 pr-8 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-2 flex items-center text-zinc-500 transition hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="card-surface max-h-[420px] space-y-1 overflow-y-auto p-2">
          {filteredEntries.length === 0 ? (
            <p className="p-3 text-xs text-zinc-500">
              {searchQuery ? 'No matching entries.' : 'No weekly entries saved yet.'}
            </p>
          ) : (
            filteredEntries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => requestNavigateWeek(entry.periodKey)}
                className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                  entry.periodKey === activeKey
                    ? 'border-emerald-400/35 bg-emerald-500/12'
                    : 'border-transparent hover:border-white/[0.08] hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-emerald-300">
                    {entry.periodKey}
                  </span>
                  {entry.payload.moodScore !== null && (
                    <span className="text-[11px] text-zinc-400">
                      Mood {entry.payload.moodScore}/5
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs font-medium text-zinc-100">
                  {entry.payload.title || 'Untitled week'}
                </p>
                <p className="truncate text-[11px] text-zinc-500">
                  {entry.payload.wordCount} words
                  {entry.isBackfilled ? ' · Backfilled' : ''}
                </p>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Main editor */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="card-surface flex min-w-0 flex-1 flex-col gap-5 p-5 md:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => requestNavigateWeek(shiftIsoWeek(activeKey, -1))}
              className="btn-secondary p-1.5"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-mono text-lg font-semibold text-zinc-50">{activeKey}</h1>
                {isDirty && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                    Unsaved changes
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                {activeRange.startDate} → {activeRange.endDate}
                {existingEntry ? ` · v${existingEntry.version}` : ' · Draft'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Next week"
              onClick={() => requestNavigateWeek(shiftIsoWeek(activeKey, 1))}
              className="btn-secondary p-1.5"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            {activeKey !== currentIsoWeek && (
              <button
                type="button"
                onClick={() => requestNavigateWeek(currentIsoWeek)}
                className="btn-secondary ml-1 px-2.5 py-1 text-xs"
              >
                This week
              </button>
            )}
          </div>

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

        {pendingNavKey && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100"
          >
            <span>
              You have unsaved changes in <strong className="font-mono">{activeKey}</strong>. Switch to{' '}
              <strong className="font-mono">{pendingNavKey}</strong> and discard them?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingNavKey(null)}
                className="btn-secondary px-2.5 py-1 text-xs"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  const dest = pendingNavKey;
                  setPendingNavKey(null);
                  navigate(`/journal/${dest}`);
                }}
                className="btn-danger px-2.5 py-1 text-xs"
              >
                Discard &amp; switch
              </button>
            </div>
          </div>
        )}

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Give this week a headline…"
          className="input-base py-2.5 text-base font-medium"
        />

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-zinc-400">Mood</span>
            <div className="grid grid-cols-5 gap-1.5">
              {MOOD_OPTIONS.map((opt) => (
                <button
                  key={opt.score}
                  type="button"
                  aria-pressed={moodScore === opt.score}
                  onClick={() => setMoodScore(moodScore === opt.score ? null : opt.score)}
                  className={`flex flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-[11px] transition ${
                    moodScore === opt.score
                      ? opt.activeClass
                      : 'border-white/[0.08] bg-[#0b0c0e]/70 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  <span className="font-mono text-xs font-semibold leading-none">{opt.score}</span>
                  <span className="mt-0.5 text-[10px] leading-none">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-zinc-400">Energy</span>
            <div className="grid grid-cols-5 gap-1.5">
              {ENERGY_OPTIONS.map((opt) => (
                <button
                  key={opt.score}
                  type="button"
                  aria-pressed={energyScore === opt.score}
                  onClick={() => setEnergyScore(energyScore === opt.score ? null : opt.score)}
                  className={`flex flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-[11px] transition ${
                    energyScore === opt.score
                      ? opt.activeClass
                      : 'border-white/[0.08] bg-[#0b0c0e]/70 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  <span className="font-mono text-xs font-semibold leading-none">{opt.score}</span>
                  <span className="mt-0.5 text-[10px] leading-none">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Location</span>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City / Place"
              className="input-base text-xs"
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Date precision</span>
            <select
              value={datePrecision}
              onChange={(e) => setDatePrecision(e.target.value as DatePrecision)}
              className="input-base text-xs"
            >
              <option value="EXACT">Exact week</option>
              <option value="MONTH">Approximate month</option>
              <option value="YEAR">Approximate year</option>
              <option value="UNKNOWN">From memory</option>
            </select>
          </label>
        </div>

        <div
          className={`grid gap-4 ${viewTab === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}
        >
          {viewTab !== 'preview' && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-400">
                <span>Markdown (encrypted before leaving browser)</span>
                <span className="font-mono">{countWords(bodyMarkdown)} words</span>
              </div>
              <textarea
                rows={12}
                value={bodyMarkdown}
                onChange={(e) => setBodyMarkdown(e.target.value)}
                placeholder="Write freely about this week. Raw HTML is stripped automatically on preview."
                className="input-base font-mono text-xs leading-relaxed"
              />
            </div>
          )}
          {viewTab !== 'write' && (
            <div className="space-y-1.5">
              <span className="block text-xs text-zinc-400">Safe Preview</span>
              <div className="min-h-[268px] rounded-xl border border-white/[0.08] bg-[#0b0c0e]/75 p-4">
                <MarkdownPreview content={bodyMarkdown} />
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Highlights (one per line)</span>
            <textarea
              rows={3}
              value={highlightsRaw}
              onChange={(e) => setHighlightsRaw(e.target.value)}
              className="input-base text-xs"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Lowlights (one per line)</span>
            <textarea
              rows={3}
              value={lowlightsRaw}
              onChange={(e) => setLowlightsRaw(e.target.value)}
              className="input-base text-xs"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-zinc-400">
            <span>Gratitude (one per line)</span>
            <textarea
              rows={3}
              value={gratitudeRaw}
              onChange={(e) => setGratitudeRaw(e.target.value)}
              className="input-base text-xs"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="min-w-[200px] flex-1 space-y-1 text-xs font-medium text-zinc-400">
            <span>Tags (comma-separated)</span>
            <input
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="work, family, travel, reflection"
              className="input-base text-xs"
            />
          </label>
          <label className="mt-5 inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={isBackfilled}
              onChange={(e) => setIsBackfilled(e.target.checked)}
              className="accent-emerald-500"
            />
            Historical backfill entry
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
          {existingEntry ? (
            <ConfirmDeleteButton
              label="Delete entry"
              ariaLabel="Delete weekly journal entry"
              disabled={saving}
              onConfirm={handleDelete}
            />
          ) : (
            <span className="text-[11px] text-zinc-500">Tip: Press Ctrl/Cmd + S to save</span>
          )}
          <div className="flex items-center gap-3">
            {existingEntry && (
              <span className="hidden text-[11px] text-zinc-500 sm:inline">Ctrl/Cmd + S</span>
            )}
            <button type="submit" disabled={saving} className="btn-primary px-5 py-2">
              {saving ? 'Encrypting & saving…' : 'Save weekly entry'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
