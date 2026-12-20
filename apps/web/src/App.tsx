import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_USER_PREFERENCES, type HealthResponse } from '@life-tracker/contracts';
import { AEAD_ALGORITHM, ENVELOPE_VERSION, PASSWORD_KDF_ALGORITHM } from '@life-tracker/crypto';
import { fetchApiHealth, getApiBaseUrl } from './lib/api';

type HealthState =
  | { phase: 'loading' }
  | { phase: 'waking' }
  | { phase: 'ready'; data: HealthResponse }
  | { phase: 'error'; message: string };

const MILESTONES = [
  { id: 'M0', label: 'Foundation, monorepo, Prisma schema & CI', active: true },
  { id: 'M1', label: 'Zero-knowledge crypto core, auth & vault lifecycle', active: false },
  { id: 'M2', label: 'App shell, delta sync & Life-in-Weeks grid', active: false },
  { id: 'M3', label: 'Historical weekly journal & backfill', active: false },
  { id: 'M4', label: 'Cascading goals & habit tracker', active: false },
  { id: 'M5', label: 'Health records & measurements', active: false },
  { id: 'M6', label: 'Personal finance (INR minor units)', active: false },
  { id: 'M7', label: 'Travel history & privacy-first maps', active: false },
  { id: 'M8', label: 'Books, movies, learning & global search', active: false },
  { id: 'M9', label: 'Retrospectives, encrypted export & hardening', active: false },
] as const;

export function App() {
  const [health, setHealth] = useState<HealthState>({ phase: 'loading' });

  const checkHealth = useCallback(async () => {
    setHealth({ phase: 'loading' });

    const wakeTimer = window.setTimeout(() => {
      setHealth((prev) => (prev.phase === 'loading' ? { phase: 'waking' } : prev));
    }, 3000);

    try {
      const data = await fetchApiHealth();
      setHealth({ phase: 'ready', data });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach API';
      setHealth({ phase: 'error', message });
    } finally {
      window.clearTimeout(wakeTimer);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      <div className="mx-auto flex max-w-4xl flex-col gap-10 px-6 py-14 sm:px-8">
        <header className="flex flex-col gap-4 border-b border-stone-800 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium tracking-[0.2em] text-stone-400 uppercase">
              Life Operating System · Milestone M0
            </span>
            <StatusBadge state={health} onRetry={() => void checkHealth()} />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-stone-50 sm:text-4xl">
            Life Tracker
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-stone-400">
            Zero-knowledge foundation for tracking life from birth through your chosen horizon.
            Every sensitive record will be encrypted in the browser before leaving your device.
          </p>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SpecCard label="Database" value="NeonDB Postgres" detail="Free tier · auto-wake" />
          <SpecCard
            label="Encryption"
            value={`${AEAD_ALGORITHM} · v${ENVELOPE_VERSION}`}
            detail={`${PASSWORD_KDF_ALGORITHM} (M1)`}
          />
          <SpecCard
            label="Defaults"
            value={`${DEFAULT_USER_PREFERENCES.currency} · ${DEFAULT_USER_PREFERENCES.units}`}
            detail={`${DEFAULT_USER_PREFERENCES.horizonYears}-yr horizon`}
          />
          <SpecCard
            label="Grid Mode"
            value={DEFAULT_USER_PREFERENCES.gridMode}
            detail={`Auto-lock ${DEFAULT_USER_PREFERENCES.autoLockMinutes}m RAM`}
          />
        </section>

        <section className="rounded-xl border border-stone-800 bg-stone-900/50 p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-wide text-stone-200 uppercase">
              API Connection
            </h2>
            <code className="text-xs text-stone-400">{getApiBaseUrl()}/health</code>
          </div>

          {health.phase === 'loading' && (
            <p className="text-sm text-stone-400">Checking backend health…</p>
          )}
          {health.phase === 'waking' && (
            <p className="text-sm text-amber-300">
              Waking API server (free-tier cold start can take up to 50 seconds)…
            </p>
          )}
          {health.phase === 'error' && (
            <p className="text-sm text-rose-300">
              Could not reach the API yet ({health.message}). Start{' '}
              <code className="rounded bg-stone-800 px-1.5 py-0.5 text-stone-200">
                npm run dev:api
              </code>{' '}
              locally or verify your Render deployment URL.
            </p>
          )}
          {health.phase === 'ready' && (
            <div className="flex flex-wrap gap-6 text-sm tabular-nums text-stone-300">
              <span>
                Status:{' '}
                <strong className="font-medium text-stone-100">{health.data.status}</strong>
              </span>
              <span>
                Database:{' '}
                <strong className="font-medium text-stone-100">{health.data.db}</strong>
              </span>
              <span>
                Version:{' '}
                <strong className="font-medium text-stone-100">{health.data.version}</strong>
              </span>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-stone-800 bg-stone-900/40 p-6">
          <h2 className="mb-4 text-sm font-semibold tracking-wide text-stone-200 uppercase">
            Build Milestones
          </h2>
          <ol className="divide-y divide-stone-800/80">
            {MILESTONES.map((milestone) => (
              <li key={milestone.id} className="flex items-center justify-between gap-4 py-3">
                <div className="flex items-center gap-3">
                  <span
                    className={
                      milestone.active
                        ? 'inline-flex h-6 w-10 items-center justify-center rounded bg-emerald-500/15 font-mono text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30'
                        : 'inline-flex h-6 w-10 items-center justify-center rounded bg-stone-800/80 font-mono text-xs font-medium text-stone-400'
                    }
                  >
                    {milestone.id}
                  </span>
                  <span
                    className={milestone.active ? 'text-sm text-stone-100' : 'text-sm text-stone-400'}
                  >
                    {milestone.label}
                  </span>
                </div>
                <span className="text-xs text-stone-500">
                  {milestone.active ? 'Active' : 'Planned'}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function SpecCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-stone-800 bg-stone-900/50 p-4">
      <div className="text-xs font-medium text-stone-500 uppercase">{label}</div>
      <div className="mt-1.5 text-sm font-semibold text-stone-100">{value}</div>
      <div className="mt-0.5 text-xs text-stone-400">{detail}</div>
    </div>
  );
}

function StatusBadge({
  state,
  onRetry,
}: {
  state: HealthState;
  onRetry: () => void;
}) {
  const styles =
    state.phase === 'ready' && state.data.db === 'ok'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
      : state.phase === 'error'
        ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
        : 'border-amber-500/30 bg-amber-500/10 text-amber-300';

  const label =
    state.phase === 'ready'
      ? state.data.db === 'ok'
        ? 'API & DB Ready'
        : `API Up · DB ${state.data.db}`
      : state.phase === 'waking'
        ? 'Waking API…'
        : state.phase === 'error'
          ? 'API Offline'
          : 'Checking API…';

  return (
    <div className="flex items-center gap-2">
      <span
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${styles}`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        {label}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-stone-700 px-2.5 py-1 text-xs text-stone-300 transition hover:border-stone-500 hover:text-stone-100"
      >
        Retry
      </button>
    </div>
  );
}
