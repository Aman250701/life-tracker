import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  Trash2,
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
import { MarkdownPreview } from '../components/MarkdownPreview';
import { useData } from '../context/DataContext';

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

  // Sync editor fields when switching week or loading updated entry
  useEffect(() => {
    setFeedback(null);
    setError(null);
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

  async function handleSave(event: FormEvent) {
    event.preventDefault();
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
    <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 lg:flex-row lg:px-8">
      {/* Left rail: Backfill + Search + Timeline */}
      <aside className="flex w-full shrink-0 flex-col gap-4 lg:w-72">
        <div className="rounded-xl border border-stone-800 bg-stone-900/50 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-wide text-stone-300 uppercase">
              Backfill Progress
            </h2>
            <span className="font-mono text-xs text-emerald-300">{pct}%</span>
          </div>
          <select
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
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-800">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-stone-400">
                <span>
                  {backfillInfo.logged} / {backfillInfo.total} weeks ({backfillInfo.label})
                </span>
                {backfillInfo.nextEmpty && (
                  <button
                    type="button"
                    onClick={() => navigate(`/journal/${backfillInfo.nextEmpty}`)}
                    className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                  >
                    <Sparkles className="h-3 w-3" /> Next empty
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-stone-500" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search decrypted entries…"
            className="input-base pl-8 text-xs"
          />
        </div>

        <div className="max-h-[420px] space-y-1.5 overflow-y-auto rounded-xl border border-stone-800 bg-stone-900/40 p-2">
          {filteredEntries.length === 0 ? (
            <p className="p-3 text-xs text-stone-500">
              {searchQuery ? 'No matching entries.' : 'No weekly entries saved yet.'}
            </p>
          ) : (
            filteredEntries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => navigate(`/journal/${entry.periodKey}`)}
                className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                  entry.periodKey === activeKey
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-transparent hover:border-stone-700 hover:bg-stone-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-emerald-300">
                    {entry.periodKey}
                  </span>
                  {entry.payload.moodScore !== null && (
                    <span className="text-[11px] text-stone-400">
                      Mood {entry.payload.moodScore}/5
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs font-medium text-stone-100">
                  {entry.payload.title || 'Untitled week'}
                </p>
                <p className="truncate text-[11px] text-stone-500">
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
        className="flex min-w-0 flex-1 flex-col gap-5 rounded-2xl border border-stone-800 bg-stone-900/50 p-5 md:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => navigate(`/journal/${shiftIsoWeek(activeKey, -1)}`)}
              className="rounded-lg border border-stone-700 p-1.5 text-stone-300 hover:border-stone-500"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="font-mono text-lg font-semibold text-stone-50">{activeKey}</h1>
              <p className="text-xs text-stone-400">
                {activeRange.startDate} → {activeRange.endDate}
                {existingEntry ? ` · v${existingEntry.version}` : ' · Unsaved'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Next week"
              onClick={() => navigate(`/journal/${shiftIsoWeek(activeKey, 1)}`)}
              className="rounded-lg border border-stone-700 p-1.5 text-stone-300 hover:border-stone-500"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            {activeKey !== currentIsoWeek && (
              <button
                type="button"
                onClick={() => navigate(`/journal/${currentIsoWeek}`)}
                className="ml-1 rounded-md border border-stone-700 px-2.5 py-1 text-xs text-stone-300 hover:border-stone-500"
              >
                This week
              </button>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-stone-800 bg-stone-950 p-0.5 text-xs">
            {(['write', 'split', 'preview'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setViewTab(tab)}
                className={`rounded-md px-2.5 py-1 capitalize transition ${
                  viewTab === tab
                    ? 'bg-stone-800 font-medium text-stone-100'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Give this week a headline…"
          className="w-full rounded-lg border border-stone-800 bg-stone-950 px-3.5 py-2.5 text-base font-medium text-stone-50 placeholder-stone-500 outline-none focus:border-emerald-500/70"
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <span className="text-xs text-stone-400">Mood (1–5)</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMoodScore(moodScore === n ? null : n)}
                  className={`h-8 flex-1 rounded-md border text-xs font-medium transition ${
                    moodScore === n
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-stone-700 bg-stone-950 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-xs text-stone-400">Energy (1–5)</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEnergyScore(energyScore === n ? null : n)}
                  className={`h-8 flex-1 rounded-md border text-xs font-medium transition ${
                    energyScore === n
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-stone-700 bg-stone-950 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <label className="space-y-1 text-xs text-stone-400">
            <span>Location</span>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City / Place"
              className="input-base text-xs"
            />
          </label>

          <label className="space-y-1 text-xs text-stone-400">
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
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-stone-400">
                <span>Markdown (encrypted before leaving browser)</span>
                <span>{countWords(bodyMarkdown)} words</span>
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
            <div className="space-y-1">
              <span className="text-xs text-stone-400">Safe Preview</span>
              <div className="min-h-[268px] rounded-lg border border-stone-800 bg-stone-950/70 p-4">
                <MarkdownPreview content={bodyMarkdown} />
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 text-xs text-stone-400">
            <span>Highlights (one per line)</span>
            <textarea
              rows={3}
              value={highlightsRaw}
              onChange={(e) => setHighlightsRaw(e.target.value)}
              className="input-base text-xs"
            />
          </label>
          <label className="space-y-1 text-xs text-stone-400">
            <span>Lowlights (one per line)</span>
            <textarea
              rows={3}
              value={lowlightsRaw}
              onChange={(e) => setLowlightsRaw(e.target.value)}
              className="input-base text-xs"
            />
          </label>
          <label className="space-y-1 text-xs text-stone-400">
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
          <label className="flex-1 space-y-1 text-xs text-stone-400">
            <span>Tags (comma-separated)</span>
            <input
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="work, family, travel, reflection"
              className="input-base text-xs"
            />
          </label>
          <label className="mt-5 inline-flex cursor-pointer items-center gap-2 text-xs text-stone-300">
            <input
              type="checkbox"
              checked={isBackfilled}
              onChange={(e) => setIsBackfilled(e.target.checked)}
              className="accent-emerald-500"
            />
            Historical backfill entry
          </label>
        </div>

        {feedback && <p className="text-xs text-emerald-300">{feedback}</p>}
        {error && <p className="text-xs text-rose-300">{error}</p>}

        <div className="flex items-center justify-between gap-2 border-t border-stone-800 pt-4">
          {existingEntry ? (
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-300 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete entry
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-medium text-stone-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            {saving ? 'Encrypting & saving…' : 'Save weekly entry'}
          </button>
        </div>
      </form>
    </div>
  );
}
