import { useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, LogOut, Monitor, Moon, ShieldCheck, Sun } from 'lucide-react';
import {
  getTodayIsoDate,
  parseIsoDate,
  type GridMode,
  type UnitSystem,
} from '@life-tracker/contracts';
import { ConfirmDeleteButton } from '../components/ConfirmDeleteButton';
import { BackupExportPanel } from '../components/BackupExportPanel';
import { CurrencySelect } from '../components/CurrencySelect';
import { PasswordInput } from '../components/PasswordInput';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useVault } from '../context/VaultContext';
import type { ThemePreference } from '../lib/theme';

export function SettingsPage() {
  const { me, logout, logoutAll } = useAuth();
  const { preference, setPreference } = useTheme();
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
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [secMsg, setSecMsg] = useState<string | null>(null);
  const [secError, setSecError] = useState<string | null>(null);
  const [secBusy, setSecBusy] = useState(false);
  const [rotatedRk, setRotatedRk] = useState<string | null>(null);
  const [rkCopied, setRkCopied] = useState(false);

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    if (!profile) return;
    setProfileMsg(null);
    setProfileErr(null);

    const trimmedBirth = birthDate.trim();
    if (trimmedBirth.length > 0) {
      try {
        parseIsoDate(trimmedBirth);
      } catch {
        setProfileErr('Pick a valid birth date.');
        return;
      }
      if (trimmedBirth > getTodayIsoDate()) {
        setProfileErr('Birth date cannot be in the future.');
        return;
      }
    }

    setProfileBusy(true);
    try {
      await updateProfile({
        ...profile,
        displayName: displayName.trim(),
        birthDate: trimmedBirth.length > 0 ? trimmedBirth : null,
        horizonYears: Number(horizonYears),
        baseCurrency: baseCurrency.trim().toUpperCase(),
        units,
        gridMode,
        autoLockMinutes: Number(autoLockMinutes),
      });
      setProfileMsg('Encrypted profile saved.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Failed to save profile');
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
    setSecBusy(true);
    try {
      await rotatePassphrase(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setSecMsg('Vault Passphrase rotated (VMK re-wrapped without re-encrypting records).');
    } catch {
      setSecError('Current passphrase was incorrect.');
    } finally {
      setSecBusy(false);
    }
  }

  async function handleRotateRecovery() {
    setSecMsg(null);
    setSecError(null);
    if (!currentPw) {
      setSecError('Enter your current Vault Passphrase first to rotate Recovery Key.');
      return;
    }
    setSecBusy(true);
    try {
      const next = await rotateRecoveryKey(currentPw);
      setRotatedRk(next);
      setSecMsg('New Recovery Key generated. Save it offline — old key is now invalid.');
    } catch {
      setSecError('Current passphrase was incorrect.');
    } finally {
      setSecBusy(false);
    }
  }

  return (
    <div className="animate-fade-in mx-auto flex max-w-5xl flex-col gap-7 px-4 py-7 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-emerald-300/90 uppercase">
            System · Privacy & Preferences
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-50">
            Settings & Vault Security
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            @{me?.username} · Vault key v{keyVersion} (non-extractable RAM key)
          </p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="btn-secondary"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </header>

      <section className="card-surface flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-xs font-semibold tracking-[0.12em] text-zinc-200 uppercase">
            Appearance
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Stored locally on this device so login and unlock screens match immediately.
          </p>
        </div>
        <div className="segmented-track" role="radiogroup" aria-label="Theme preference">
          {(
            [
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'system', label: 'System', icon: Monitor },
            ] as Array<{ id: ThemePreference; label: string; icon: typeof Moon }>
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={preference === id}
              onClick={() => setPreference(id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition ${
                preference === id
                  ? 'bg-emerald-500/20 font-medium text-emerald-200'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="card-surface space-y-5 p-6"
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3.5">
            <div>
              <h2 className="text-xs font-semibold tracking-[0.12em] text-zinc-200 uppercase">
                Encrypted Profile
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Birth date and horizon stay encrypted before reaching NeonDB.
              </p>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-zinc-400">
              v{me?.profileVersion}
            </span>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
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
                max={getTodayIsoDate()}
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
              <CurrencySelect
                value={baseCurrency}
                onChange={setBaseCurrency}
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

          {profileMsg && (
            <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              {profileMsg}
            </p>
          )}
          {profileErr && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {profileErr}
            </p>
          )}

          <button type="submit" disabled={profileBusy} className="btn-primary">
            {profileBusy ? 'Encrypting & saving…' : 'Save encrypted profile'}
          </button>
        </form>

        <div className="card-surface space-y-5 p-6">
          <div className="border-b border-white/[0.06] pb-3.5">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-zinc-200 uppercase">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              Vault Security
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Re-wrap your vault key with a new passphrase or recovery key without re-encrypting records.
            </p>
          </div>

          <form onSubmit={(e) => void handleRotatePassphrase(e)} className="space-y-3.5">
            <Field label="Current Vault Passphrase">
              <PasswordInput
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Required for passphrase or recovery rotation"
                required
              />
            </Field>
            <Field label="New Vault Passphrase (optional for recovery rotation)">
              <PasswordInput
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="At least 12 characters"
              />
            </Field>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="submit" disabled={secBusy} className="btn-primary">
                <KeyRound className="h-3.5 w-3.5" />
                Rotate Passphrase
              </button>
              <button
                type="button"
                disabled={secBusy}
                onClick={() => void handleRotateRecovery()}
                className="btn-secondary"
              >
                Rotate Recovery Key
              </button>
            </div>
          </form>

          {rotatedRk && (
            <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <p className="text-xs font-medium text-amber-200">
                Save this new Recovery Key offline now:
              </p>
              <div className="surface-inset flex flex-wrap gap-x-1.5 gap-y-1 rounded-lg border border-amber-400/20 p-3 font-mono text-xs text-emerald-300 select-all">
                {rotatedRk.split('-').map((group, idx, arr) => (
                  <span key={`${group}-${idx}`} className="whitespace-nowrap">
                    {group}
                    {idx < arr.length - 1 ? '-' : ''}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(rotatedRk);
                  setRkCopied(true);
                  window.setTimeout(() => setRkCopied(false), 2000);
                }}
                className="btn-secondary px-3 py-1.5 text-xs text-amber-200"
              >
                {rkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {rkCopied ? 'Copied' : 'Copy new key'}
              </button>
            </div>
          )}

          {secMsg && (
            <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              {secMsg}
            </p>
          )}
          {secError && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {secError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4 text-xs text-zinc-400">
            <p>OAuth identity linking (Google / GitHub) is planned for a future milestone.</p>
            <ConfirmDeleteButton
              label="Revoke all sessions"
              ariaLabel="Revoke all sessions and sign out everywhere"
              onConfirm={async () => {
                await logoutAll();
              }}
            />
          </div>
        </div>
      </div>

      <BackupExportPanel />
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
    <label className="block space-y-1.5 text-xs font-medium text-zinc-300">
      <span>{label}</span>
      {children}
    </label>
  );
}
