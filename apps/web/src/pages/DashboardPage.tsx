import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import type { GridMode, HealthResponse, UnitSystem } from '@life-tracker/contracts';
import { useAuth } from '../context/AuthContext';
import { useVault } from '../context/VaultContext';
import { fetchApiHealth } from '../lib/api';

const MILESTONES = [
  { id: 'M0', label: 'Foundation, monorepo, NeonDB schema & live hosting', status: 'Done' },
  { id: 'M1', label: 'Zero-knowledge crypto core, auth & vault lifecycle', status: 'Active' },
  { id: 'M2', label: 'App shell, delta sync & Life-in-Weeks grid', status: 'Next' },
  { id: 'M3', label: 'Historical weekly journal & backfill', status: 'Planned' },
  { id: 'M4', label: 'Cascading goals & habit tracker', status: 'Planned' },
  { id: 'M5', label: 'Health records & measurements', status: 'Planned' },
  { id: 'M6', label: 'Personal finance (INR minor units)', status: 'Planned' },
  { id: 'M7', label: 'Travel history & privacy-first maps', status: 'Planned' },
  { id: 'M8', label: 'Books, movies, learning & global search', status: 'Planned' },
  { id: 'M9', label: 'Retrospectives, encrypted export & hardening', status: 'Planned' },
] as const;

