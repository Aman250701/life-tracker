import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Compass,
  Flag,
  HeartPulse,
  Layers,
  Search,
  Sparkles,
  Target,
  Wallet,
  CheckSquare,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';

type DomainFilter =
  | 'all'
  | 'journal'
  | 'life'
  | 'goals'
  | 'habits'
  | 'health'
  | 'finance'
  | 'travel'
  | 'library'
  | 'retrospectives';

interface SearchResultItem {
  id: string;
  domain: Exclude<DomainFilter, 'all'>;
  title: string;
  subtitle: string;
  route: string;
  haystack: string;
}

const DOMAIN_META: Record<
  Exclude<DomainFilter, 'all'>,
  { label: string; icon: typeof Search; chip: string }
> = {
  journal: { label: 'Journal', icon: BookOpen, chip: 'text-emerald-300' },
  life: { label: 'Life Grid', icon: Layers, chip: 'text-amber-300' },
  goals: { label: 'Goals', icon: Target, chip: 'text-sky-300' },
  habits: { label: 'Habits', icon: CheckSquare, chip: 'text-lime-300' },
  health: { label: 'Health', icon: HeartPulse, chip: 'text-rose-300' },
  finance: { label: 'Finance', icon: Wallet, chip: 'text-emerald-200' },
  travel: { label: 'Travel', icon: Compass, chip: 'text-cyan-300' },
  library: { label: 'Library', icon: BookMarked, chip: 'text-violet-300' },
  retrospectives: { label: 'Retro', icon: Sparkles, chip: 'text-amber-200' },
};

