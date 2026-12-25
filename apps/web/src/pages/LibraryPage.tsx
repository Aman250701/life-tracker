import { useMemo, useState, type FormEvent } from 'react';
import {
  BookMarked,
  BookOpen,
  Clapperboard,
  Edit3,
  ExternalLink,
  GraduationCap,
  Headphones,
  LayoutGrid,
  List,
  Newspaper,
  Plus,
  Sparkles,
  Star,
  Tv,
  Columns3,
  Clock,
} from 'lucide-react';
import {
  getTodayIsoDate,
  type DatePrecision,
  type MediaKind,
  type MediaStatus,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { ModalDialog } from '../components/ModalDialog';
import {
  adaptDateForPrecision,
  isValidPartialDate,
  PartialDateInput,
} from '../components/PartialDateInput';
import {
  useData,
  type DecryptedMediaItem,
} from '../context/DataContext';

const KIND_OPTIONS: Array<{
  id: MediaKind;
  label: string;
  icon: typeof BookOpen;
  badge: string;
}> = [
  { id: 'book', label: 'Book', icon: BookOpen, badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' },
  { id: 'movie', label: 'Movie', icon: Clapperboard, badge: 'border-amber-500/30 bg-amber-500/10 text-amber-200' },
  { id: 'show', label: 'Show', icon: Tv, badge: 'border-violet-500/30 bg-violet-500/10 text-violet-200' },
  { id: 'course', label: 'Course', icon: GraduationCap, badge: 'border-sky-500/30 bg-sky-500/10 text-sky-200' },
  { id: 'podcast', label: 'Podcast', icon: Headphones, badge: 'border-pink-500/30 bg-pink-500/10 text-pink-200' },
  { id: 'article', label: 'Article', icon: Newspaper, badge: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200' },
  { id: 'experience', label: 'Experience', icon: Sparkles, badge: 'border-orange-500/30 bg-orange-500/10 text-orange-200' },
  { id: 'other', label: 'Other', icon: BookMarked, badge: 'border-white/15 bg-white/[0.05] text-zinc-300' },
];

const STATUS_OPTIONS: Array<{ id: MediaStatus; label: string; tone: string }> = [
  { id: 'planned', label: 'Planned', tone: 'border-white/15 bg-white/[0.05] text-zinc-300' },
  { id: 'in_progress', label: 'In Progress', tone: 'border-amber-500/30 bg-amber-500/10 text-amber-200' },
  { id: 'completed', label: 'Completed', tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' },
  { id: 'paused', label: 'Paused', tone: 'border-sky-500/30 bg-sky-500/10 text-sky-200' },
  { id: 'dropped', label: 'Dropped', tone: 'border-rose-500/30 bg-rose-500/10 text-rose-200' },
];

const KIND_META = new Map(KIND_OPTIONS.map((k) => [k.id, k]));
const STATUS_META = new Map(STATUS_OPTIONS.map((s) => [s.id, s]));

type ViewMode = 'shelf' | 'board' | 'table';

function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function LibraryPage() {
  const {
    mediaItems,
    mediaSessions,
    saveMediaItem,
    deleteMediaItem,
    addMediaSession,
    deleteMediaSession,
  } = useData();

  const today = getTodayIsoDate();

  const [viewMode, setViewMode] = useState<ViewMode>('shelf');
  const [kindFilter, setKindFilter] = useState<MediaKind | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<MediaStatus | 'all'>('all');
  const [search, setSearch] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DecryptedMediaItem | null>(null);
  const [kind, setKind] = useState<MediaKind>('book');
  const [title, setTitle] = useState('');
  const [creator, setCreator] = useState('');
  const [status, setStatus] = useState<MediaStatus>('planned');
  const [rating, setRating] = useState<number | null>(null);
  const [progressCurrent, setProgressCurrent] = useState('');
  const [progressTotal, setProgressTotal] = useState('');
  const [progressUnit, setProgressUnit] = useState('pages');
  const [precision, setPrecision] = useState<DatePrecision>('MONTH');
  const [startedDate, setStartedDate] = useState('');
  const [finishedDate, setFinishedDate] = useState('');
  const [url, setUrl] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [takeaways, setTakeaways] = useState('');
  const [quotes, setQuotes] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick session form inside edit modal
  const [sessDate, setSessDate] = useState(today);
  const [sessMinutes, setSessMinutes] = useState('');
  const [sessNote, setSessNote] = useState('');
  const [sessBusy, setSessBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mediaItems.filter((item) => {
      if (kindFilter !== 'all' && item.payload.kind !== kindFilter) return false;
      if (statusFilter !== 'all' && item.payload.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        item.payload.title,
        item.payload.creator ?? '',
        item.payload.takeaways ?? '',
        item.payload.quotes ?? '',
        item.payload.notes ?? '',
        ...(item.payload.tags ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [mediaItems, kindFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const completed = mediaItems.filter((m) => m.payload.status === 'completed').length;
    const inProgress = mediaItems.filter((m) => m.payload.status === 'in_progress').length;
    const rated = mediaItems.filter((m) => m.payload.rating !== null && m.payload.rating !== undefined);
    const avgRating =
      rated.length > 0
        ? (rated.reduce((sum, r) => sum + (r.payload.rating ?? 0), 0) / rated.length).toFixed(1)
        : '—';
    return { total: mediaItems.length, completed, inProgress, avgRating };
  }, [mediaItems]);

  const editingSessions = useMemo(
    () =>
      editing
        ? mediaSessions.filter((s) => s.mediaItemId === editing.id)
        : [],
    [editing, mediaSessions],
  );

  function openNew() {
    setEditing(null);
    setKind('book');
    setTitle('');
    setCreator('');
    setStatus('planned');
    setRating(null);
    setProgressCurrent('');
    setProgressTotal('');
    setProgressUnit('pages');
    setPrecision('MONTH');
    setStartedDate('');
    setFinishedDate('');
    setUrl('');
    setTagsRaw('');
    setTakeaways('');
    setQuotes('');
    setNotes('');
    setError(null);
    setModalOpen(true);
  }

  function openEdit(item: DecryptedMediaItem) {
    setEditing(item);
    setKind(item.payload.kind);
    setTitle(item.payload.title);
    setCreator(item.payload.creator ?? '');
    setStatus(item.payload.status);
    setRating(item.payload.rating ?? null);
    setProgressCurrent(
      item.payload.progressCurrent !== null && item.payload.progressCurrent !== undefined
        ? String(item.payload.progressCurrent)
        : '',
    );
    setProgressTotal(
      item.payload.progressTotal !== null && item.payload.progressTotal !== undefined
        ? String(item.payload.progressTotal)
        : '',
    );
    setProgressUnit(item.payload.progressUnit ?? 'pages');
    setPrecision(item.datePrecision);
    setStartedDate(item.payload.startedDate ?? '');
    setFinishedDate(item.payload.finishedDate ?? '');
    setUrl(item.payload.url ?? '');
    setTagsRaw((item.payload.tags ?? []).join(', '));
    setTakeaways(item.payload.takeaways ?? '');
    setQuotes(item.payload.quotes ?? '');
    setNotes(item.payload.notes ?? '');
    setSessDate(today);
    setSessMinutes('');
    setSessNote('');
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const start = startedDate.trim();
    const finish = finishedDate.trim();
    if (start && !isValidPartialDate(start)) {
      setError('Pick a valid start date.');
      return;
    }
    if (finish && !isValidPartialDate(finish)) {
      setError('Pick a valid finished date.');
      return;
    }
    const cleanUrl = url.trim();
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      setError('URL must begin with https:// or http://');
      return;
    }

    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    const occurredYear = finish
      ? Number(finish.slice(0, 4))
      : start
        ? Number(start.slice(0, 4))
        : Number(today.slice(0, 4));

    setBusy(true);
    try {
      await saveMediaItem({
        id: editing?.id,
        expectedVersion: editing?.version,
        occurredYear,
        datePrecision: precision,
        payload: {
          kind,
          title: title.trim(),
          creator: creator.trim() || undefined,
          status,
          rating,
          progressCurrent: progressCurrent.trim() ? Number(progressCurrent) : null,
          progressTotal: progressTotal.trim() ? Number(progressTotal) : null,
          progressUnit: progressUnit.trim() || undefined,
          startedDate: start || null,
          finishedDate: finish || null,
          url: cleanUrl || undefined,
          tags: tags.length > 0 ? tags : undefined,
          takeaways: takeaways.trim() || undefined,
          quotes: quotes.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save item');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSession() {
    if (!editing) return;
    if (!isValidPartialDate(sessDate)) {
      setError('Pick a valid session date.');
      return;
    }
    setSessBusy(true);
    try {
      await addMediaSession({
        mediaItemId: editing.id,
        periodKey: sessDate,
        occurredYear: Number(sessDate.slice(0, 4)),
        payload: {
          date: sessDate,
          durationMinutes: sessMinutes.trim() ? Number(sessMinutes) : null,
          note: sessNote.trim() || undefined,
        },
      });
      setSessMinutes('');
      setSessNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log session');
    } finally {
      setSessBusy(false);
    }
  }

  return (
    <div className="animate-fade-in mx-auto flex max-w-6xl flex-col gap-6 px-4 py-7 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-emerald-300/90 uppercase">
            Curate · Zero-Knowledge Library
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Books, Media &amp; Experiences
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Titles, creators, ratings, quotes, takeaways, and sessions stay encrypted in your browser.
          </p>
        </div>
        <button type="button" onClick={openNew} className="btn-primary">
          <Plus className="h-3.5 w-3.5" />
          Add item
        </button>
      </header>

      {/* Summary strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">Total Items</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-50">{stats.total}</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">In Progress</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-300">{stats.inProgress}</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">Completed</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-300">{stats.completed}</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] font-medium tracking-[0.1em] text-zinc-400 uppercase">Avg Rating</p>
          <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums text-sky-300">
            {stats.avgRating}
            {stats.avgRating !== '—' && <Star className="h-4 w-4 fill-amber-300 text-amber-300" />}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Search library items"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter title, creator, quote, tag…"
            className="input-base max-w-[260px] text-xs"
          />
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as MediaStatus | 'all')}
            className="input-base max-w-[150px] text-xs"
          >
            <option value="all">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>

        <div className="segmented-track text-xs">
          {([
            { id: 'shelf', label: 'Shelf', icon: LayoutGrid },
            { id: 'board', label: 'Board', icon: Columns3 },
            { id: 'table', label: 'Table', icon: List },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition ${
                viewMode === id
                  ? 'bg-emerald-500/20 font-medium text-emerald-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Kind pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setKindFilter('all')}
          className={`rounded-full border px-3 py-1 text-xs transition ${
            kindFilter === 'all'
              ? 'border-emerald-400/40 bg-emerald-500/15 font-medium text-emerald-200'
              : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
          }`}
        >
          All
        </button>
        {KIND_OPTIONS.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => setKindFilter(k.id)}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              kindFilter === k.id
                ? 'border-emerald-400/40 bg-emerald-500/15 font-medium text-emerald-200'
                : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>

      {/* Content views */}
      {filtered.length === 0 ? (
        <div className="card-surface border-dashed p-10 text-center">
          <BookMarked className="mx-auto h-7 w-7 text-zinc-600" />
          <p className="mt-3 text-sm text-zinc-300">No items match this view yet.</p>
          <p className="mt-1 text-xs text-zinc-500">
            Track books, films, shows, courses, podcasts, articles, and memorable life experiences.
          </p>
          <button type="button" onClick={openNew} className="btn-secondary mt-4">
            <Plus className="h-3.5 w-3.5" /> Add first item
          </button>
        </div>
      ) : viewMode === 'shelf' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const km = KIND_META.get(item.payload.kind) ?? KIND_OPTIONS[7]!;
            const sm = STATUS_META.get(item.payload.status) ?? STATUS_OPTIONS[0]!;
            const Icon = km.icon;
            const pct =
              item.payload.progressTotal && item.payload.progressTotal > 0 && item.payload.progressCurrent !== null && item.payload.progressCurrent !== undefined
                ? Math.min(100, Math.round((item.payload.progressCurrent / item.payload.progressTotal) * 100))
                : null;

            return (
              <article
                key={item.id}
                className="card-surface flex flex-col gap-3 p-5 transition hover:border-white/[0.15]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${km.badge}`}>
                      <Icon className="h-3 w-3" />
                      {km.label}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${sm.tone}`}>
                      {sm.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Edit ${item.payload.title}`}
                    onClick={() => openEdit(item)}
                    className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">{item.payload.title}</h2>
                  {item.payload.creator && (
                    <p className="mt-0.5 text-xs text-zinc-400">{item.payload.creator}</p>
                  )}
                </div>

                {item.payload.rating ? (
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-3.5 w-3.5 ${
                          star <= (item.payload.rating ?? 0)
                            ? 'fill-amber-300 text-amber-300'
                            : 'text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                ) : null}

                {pct !== null && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] tabular-nums text-zinc-400">
                      <span>
                        {item.payload.progressCurrent} / {item.payload.progressTotal}{' '}
                        {item.payload.progressUnit ?? ''}
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}

                {item.payload.takeaways && (
                  <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {item.payload.takeaways}
                  </p>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px] text-zinc-500">
                  <span className="font-mono">
                    {item.payload.finishedDate ?? item.payload.startedDate ?? item.occurredYear ?? ''}
                  </span>
                  {item.payload.url && isSafeHttpUrl(item.payload.url) && (
                    <a
                      href={item.payload.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                    >
                      Link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : viewMode === 'board' ? (
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
          {STATUS_OPTIONS.map((lane) => {
            const items = filtered.filter((i) => i.payload.status === lane.id);
            return (
              <div key={lane.id} className="card-surface flex flex-col gap-2.5 p-3">
                <div className="flex items-center justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-[11px] font-semibold tracking-wide text-zinc-300 uppercase">
                    {lane.label}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">{items.length}</span>
                </div>
                {items.length === 0 ? (
                  <p className="py-4 text-center text-[11px] text-zinc-600">Empty</p>
                ) : (
                  items.map((item) => {
                    const km = KIND_META.get(item.payload.kind) ?? KIND_OPTIONS[7]!;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openEdit(item)}
                        className="w-full rounded-lg border border-white/[0.07] bg-[#0b0c0e]/75 p-2.5 text-left transition hover:border-emerald-400/40"
                      >
                        <p className="text-[10px] font-medium text-emerald-300">{km.label}</p>
                        <p className="mt-0.5 text-xs font-medium text-zinc-100">{item.payload.title}</p>
                        {item.payload.creator && (
                          <p className="truncate text-[11px] text-zinc-500">{item.payload.creator}</p>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card-surface overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-white/[0.07] text-[11px] font-medium text-zinc-400 uppercase">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Rating</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filtered.map((item) => {
                const km = KIND_META.get(item.payload.kind) ?? KIND_OPTIONS[7]!;
                const sm = STATUS_META.get(item.payload.status) ?? STATUS_OPTIONS[0]!;
                return (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-zinc-100">{item.payload.title}</p>
                      {item.payload.creator && (
                        <p className="text-[11px] text-zinc-500">{item.payload.creator}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] ${km.badge}`}>
                        {km.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] ${sm.tone}`}>
                        {sm.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-300">
                      {item.payload.rating ? `${item.payload.rating}/5` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400">
                      {item.payload.finishedDate ?? item.payload.startedDate ?? item.occurredYear ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="btn-secondary px-2.5 py-1 text-xs"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Media Modal */}
      {modalOpen && (
        <ModalDialog
          title={editing ? 'Edit Library Item' : 'Add Library Item'}
          subtitle="Encrypted notes, quotes, takeaways, and sessions."
          icon={<BookMarked className="h-4 w-4 text-emerald-300" />}
          maxWidthClass="max-w-lg"
          onClose={() => setModalOpen(false)}
        >
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Type</span>
                <select value={kind} onChange={(e) => setKind(e.target.value as MediaKind)} className="input-base">
                  {KIND_OPTIONS.map((k) => (
                    <option key={k.id} value={k.id}>{k.label}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Status</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as MediaStatus)} className="input-base">
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Atomic Habits, Dune, MIT 6.824" className="input-base" required />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Author / Director / Platform</span>
                <input value={creator} onChange={(e) => setCreator(e.target.value)} className="input-base" />
              </label>
              <div className="space-y-1">
                <span className="block text-xs font-medium text-zinc-300">Rating</span>
                <div className="flex items-center gap-1 pt-1">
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
            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Progress</span>
                <input type="number" min={0} step="any" value={progressCurrent} onChange={(e) => setProgressCurrent(e.target.value)} placeholder="120" className="input-base font-mono" />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Total</span>
                <input type="number" min={0} step="any" value={progressTotal} onChange={(e) => setProgressTotal(e.target.value)} placeholder="320" className="input-base font-mono" />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Unit</span>
                <input value={progressUnit} onChange={(e) => setProgressUnit(e.target.value)} placeholder="pages" className="input-base" />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="lib-precision" className="block text-xs font-medium text-zinc-300">Precision</label>
                <select
                  id="lib-precision"
                  value={precision}
                  onChange={(e) => {
                    const next = e.target.value as DatePrecision;
                    setPrecision(next);
                    setStartedDate((p) => (p ? adaptDateForPrecision(p, next, today) : ''));
                    setFinishedDate((p) => (p ? adaptDateForPrecision(p, next, today) : ''));
                  }}
                  className="input-base"
                >
                  <option value="EXACT">Exact</option>
                  <option value="MONTH">Month</option>
                  <option value="YEAR">Year</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="lib-started" className="block text-xs font-medium text-zinc-300">Started</label>
                <PartialDateInput id="lib-started" value={startedDate} precision={precision} onChange={setStartedDate} />
              </div>
              <div className="space-y-1">
                <label htmlFor="lib-finished" className="block text-xs font-medium text-zinc-300">Finished</label>
                <PartialDateInput id="lib-finished" value={finishedDate} precision={precision} onChange={setFinishedDate} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>Tags (comma-separated)</span>
                <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="psychology, sci-fi" className="input-base" />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-300">
                <span>URL (optional)</span>
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="input-base" />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Key takeaways (encrypted)</span>
              <textarea rows={2} value={takeaways} onChange={(e) => setTakeaways(e.target.value)} className="input-base" />
            </label>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Favorite quotes (encrypted)</span>
              <textarea rows={2} value={quotes} onChange={(e) => setQuotes(e.target.value)} className="input-base" />
            </label>
            <label className="block space-y-1 text-xs font-medium text-zinc-300">
              <span>Notes (encrypted)</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="input-base" />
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
                  ariaLabel={`Delete ${editing.payload.title}`}
                  onConfirm={async () => {
                    await deleteMediaItem(editing);
                    setModalOpen(false);
                  }}
                />
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={busy} className="btn-primary">
                  {busy ? 'Encrypting…' : editing ? 'Update item' : 'Save item'}
                </button>
              </div>
            </div>
          </form>

          {editing && (
            <div className="mt-5 space-y-3 border-t border-white/[0.07] pt-4 pb-2">
              <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-zinc-300 uppercase">
                <Clock className="h-3.5 w-3.5 text-emerald-300" />
                Sessions ({editingSessions.length})
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <input aria-label="Session date" type="date" value={sessDate} onChange={(e) => setSessDate(e.target.value)} className="input-base font-mono text-xs" />
                <input aria-label="Session minutes" type="number" min={0} value={sessMinutes} onChange={(e) => setSessMinutes(e.target.value)} placeholder="Minutes" className="input-base text-xs" />
                <button type="button" disabled={sessBusy} onClick={() => void handleAddSession()} className="btn-secondary text-xs">
                  {sessBusy ? 'Logging…' : 'Log session'}
                </button>
              </div>
              <input aria-label="Session note" value={sessNote} onChange={(e) => setSessNote(e.target.value)} placeholder="Short session note (optional)…" className="input-base text-xs" />
              {editingSessions.length > 0 && (
                <ul className="space-y-1.5">
                  {editingSessions.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0b0c0e]/70 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono text-emerald-300">{s.periodKey}</span>
                        {s.payload.durationMinutes ? <span className="ml-2 text-zinc-400">{s.payload.durationMinutes} min</span> : null}
                        {s.payload.note && <p className="truncate text-zinc-400">{s.payload.note}</p>}
                      </div>
                      <ConfirmDeleteButton
                        compact
                        ariaLabel="Delete session"
                        onConfirm={() => deleteMediaSession(s)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </ModalDialog>
      )}
    </div>
  );
}