function formatCountdown(totalSeconds: number | null): string {
  if (totalSeconds === null) return '';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function DashboardPage() {
  const { me, logout, logoutAll } = useAuth();
  const {
    profile,
    keyVersion,
    autoLockSecondsLeft,
    lockVault,
    updateProfile,
    rotatePassphrase,
    rotateRecoveryKey,
  } = useVault();

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [birthDate, setBirthDate] = useState(profile?.birthDate ?? '');
  const [horizonYears, setHorizonYears] = useState(profile?.horizonYears ?? 85);
  const [baseCurrency, setBaseCurrency] = useState(profile?.baseCurrency ?? 'INR');
  const [units, setUnits] = useState<UnitSystem>(profile?.units ?? 'metric');
  const [gridMode, setGridMode] = useState<GridMode>(profile?.gridMode ?? 'birthday_52');
  const [autoLockMinutes, setAutoLockMinutes] = useState(profile?.autoLockMinutes ?? 15);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [secMsg, setSecMsg] = useState<string | null>(null);
  const [secError, setSecError] = useState<string | null>(null);
  const [rotatedRk, setRotatedRk] = useState<string | null>(null);
  const [rkCopied, setRkCopied] = useState(false);

  useEffect(() => {
    void fetchApiHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    if (!profile) return;
    setProfileMsg(null);
    setProfileBusy(true);
    try {
      await updateProfile({
        ...profile,
        displayName: displayName.trim(),
        birthDate: birthDate.trim().length > 0 ? birthDate.trim() : null,
        horizonYears: Number(horizonYears),
        baseCurrency: baseCurrency.trim().toUpperCase(),
        units,
        gridMode,
        autoLockMinutes: Number(autoLockMinutes),
      });
      setProfileMsg('Encrypted profile updated in NeonDB.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleRotatePassphrase(event: FormEvent) {
    event.preventDefault();
    setSecMsg(null);
    setSecError(null);
    if (newPw.length < 12) {
      setSecError('New passphrase must be at least 12 characters.');
      return;
    }
    try {
      await rotatePassphrase(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setSecMsg('Vault Passphrase rotated (VMK re-wrapped cleanly).');
    } catch {
      setSecError('Current passphrase was incorrect.');
    }
  }

  async function handleRotateRecovery() {
    setSecMsg(null);
    setSecError(null);
    if (!currentPw) {
      setSecError('Enter your current Vault Passphrase first to rotate Recovery Key.');
      return;
    }
    try {
      const next = await rotateRecoveryKey(currentPw);
      setRotatedRk(next);
      setSecMsg('New Recovery Key generated. Save it offline — old key is now invalid.');
    } catch {
      setSecError('Current passphrase was incorrect.');
    }
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-800 pb-6">
          <div>
            <p className="text-xs font-medium tracking-[0.2em] text-emerald-300 uppercase">
              Life Tracker · Milestone M1
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-50">
              Welcome, {profile?.displayName ?? me?.username}
            </h1>
            <p className="mt-0.5 text-xs text-stone-400">
              @{me?.username} · Vault key v{keyVersion} unlocked in RAM only
              {autoLockSecondsLeft !== null
                ? ` · Auto-lock in ${formatCountdown(autoLockSecondsLeft)}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {health?.db === 'ok' ? 'API & DB Ready' : 'Vault Unlocked'}
            </span>
            <button
              type="button"
              onClick={lockVault}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-stone-500"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock Vault
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-800 px-3 py-1.5 text-xs text-stone-400 hover:border-stone-600 hover:text-stone-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="space-y-4 rounded-xl border border-stone-800 bg-stone-900/50 p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-stone-200 uppercase">
                Encrypted Profile
              </h2>
              <span className="text-xs text-stone-500">v{me?.profileVersion}</span>
            </div>
            <p className="text-xs text-stone-400">
              Decrypted in your browser via non-extractable HKDF key. NeonDB stores only ciphertext.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Display name">
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="input-base"
                  required
                />
              </Field>
              <Field label="Birth date">
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="input-base"
                />
              </Field>
              <Field label="Horizon (years)">
                <input
                  type="number"
                  min={10}
                  max={120}
                  value={horizonYears}
                  onChange={(e) => setHorizonYears(Number(e.target.value))}
                  className="input-base"
                />
              </Field>
              <Field label="Currency">
                <input
                  maxLength={3}
                  value={baseCurrency}
                  onChange={(e) => setBaseCurrency(e.target.value.toUpperCase())}
                  className="input-base"
                />
              </Field>
              <Field label="Units">
                <select
                  value={units}
                  onChange={(e) => setUnits(e.target.value as UnitSystem)}
                  className="input-base"
                >
                  <option value="metric">Metric</option>
                  <option value="imperial">Imperial</option>
                </select>
              </Field>
              <Field label="Grid mode">
                <select
                  value={gridMode}
                  onChange={(e) => setGridMode(e.target.value as GridMode)}
                  className="input-base"
                >
                  <option value="birthday_52">Birthday 52-week</option>
                  <option value="iso_calendar">ISO calendar</option>
                </select>
              </Field>
              <Field label="Auto-lock (minutes)">
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={autoLockMinutes}
                  onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
                  className="input-base"
                />
              </Field>
            </div>

            {profileMsg && <p className="text-xs text-emerald-300">{profileMsg}</p>}

            <button
              type="submit"
              disabled={profileBusy}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-stone-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {profileBusy ? 'Encrypting & saving…' : 'Save encrypted profile'}
            </button>
          </form>

          <div className="space-y-4 rounded-xl border border-stone-800 bg-stone-900/50 p-6">
            <h2 className="text-sm font-semibold tracking-wide text-stone-200 uppercase">
              Vault Security
            </h2>
            <form onSubmit={(e) => void handleRotatePassphrase(e)} className="space-y-3">
              <Field label="Current Vault Passphrase">
                <input
                  type="password"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  placeholder="Required for passphrase or recovery rotation"
                  className="input-base"
                  required
                />
              </Field>
              <Field label="New Vault Passphrase (optional for recovery rotation)">
                <input
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="At least 12 characters"
                  className="input-base"
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Rotate Passphrase
                </button>
                <button
                  type="button"
                  onClick={() => void handleRotateRecovery()}
                  className="rounded-lg border border-stone-700 px-3 py-2 text-xs text-stone-200 hover:border-stone-500"
                >
                  Rotate Recovery Key
                </button>
              </div>
            </form>

            {rotatedRk && (
              <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <p className="text-xs font-medium text-amber-200">
                  Save this new Recovery Key offline now:
                </p>
                <div className="font-mono text-xs break-all text-emerald-300 select-all">
                  {rotatedRk}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(rotatedRk);
                    setRkCopied(true);
                    window.setTimeout(() => setRkCopied(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-amber-200 hover:underline"
                >
                  {rkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {rkCopied ? 'Copied' : 'Copy new key'}
                </button>
              </div>
            )}

            {secMsg && <p className="text-xs text-emerald-300">{secMsg}</p>}
            {secError && <p className="text-xs text-rose-300">{secError}</p>}

            <div className="border-t border-stone-800 pt-4">
              <button
                type="button"
                onClick={() => void logoutAll()}
                className="text-xs text-rose-300 hover:underline"
              >
                Revoke all sessions & sign out everywhere
              </button>
            </div>
          </div>
        </div>

        <section className="rounded-xl border border-stone-800 bg-stone-900/40 p-6">
          <h2 className="mb-3 text-sm font-semibold tracking-wide text-stone-200 uppercase">
            Roadmap Status
          </h2>
          <ol className="divide-y divide-stone-800/80">
            {MILESTONES.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                <div className="flex items-center gap-3">
                  <span
                    className={
                      m.status === 'Done'
                        ? 'inline-flex h-6 w-10 items-center justify-center rounded bg-emerald-500/15 font-mono text-xs text-emerald-300'
                        : m.status === 'Active'
                          ? 'inline-flex h-6 w-10 items-center justify-center rounded bg-amber-500/15 font-mono text-xs text-amber-300 ring-1 ring-amber-500/30'
                          : 'inline-flex h-6 w-10 items-center justify-center rounded bg-stone-800 font-mono text-xs text-stone-400'
                    }
                  >
                    {m.id}
                  </span>
                  <span className={m.status === 'Planned' ? 'text-stone-400' : 'text-stone-100'}>
                    {m.label}
                  </span>
                </div>
                <span className="text-xs text-stone-500">{m.status}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1 text-xs text-stone-300">
      <span>{label}</span>
      {children}
    </label>
  );
}
