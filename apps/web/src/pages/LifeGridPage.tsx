import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { BookOpen, Edit3, Flag, Layers, Plus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  buildLifeGrid,
  computeLifeStats,
  dateRangesOverlap,
  expandPartialDate,
  getTodayIsoDate,
  parseIsoDate,
  type GridMode,
  type LifeGridRow,
  type LifeWeekCell,
} from '@life-tracker/contracts';
import { EraModal } from '../components/EraModal';
import { MilestoneModal } from '../components/MilestoneModal';
import { resolvePalette } from '../components/color-palette';
import {
  useData,
  type DecryptedJournalEntry,
  type DecryptedLifeEra,
  type DecryptedLifeMilestone,
} from '../context/DataContext';
import { useVault } from '../context/VaultContext';

type ZoomMode = 'life' | 'decade' | 'year';
type OverlayMode = 'eras' | 'journaled' | 'mood';

interface CellMeta {
  era: DecryptedLifeEra | null;
  eras: DecryptedLifeEra[];
  milestones: DecryptedLifeMilestone[];
  journal: DecryptedJournalEntry | null;
}

const MOOD_CELL_CLASSES: Record<number, string> = {
  1: 'bg-rose-500/70 border-rose-400/70',
  2: 'bg-orange-500/60 border-orange-400/60',
  3: 'bg-amber-400/55 border-amber-300/60',
  4: 'bg-lime-400/55 border-lime-300/60',
  5: 'bg-emerald-400/70 border-emerald-300/75',
};

function milestoneMatchesCell(
  milestone: DecryptedLifeMilestone,
  cell: LifeWeekCell,
): boolean {
  if (milestone.payload.exactDate) {
    const mStart = expandPartialDate(milestone.payload.exactDate, 'start');
    const mEnd = expandPartialDate(milestone.payload.exactDate, 'end');
    return dateRangesOverlap(cell.startDate, cell.endDate, mStart, mEnd);
  }
  if (cell.primaryIsoWeek === milestone.periodKey) return true;
  if (/^\d{4}-W\d{2}$/.test(milestone.periodKey)) return false;
  const pStart = expandPartialDate(milestone.periodKey, 'start');
  const pEnd = expandPartialDate(milestone.periodKey, 'end');
  return dateRangesOverlap(cell.startDate, cell.endDate, pStart, pEnd);
}

/**
 * Memoized row component: receives ONLY primitive `selectedCol` (-1 when unselected),
 * never `hoveredCell` or inline closures — so hovering triggers 0 row re-renders
 * and selecting triggers at most 2 row re-renders.
 */