export function GlobalSearchModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const {
    eras,
    milestones,
    journalEntries,
    goals,
    habits,
    healthRecords,
    financeTransactions,
    financeAccounts,
    trips,
    tripStops,
    mediaItems,
    retrospectives,
  } = useData();

  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState<DomainFilter>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Build in-RAM search index strictly from decrypted records (never sent anywhere).
  const index = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];
    for (const e of eras) {
      items.push({
        id: `era:${e.id}`,
        domain: 'life',
        title: e.payload.title,
        subtitle: `Era · ${e.payload.startDate} → ${e.payload.endDate ?? 'Present'}`,
        route: '/life-grid',
        haystack: `${e.payload.title} ${e.payload.description ?? ''} ${e.payload.location ?? ''} ${(e.payload.tags ?? []).join(' ')}`.toLowerCase(),
      });
    }
    for (const m of milestones) {
      items.push({
        id: `ms:${m.id}`,
        domain: 'life',
        title: m.payload.title,
        subtitle: `Milestone · ${m.payload.exactDate ?? m.periodKey}`,
        route: '/life-grid',
        haystack: `${m.payload.title} ${m.payload.category} ${m.payload.description ?? ''} ${m.payload.exactDate ?? m.periodKey}`.toLowerCase(),
      });
    }
    for (const j of journalEntries) {
      items.push({
        id: `j:${j.id}`,
        domain: 'journal',
        title: j.payload.title || j.periodKey,
        subtitle: `Weekly Journal · ${j.periodKey}`,
        route: `/journal/${j.periodKey}`,
        haystack: `${j.periodKey} ${j.payload.title} ${j.payload.bodyMarkdown} ${j.payload.location ?? ''} ${j.payload.tags.join(' ')} ${j.payload.highlights.join(' ')}`.toLowerCase(),
      });
    }
    for (const g of goals) {
      items.push({
        id: `g:${g.id}`,
        domain: 'goals',
        title: g.payload.title,
        subtitle: `${g.granularity} Goal · ${g.periodKey} · ${g.payload.progressPct}%`,
        route: '/goals',
        haystack: `${g.payload.title} ${g.payload.description ?? ''} ${g.payload.lifeArea ?? ''} ${g.periodKey}`.toLowerCase(),
      });
    }
    for (const h of habits) {
      items.push({
        id: `h:${h.id}`,
        domain: 'habits',
        title: h.payload.name,
        subtitle: `Habit · ${h.payload.frequencyType}`,
        route: '/habits',
        haystack: `${h.payload.name} ${h.payload.description ?? ''} ${h.payload.lifeArea ?? ''}`.toLowerCase(),
      });
    }
    for (const r of healthRecords) {
      items.push({
        id: `hr:${r.id}`,
        domain: 'health',
        title: r.payload.label,
        subtitle: `Health · ${r.payload.exactDate ?? r.periodKey}`,
        route: '/health',
        haystack: `${r.payload.label} ${r.payload.kind} ${r.payload.metricCode ?? ''} ${r.payload.provider ?? ''} ${r.payload.notes ?? ''} ${r.payload.exactDate ?? r.periodKey}`.toLowerCase(),
      });
    }
    for (const a of financeAccounts) {
      items.push({
        id: `fa:${a.id}`,
        domain: 'finance',
        title: a.payload.name,
        subtitle: `Account · ${a.payload.type}`,
        route: '/finance',
        haystack: `${a.payload.name} ${a.payload.type} ${a.payload.currency}`.toLowerCase(),
      });
    }
    for (const tx of financeTransactions) {
      items.push({
        id: `tx:${tx.id}`,
        domain: 'finance',
        title: tx.payload.merchant || tx.payload.description || tx.payload.type,
        subtitle: `Transaction · ${tx.payload.exactDate ?? tx.periodKey}`,
        route: '/finance',
        haystack: `${tx.payload.merchant ?? ''} ${tx.payload.description ?? ''} ${tx.payload.type} ${tx.payload.exactDate ?? tx.periodKey}`.toLowerCase(),
      });
    }
    for (const t of trips) {
      items.push({
        id: `tr:${t.id}`,
        domain: 'travel',
        title: t.payload.title,
        subtitle: `Trip · ${t.payload.startDate}`,
        route: '/travel',
        haystack: `${t.payload.title} ${t.payload.summary ?? ''} ${t.payload.companions ?? ''} ${t.payload.startDate}`.toLowerCase(),
      });
    }
    for (const s of tripStops) {
      items.push({
        id: `ts:${s.id}`,
        domain: 'travel',
        title: s.payload.placeName,
        subtitle: `Stop · ${s.payload.city ? `${s.payload.city}, ` : ''}${s.payload.countryName}`,
        route: '/travel',
        haystack: `${s.payload.placeName} ${s.payload.city ?? ''} ${s.payload.countryName} ${s.payload.countryCode} ${s.payload.notes ?? ''}`.toLowerCase(),
      });
    }
    for (const m of mediaItems) {
      items.push({
        id: `mi:${m.id}`,
        domain: 'library',
        title: m.payload.title,
        subtitle: `${m.payload.kind} · ${m.payload.creator ?? m.payload.status}`,
        route: '/library',
        haystack: `${m.payload.title} ${m.payload.creator ?? ''} ${m.payload.kind} ${m.payload.takeaways ?? ''} ${m.payload.quotes ?? ''} ${m.payload.notes ?? ''} ${(m.payload.tags ?? []).join(' ')}`.toLowerCase(),
      });
    }
    for (const r of retrospectives) {
      items.push({
        id: `rt:${r.id}`,
        domain: 'retrospectives',
        title: r.payload.title || `${r.periodKey} Review`,
        subtitle: `${r.periodType} Retrospective · ${r.periodKey}`,
        route: '/retrospectives',
        haystack: `${r.periodKey} ${r.periodType} ${r.payload.title} ${r.payload.summaryMarkdown} ${r.payload.wins.join(' ')} ${r.payload.lessons.join(' ')}`.toLowerCase(),
      });
    }
    return items;
  }, [
    eras,
    milestones,
    journalEntries,
    goals,
    habits,
    healthRecords,
    financeAccounts,
    financeTransactions,
    trips,
    tripStops,
    mediaItems,
    retrospectives,
  ]);

  const { results, elapsedMs } = useMemo(() => {
    const start = performance.now();
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const out = index
      .filter((item) => {
        if (domain !== 'all' && item.domain !== domain) return false;
        if (tokens.length === 0) return true;
        return tokens.every((tok) => item.haystack.includes(tok));
      })
      .slice(0, 30);
    return { results: out, elapsedMs: Math.max(0.1, Number((performance.now() - start).toFixed(1))) };
  }, [index, query, domain]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, domain]);

  function openResult(item: SearchResultItem) {
    onClose();
    navigate(item.route);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => Math.min(results.length - 1, prev + 1));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) => Math.max(0, prev - 1));
      } else if (event.key === 'Enter' && results[activeIndex]) {
        event.preventDefault();
        openResult(results[activeIndex]!);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global encrypted search"
      className="animate-fade-in fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-16 backdrop-blur-sm sm:pt-24"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="surface-modal animate-modal-in flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/12 shadow-2xl shadow-black/70">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-emerald-300" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all decrypted records in RAM…"
            className="w-full bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none"
          />
          {query.length > 0 && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="shrink-0 rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.08] hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <span className="hidden shrink-0 font-mono text-[10px] text-zinc-500 sm:inline">
            {elapsedMs} ms
          </span>
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-white/[0.06] px-4 py-2">
          {(['all', 'journal', 'life', 'goals', 'habits', 'health', 'finance', 'travel', 'library', 'retrospectives'] as DomainFilter[]).map(
            (d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDomain(d)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] capitalize transition ${
                  domain === d
                    ? 'border-emerald-400/40 bg-emerald-500/15 font-medium text-emerald-200'
                    : 'border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {d === 'all' ? 'All' : DOMAIN_META[d].label}
              </button>
            ),
          )}
        </div>

        <ul className="max-h-[380px] divide-y divide-white/[0.04] overflow-y-auto p-2">
          {results.length === 0 ? (
            <li className="px-4 py-10 text-center text-xs text-zinc-500">
              No decrypted records matched &ldquo;{query}&rdquo;.
            </li>
          ) : (
            results.map((item, idx) => {
              const meta = DOMAIN_META[item.domain];
              const Icon = item.domain === 'life' && item.id.startsWith('ms:') ? Flag : meta.icon;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => openResult(item)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition ${
                      idx === activeIndex ? 'bg-emerald-500/12' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon className={`h-4 w-4 shrink-0 ${meta.chip}`} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-100">{item.title}</p>
                        <p className="truncate text-xs text-zinc-400">{item.subtitle}</p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded bg-white/[0.05] px-2 py-0.5 text-[10px] text-zinc-400">
                      {meta.label}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="surface-modal-footer flex items-center justify-between border-t border-white/[0.06] px-4 py-2 text-[11px] text-zinc-500">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span>Zero-knowledge · {index.length} records indexed locally</span>
        </div>
      </div>
    </div>
  );
}
