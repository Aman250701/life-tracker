import { useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import type { GridMode, UnitSystem } from '@life-tracker/contracts';
import { useAuth } from '../context/AuthContext';
import { useVault } from '../context/VaultContext';

export function SettingsPage() {
  const { me, logout, logoutAll } = useAuth();
  const {
    profile,
    keyVersion,
    updateProfile,
    rotatePassphrase,
    rotateRecoveryKey,
  } = useVault();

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
      setProfileMsg('Encrypted profile saved.');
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
      setSecMsg('Vault Passphrase rotated (VMK re-wrapped without re-encrypting records).');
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
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-emerald-300 uppercase">
            System · Privacy & Preferences
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-50">
            Settings & Vault Security
          </h1>
          <p className="mt-0.5 text-sm text-stone-400">
            @{me?.username} · Vault key v{keyVersion} (non-extractable RAM key)
          </p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 px-3.5 py-2 text-xs font-medium text-stone-200 hover:border-stone-500"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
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
            Stored encrypted in NeonDB. Birth date and horizon never appear in plaintext on the server.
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
            <Field label="Base currency">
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
                <option value="metric">Metric (kg / cm / km)</option>
                <option value="imperial">Imperial (lb / in / mi)</option>
              </select>
            </Field>
            <Field label="Life Grid mode">
              <select
                value={gridMode}
                onChange={(e) => setGridMode(e.target.value as GridMode)}
                className="input-base"
              >
                <option value="birthday_52">Birthday 52-week rows</option>
                <option value="iso_calendar">ISO calendar weeks</option>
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
          <h2 className="inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-stone-200 uppercase">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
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

          <div className="border-t border-stone-800 pt-4 text-xs text-stone-400">
            <p className="mb-2">OAuth identity linking (Google / GitHub) is planned for a future milestone.</p>
            <button
              type="button"
              onClick={() => void logoutAll()}
              className="text-rose-300 hover:underline"
            >
              Revoke all sessions & sign out everywhere
            </button>
          </div>
        </div>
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