const GridRowView = memo(function GridRowView({
  row,
  maxCols,
  zoom,
  overlay,
  cellMetaById,
  selectedCol,
}: {
  row: LifeGridRow;
  maxCols: number;
  zoom: ZoomMode;
  overlay: OverlayMode;
  cellMetaById: Map<string, CellMeta>;
  selectedCol: number;
}) {
  const cellSize =
    zoom === 'year'
      ? 'h-10 w-10 rounded-md text-xs'
      : zoom === 'decade'
        ? 'h-4 w-4 rounded-[3px]'
        : 'h-[11px] w-[11px] rounded-[2px]';

  const gridStyle =
    zoom === 'year'
      ? undefined
      : { gridTemplateColumns: `repeat(${maxCols}, minmax(0, auto))` };

  const gridClass =
    zoom === 'year'
      ? 'grid grid-cols-7 gap-2 sm:grid-cols-[repeat(13,minmax(0,auto))]'
      : 'grid gap-[3px]';

  return (
    <div
      className={
        zoom === 'year'
          ? 'flex flex-col gap-3'
          : `flex items-center gap-1.5 ${
              zoom === 'life' && row.rowIndex > 0 && row.rowIndex % 10 === 0
                ? 'mt-2.5'
                : ''
            }`
      }
    >
      <div
        className={
          zoom === 'year'
            ? 'font-mono text-xs font-medium text-zinc-300'
            : `w-10 shrink-0 pr-1.5 text-right font-mono text-[10px] leading-none select-none ${
                zoom === 'life' && row.age % 10 === 0
                  ? 'font-semibold text-zinc-300'
                  : zoom === 'life' && row.age % 5 === 0
                    ? 'text-zinc-500'
                    : 'text-zinc-700'
              }`
        }
      >
        {zoom === 'year' ? (
          <span>
            {row.sublabel} · Age {row.age}
          </span>
        ) : (
          <span>{row.label}</span>
        )}
      </div>
      <div className={gridClass} style={gridStyle}>
        {row.cells.map((cell) => {
          const meta = cellMetaById.get(cell.id);
          const hasMilestone = (meta?.milestones.length ?? 0) > 0;
          const eraPalette = meta?.era ? resolvePalette(meta.era.payload.color) : null;
          const isSelected = selectedCol === cell.colIndex;

          let tone = 'bg-white/[0.04] border-white/[0.06]';
          if (cell.state === 'pre_birth') {
            tone = 'bg-transparent border-white/[0.03]';
          } else if (overlay === 'journaled') {
            if (meta?.journal) {
              tone = 'bg-emerald-500/65 border-emerald-300/75';
            } else if (cell.state === 'past') {
              tone = 'bg-zinc-800/90 border-zinc-700/70';
            } else if (cell.state === 'current') {
              tone = 'bg-zinc-700 border-emerald-300';
            }
          } else if (overlay === 'mood') {
            const mood = meta?.journal?.payload.moodScore;
            if (mood && MOOD_CELL_CLASSES[mood]) {
              tone = MOOD_CELL_CLASSES[mood]!;
            } else if (meta?.journal) {
              tone = 'bg-sky-500/35 border-sky-400/50';
            } else if (cell.state === 'past') {
              tone = 'bg-zinc-800/80 border-zinc-700/60';
            }
          } else if (eraPalette) {
            tone =
              cell.state === 'future'
                ? `${eraPalette.cellClass} opacity-45`
                : eraPalette.cellClass;
          } else if (cell.state === 'past') {
            tone = 'bg-zinc-700/80 border-zinc-600/70';
          } else if (cell.state === 'current') {
            tone = 'bg-emerald-400 border-emerald-200';
          }

          return (
            <button
              key={cell.id}
              type="button"
              data-cell-id={cell.id}
              aria-label={`Week ${cell.weekInRow}, ${cell.startDate} to ${cell.endDate}`}
              className={`relative border outline-none hover:z-10 hover:outline hover:outline-1 hover:outline-zinc-200/90 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300 ${cellSize} ${tone} ${
                cell.state === 'current'
                  ? 'ring-2 ring-emerald-300 ring-offset-1 ring-offset-[#0b0c0e]'
                  : ''
              } ${
                isSelected
                  ? 'z-10 ring-2 ring-zinc-100 ring-offset-1 ring-offset-[#0b0c0e]'
                  : ''
              }`}
            >
              {hasMilestone && (
                <span
                  className={`pointer-events-none absolute inset-0 m-auto rounded-full bg-amber-300 ${
                    zoom === 'year'
                      ? 'h-2.5 w-2.5'
                      : zoom === 'decade'
                        ? 'h-1.5 w-1.5'
                        : 'h-[5px] w-[5px]'
                  }`}
                />
              )}
              {zoom === 'year' && !hasMilestone && (
                <span className="pointer-events-none font-mono text-zinc-200/85">
                  {cell.weekInRow}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
});

const GridHoverBar = memo(function GridHoverBar({
  cell,
  meta,
  overlay,
}: {
  cell: LifeWeekCell | null;
  meta: CellMeta | undefined;
  overlay: OverlayMode;
}) {
  return (
    <div className="card-surface flex h-9 items-center justify-between gap-3 overflow-hidden px-3.5 text-xs">
      <div className="flex min-w-0 items-center gap-3 overflow-hidden whitespace-nowrap text-zinc-300">
        {cell ? (
          <>
            <span className="font-mono text-emerald-300">
              {cell.startDate} → {cell.endDate}
            </span>
            <span>
              Age {cell.age} · Wk {cell.weekInRow}
            </span>
            <span className="font-mono text-zinc-400">{cell.primaryIsoWeek}</span>
            {meta?.era && (
              <span className="truncate text-zinc-200">
                Era: <strong>{meta.era.payload.title}</strong>
              </span>
            )}
            {(meta?.milestones.length ?? 0) > 0 && (
              <span className="text-amber-300">
                {meta?.milestones.length} milestone
                {meta?.milestones.length === 1 ? '' : 's'}
              </span>
            )}
            {meta?.journal && (
              <span className="text-emerald-200">
                Journal{meta.journal.payload.moodScore ? ` · Mood ${meta.journal.payload.moodScore}` : ''}
              </span>
            )}
          </>
        ) : (
          <span className="text-zinc-500">
            Hover any week to inspect · Click a week to open the drawer.
          </span>
        )}
      </div>
      <div className="hidden shrink-0 items-center gap-3 text-[11px] text-zinc-500 sm:flex">
        {overlay === 'journaled' ? (
          <>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500/70" /> Journaled
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-zinc-800" /> Empty
            </span>
          </>
        ) : overlay === 'mood' ? (
          <>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-rose-500/75" /> Low
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-amber-400/70" /> Okay
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-400/80" /> Great
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-zinc-700" /> Past
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-400" /> Now
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300" /> Milestone
            </span>
          </>
        )}
      </div>
    </div>
  );
});

export function LifeGridPage() {
  const { profile, updateProfile } = useVault();
  const {
    eras,
    milestones,
    journalEntries,
    saveEra,
    deleteEra,
    saveMilestone,
    deleteMilestone,
  } = useData();

  const today = getTodayIsoDate();
  const [birthDraft, setBirthDraft] = useState('');
  const [birthError, setBirthError] = useState<string | null>(null);
  const [savingBirth, setSavingBirth] = useState(false);

  const [modeOverride, setModeOverride] = useState<GridMode | null>(null);
  const [zoom, setZoom] = useState<ZoomMode>('life');
  const [overlay, setOverlay] = useState<OverlayMode>('eras');
  const [focusYear, setFocusYear] = useState<number>(Number(today.slice(0, 4)));
  const [selectedCell, setSelectedCell] = useState<LifeWeekCell | null>(null);
  const [hoveredCell, setHoveredCell] = useState<LifeWeekCell | null>(null);
  const [eraModalState, setEraModalState] = useState<{
    open: boolean;
    editing?: DecryptedLifeEra | null;
    defaultStart?: string;
  }>({ open: false });
  const [milestoneModalState, setMilestoneModalState] = useState<{
    open: boolean;
    editing?: DecryptedLifeMilestone | null;
    defaultDate?: string;
    defaultPeriodKey?: string;
  }>({ open: false });

  const hoverRafRef = useRef<number | null>(null);
  const pendingHoverIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        window.cancelAnimationFrame(hoverRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!selectedCell) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !eraModalState.open && !milestoneModalState.open) {
        setSelectedCell(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCell, eraModalState.open, milestoneModalState.open]);

  const activeMode: GridMode = modeOverride ?? profile?.gridMode ?? 'birthday_52';

  const grid = useMemo(() => {
    if (!profile?.birthDate) return null;
    return buildLifeGrid(profile.birthDate, profile.horizonYears, activeMode, today);
  }, [profile?.birthDate, profile?.horizonYears, activeMode, today]);

  const stats = useMemo(() => {
    if (!profile?.birthDate) return null;
    return computeLifeStats(profile.birthDate, profile.horizonYears, today);
  }, [profile?.birthDate, profile?.horizonYears, today]);

  const visibleRows = useMemo(() => {
    if (!grid) return [];
    if (zoom === 'life') return grid.rows;
    if (zoom === 'year') {
      return grid.rows.filter((r) => r.calendarYear === focusYear);
    }
    const decadeStart = Math.floor(focusYear / 10) * 10;
    return grid.rows.filter(
      (r) => r.calendarYear >= decadeStart && r.calendarYear < decadeStart + 10,
    );
  }, [grid, zoom, focusYear]);

  const cellById = useMemo(() => {
    const map = new Map<string, LifeWeekCell>();
    for (const row of visibleRows) {
      for (const cell of row.cells) {
        map.set(cell.id, cell);
      }
    }
    return map;
  }, [visibleRows]);

  const cellMetaById = useMemo(() => {
    const map = new Map<string, CellMeta>();
    if (visibleRows.length === 0) return map;

    const expandedEras = eras.map((era) => ({
      era,
      start: expandPartialDate(era.payload.startDate, 'start'),
      end: era.payload.endDate
        ? expandPartialDate(era.payload.endDate, 'end')
        : '2200-12-31',
    }));

    const journalByWeek = new Map<string, DecryptedJournalEntry>();
    for (const entry of journalEntries) {
      if (entry.periodType === 'WEEKLY') {
        journalByWeek.set(entry.periodKey, entry);
      }
    }

    for (const row of visibleRows) {
      for (const cell of row.cells) {
        const overlappingEras = expandedEras
          .filter((e) => dateRangesOverlap(cell.startDate, cell.endDate, e.start, e.end))
          .map((e) => e.era);
        const matchedMilestones = milestones.filter((m) =>
          milestoneMatchesCell(m, cell),
        );
        const journal =
          journalByWeek.get(cell.primaryIsoWeek) ??
          cell.overlappingIsoWeeks
            .map((wk) => journalByWeek.get(wk))
            .find((e) => e !== undefined) ??
          null;
        if (overlappingEras.length > 0 || matchedMilestones.length > 0 || journal) {
          map.set(cell.id, {
            era: overlappingEras[overlappingEras.length - 1] ?? null,
            eras: overlappingEras,
            milestones: matchedMilestones,
            journal,
          });
        }
      }
    }
    return map;
  }, [visibleRows, eras, milestones, journalEntries]);

  const handleGridMouseMove = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        '[data-cell-id]',
      );
      const id = target?.dataset.cellId ?? null;
      if (id === pendingHoverIdRef.current) return;
      pendingHoverIdRef.current = id;

      if (hoverRafRef.current !== null) return;
      hoverRafRef.current = window.requestAnimationFrame(() => {
        hoverRafRef.current = null;
        const nextId = pendingHoverIdRef.current;
        setHoveredCell(nextId ? cellById.get(nextId) ?? null : null);
      });
    },
    [cellById],
  );

  const handleGridClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        '[data-cell-id]',
      );
      const id = target?.dataset.cellId;
      if (!id) return;
      const cell = cellById.get(id);
      if (cell) setSelectedCell(cell);
    },
    [cellById],
  );

  async function handleSaveBirthDate(event: FormEvent) {
    event.preventDefault();
    if (!profile) return;
    setBirthError(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDraft)) {
      setBirthError('Pick a valid birth date.');
      return;
    }
    try {
      parseIsoDate(birthDraft);
    } catch {
      setBirthError('Pick a valid calendar birth date.');
      return;
    }
    if (birthDraft > today) {
      setBirthError('Birth date cannot be in the future.');
      return;
    }
    setSavingBirth(true);
    try {
      await updateProfile({ ...profile, birthDate: birthDraft });
    } catch (err) {
      setBirthError(err instanceof Error ? err.message : 'Failed to save birth date');
    } finally {
      setSavingBirth(false);
    }
  }

  if (!profile?.birthDate || !grid || !stats) {
    return (
      <div className="animate-fade-in mx-auto flex max-w-xl flex-col gap-6 px-4 py-14">
        <div className="card-surface p-8">
          <h1 className="text-xl font-semibold text-zinc-50">
            Set your birth date to draw your Life Grid
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Your birth date is encrypted client-side in your browser before being stored in NeonDB.
          </p>
          <form onSubmit={(e) => void handleSaveBirthDate(e)} className="mt-6 flex flex-wrap gap-3">
            <input
              aria-label="Birth date"
              type="date"
              max={today}
              value={birthDraft}
              onChange={(e) => setBirthDraft(e.target.value)}
              className="input-base max-w-[220px]"
              required
            />
            <button type="submit" disabled={savingBirth} className="btn-primary">
              {savingBirth ? 'Encrypting…' : 'Create my Life Grid'}
            </button>
          </form>
          {birthError && <p role="alert" className="mt-2 text-xs text-rose-300">{birthError}</p>}
        </div>
      </div>
    );
  }

  const activeHover = hoveredCell ?? selectedCell;
  const selectedMeta = selectedCell ? cellMetaById.get(selectedCell.id) : undefined;
  const birthYear = Number(profile.birthDate.slice(0, 4));
  const maxYear = birthYear + profile.horizonYears - 1;

  return (
    <div className="animate-fade-in relative flex flex-col gap-5 px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-emerald-300/90 uppercase">
            Birth to {profile.horizonYears}-Year Horizon
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Life in Weeks
          </h1>
          <p className="mt-0.5 text-sm tabular-nums text-zinc-400">
            Age {stats.currentAgeYears} ·{' '}
            <strong className="font-medium text-zinc-200">
              {stats.weeksLived.toLocaleString()}
            </strong>{' '}
            lived ·{' '}
            <strong className="font-medium text-zinc-200">
              {stats.weeksRemaining.toLocaleString()}
            </strong>{' '}
            ahead · {stats.percentLived}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEraModalState({ open: true, editing: null })}
            className="btn-secondary"
          >
            <Layers className="h-3.5 w-3.5 text-emerald-300" />
            Add Era
          </button>
          <button
            type="button"
            onClick={() =>
              setMilestoneModalState({
                open: true,
                editing: null,
                defaultDate: today,
                defaultPeriodKey: stats.currentIsoWeek,
              })
            }
            className="btn-primary"
          >
            <Flag className="h-3.5 w-3.5" />
            Add Milestone
          </button>
        </div>
      </header>

      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented-track text-xs">
            {(['life', 'decade', 'year'] as ZoomMode[]).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={`rounded-md px-2.5 py-1 capitalize transition ${
                  zoom === z
                    ? 'bg-white/[0.1] font-medium text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {z}
              </button>
            ))}
          </div>

          {zoom !== 'life' && (
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                aria-label={zoom === 'decade' ? 'Previous decade' : 'Previous year'}
                onClick={() =>
                  setFocusYear((y) => Math.max(birthYear, y - (zoom === 'decade' ? 10 : 1)))
                }
                className="btn-secondary px-2 py-1 text-xs"
              >
                ←
              </button>
              <span className="min-w-[78px] text-center font-mono text-zinc-200">
                {zoom === 'decade' ? `${Math.floor(focusYear / 10) * 10}s` : focusYear}
              </span>
              <button
                type="button"
                aria-label={zoom === 'decade' ? 'Next decade' : 'Next year'}
                onClick={() =>
                  setFocusYear((y) => Math.min(maxYear, y + (zoom === 'decade' ? 10 : 1)))
                }
                className="btn-secondary px-2 py-1 text-xs"
              >
                →
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented-track text-xs">
            {(['eras', 'journaled', 'mood'] as OverlayMode[]).map((ov) => (
              <button
                key={ov}
                type="button"
                onClick={() => setOverlay(ov)}
                className={`rounded-md px-2.5 py-1 capitalize transition ${
                  overlay === ov
                    ? 'bg-emerald-500/20 font-medium text-emerald-200'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {ov}
              </button>
            ))}
          </div>

          <div className="segmented-track text-xs">
            <button
              type="button"
              onClick={() => setModeOverride('birthday_52')}
              className={`rounded-md px-2.5 py-1 transition ${
                activeMode === 'birthday_52'
                  ? 'bg-white/[0.1] font-medium text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Birthday 52-wk
            </button>
            <button
              type="button"
              onClick={() => setModeOverride('iso_calendar')}
              className={`rounded-md px-2.5 py-1 transition ${
                activeMode === 'iso_calendar'
                  ? 'bg-white/[0.1] font-medium text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ISO Calendar
            </button>
          </div>
        </div>
      </div>

      {eras.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {eras.map((era) => {
            const p = resolvePalette(era.payload.color);
            return (
              <button
                key={era.id}
                type="button"
                onClick={() => setEraModalState({ open: true, editing: era })}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition hover:brightness-110 ${p.chipClass}`}
              >
                <span className={`h-2 w-2 rounded-full ${p.dotClass}`} />
                <span className="font-medium">{era.payload.title}</span>
                <span className="font-mono opacity-75">
                  {era.payload.startDate}–{era.payload.endDate ?? 'Now'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <GridHoverBar
        cell={activeHover}
        meta={activeHover ? cellMetaById.get(activeHover.id) : undefined}
        overlay={overlay}
      />

      <div
        className="card-surface overflow-x-auto p-5 [contain:layout_style_paint]"
        onMouseMove={handleGridMouseMove}
        onClick={handleGridClick}
        onMouseLeave={() => {
          pendingHoverIdRef.current = null;
          setHoveredCell(null);
        }}
      >
        <div className="inline-flex flex-col gap-[3px]">
          {zoom !== 'year' && (
            <div className="mb-1 flex items-center gap-1.5 select-none">
              <div className="w-10 shrink-0 pr-1.5 text-right font-mono text-[9px] text-zinc-600">
                WK
              </div>
              <div
                className="grid gap-[3px]"
                style={{ gridTemplateColumns: `repeat(${grid.maxCols}, minmax(0, auto))` }}
              >
                {Array.from({ length: grid.maxCols }, (_, idx) => {
                  const wk = idx + 1;
                  const showTick = wk === 1 || wk === 13 || wk === 26 || wk === 39 || wk === grid.maxCols;
                  return (
                    <span
                      key={wk}
                      className={`text-center font-mono text-[9px] leading-none text-zinc-500 ${
                        zoom === 'decade' ? 'w-4' : 'w-[11px]'
                      }`}
                    >
                      {showTick ? wk : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
          {visibleRows.map((row) => (
            <GridRowView
              key={row.rowIndex}
              row={row}
              maxCols={grid.maxCols}
              zoom={zoom}
              overlay={overlay}
              cellMetaById={cellMetaById}
              selectedCol={
                selectedCell && selectedCell.rowIndex === row.rowIndex
                  ? selectedCell.colIndex
                  : -1
              }
            />
          ))}
        </div>
      </div>

      {selectedCell && (
        <>
          <div
            className="animate-fade-in fixed inset-0 z-30 bg-black/40 backdrop-blur-[1px] lg:hidden"
            onClick={() => setSelectedCell(null)}
          />
          <aside className="animate-drawer-in fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-white/10 bg-[#0e1014]/98 shadow-2xl shadow-black/60 backdrop-blur-md">
          <div className="flex items-start justify-between border-b border-white/[0.07] p-5">
            <div>
              <p className="font-mono text-xs text-emerald-300">
                {selectedCell.primaryIsoWeek} · {selectedCell.state.toUpperCase()}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-zinc-50">
                {selectedCell.startDate} to {selectedCell.endDate}
              </h2>
              <p className="text-xs text-zinc-400">
                Age {selectedCell.age} · Week {selectedCell.weekInRow}
                {selectedCell.overlappingIsoWeeks.length > 1
                  ? ` · Overlaps ${selectedCell.overlappingIsoWeeks.join(', ')}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCell(null)}
              aria-label="Close inspector"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold tracking-[0.12em] text-zinc-400 uppercase">
                  Eras
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setEraModalState({
                      open: true,
                      editing: null,
                      defaultStart: selectedCell.startDate.slice(0, 7),
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" /> New era
                </button>
              </div>
              {(selectedMeta?.eras.length ?? 0) === 0 ? (
                <p className="text-xs text-zinc-500">No era covers this week yet.</p>
              ) : (
                selectedMeta?.eras.map((era) => {
                  const p = resolvePalette(era.payload.color);
                  return (
                    <div
                      key={era.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className={`h-2.5 w-2.5 rounded-full ${p.dotClass}`} />
                          <span className="text-sm font-medium text-zinc-100">
                            {era.payload.title}
                          </span>
                        </div>
                        <p className="font-mono text-xs text-zinc-400">
                          {era.payload.startDate} → {era.payload.endDate ?? 'Present'}
                        </p>
                        {era.payload.description && (
                          <p className="pt-1 text-xs text-zinc-300">
                            {era.payload.description}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Edit era ${era.payload.title}`}
                        onClick={() => setEraModalState({ open: true, editing: era })}
                        className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </section>

            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold tracking-[0.12em] text-zinc-400 uppercase">
                  Milestones
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setMilestoneModalState({
                      open: true,
                      editing: null,
                      defaultDate: selectedCell.startDate,
                      defaultPeriodKey: selectedCell.primaryIsoWeek,
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" /> Pin milestone
                </button>
              </div>
              {(selectedMeta?.milestones.length ?? 0) === 0 ? (
                <p className="text-xs text-zinc-500">No milestones pinned here yet.</p>
              ) : (
                selectedMeta?.milestones.map((ms) => {
                  const p = resolvePalette(ms.payload.color);
                  return (
                    <div
                      key={ms.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${p.dotClass}`} />
                          <span className="text-sm font-medium text-zinc-100">
                            {ms.payload.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400">
                          {ms.payload.category} · Importance {ms.payload.importance}/5 ·{' '}
                          {ms.payload.exactDate ?? ms.periodKey}
                        </p>
                        {ms.payload.description && (
                          <p className="text-xs text-zinc-300">{ms.payload.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Edit milestone ${ms.payload.title}`}
                        onClick={() =>
                          setMilestoneModalState({ open: true, editing: ms })
                        }
                        className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </section>

            <section className="card-surface space-y-2.5 p-4">
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-zinc-300 uppercase">
                  <BookOpen className="h-3.5 w-3.5 text-emerald-300" />
                  Weekly Journal
                </h3>
                {selectedMeta?.journal?.payload.moodScore && (
                  <span className="text-[11px] text-zinc-400">
                    Mood {selectedMeta.journal.payload.moodScore}/5
                  </span>
                )}
              </div>
              {selectedMeta?.journal ? (
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-zinc-100">
                    {selectedMeta.journal.payload.title || 'Untitled week'}
                  </p>
                  <p className="line-clamp-3 text-xs text-zinc-400">
                    {selectedMeta.journal.payload.bodyMarkdown || 'No body text yet.'}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-zinc-500">
                  No entry recorded for{' '}
                  <span className="font-mono text-zinc-400">
                    {selectedCell.primaryIsoWeek}
                  </span>{' '}
                  yet.
                </p>
              )}
              <Link
                to={`/journal/${selectedCell.primaryIsoWeek}`}
                className="btn-secondary border-emerald-500/30 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
              >
                <BookOpen className="h-3.5 w-3.5" />
                {selectedMeta?.journal ? 'Open journal entry' : 'Write this week'}
              </Link>
            </section>
          </div>
        </aside>
        </>
      )}

      {eraModalState.open && (
        <EraModal
          initial={eraModalState.editing}
          defaultStartDate={eraModalState.defaultStart}
          onClose={() => setEraModalState({ open: false })}
          onSave={async (input) => {
            await saveEra(input);
          }}
          onDelete={async (era) => {
            await deleteEra(era);
          }}
        />
      )}

      {milestoneModalState.open && (
        <MilestoneModal
          initial={milestoneModalState.editing}
          defaultDate={milestoneModalState.defaultDate}
          defaultPeriodKey={milestoneModalState.defaultPeriodKey}
          onClose={() => setMilestoneModalState({ open: false })}
          onSave={async (input) => {
            await saveMilestone(input);
          }}
          onDelete={async (milestone) => {
            await deleteMilestone(milestone);
          }}
        />
      )}
    </div>
  );
}
