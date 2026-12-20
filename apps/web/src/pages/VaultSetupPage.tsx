import { useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Download, KeyRound, LogOut, ShieldAlert } from 'lucide-react';
import {
  DEFAULT_USER_PREFERENCES,
  type GridMode,
  type ProfilePayload,
  type UnitSystem,
} from '@life-tracker/contracts';
import { estimatePassphraseStrength, generateRecoveryKey } from '@life-tracker/crypto';
import { useAuth } from '../context/AuthContext';
import { useVault } from '../context/VaultContext';

export function VaultSetupPage() {
  const { me, logout } = useAuth();
  const { setupVault } = useVault();

  const [step, setStep] = useState<1 | 2>(1);
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [displayName, setDisplayName] = useState(me?.username ?? '');
  const [birthDate, setBirthDate] = useState('');
  const [horizonYears, setHorizonYears] = useState<number>(DEFAULT_USER_PREFERENCES.horizonYears);
  const [baseCurrency, setBaseCurrency] = useState<string>(DEFAULT_USER_PREFERENCES.currency);
  const [units, setUnits] = useState<UnitSystem>(DEFAULT_USER_PREFERENCES.units);
  const [gridMode, setGridMode] = useState<GridMode>(DEFAULT_USER_PREFERENCES.gridMode);

  const [recoveryKey] = useState<string>(() => generateRecoveryKey());
  const [copied, setCopied] = useState(false);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [lastFourInput, setLastFourInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = useMemo(() => estimatePassphraseStrength(passphrase), [passphrase]);
  const expectedLastFour = recoveryKey.slice(-4).toUpperCase();

  function handleNextStep(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (passphrase.length < 12) {
      setError('Vault Passphrase must be at least 12 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('Vault Passphrases do not match.');
      return;
    }
    if (displayName.trim().length === 0) {
      setError('Enter a display name (stored encrypted).');
      return;
    }
    if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      setError('Birth date must use YYYY-MM-DD format.');
      return;
    }

    setStep(2);
  }

  async function handleCopyRecoveryKey() {
    await navigator.clipboard.writeText(recoveryKey);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadRecoveryKey() {
    const text = [
      'Life Tracker - Zero-Knowledge Recovery Key',
      `Account: ${me?.username ?? 'unknown'}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      recoveryKey,
      '',
      'Store this offline (password manager or printed copy).',
      'If you lose both your Vault Passphrase and this Recovery Key,',
      'your encrypted life records cannot be recovered.',
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `life-tracker-recovery-key-${me?.username ?? 'vault'}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleFinish(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!savedConfirmed) {
      setError('Confirm that you saved your Recovery Key offline.');
      return;
    }
    if (lastFourInput.trim().toUpperCase() !== expectedLastFour) {
      setError(`Type the last 4 characters (${expectedLastFour}) to confirm.`);
      return;
    }

    const profile: ProfilePayload = {
      displayName: displayName.trim(),
      birthDate: birthDate.trim().length > 0 ? birthDate.trim() : null,
      horizonYears: Math.min(120, Math.max(10, Number(horizonYears) || 85)),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      weekStartDay: DEFAULT_USER_PREFERENCES.weekStartDay,
      gridMode,
      baseCurrency: baseCurrency.trim().toUpperCase() || 'INR',
      units,
      autoLockMinutes: DEFAULT_USER_PREFERENCES.autoLockMinutes,
    };

    setSubmitting(true);
    try {
      await setupVault({ passphrase, recoveryKey, profile });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vault setup failed');
    } finally {
      setSubmitting(false);
    }
  }

  const barColors = [
    'bg-rose-500',
    'bg-orange-400',
    'bg-amber-400',
    'bg-emerald-400',
    'bg-emerald-300',
  ] as const;

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-950 px-5 py-12 text-stone-100">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-medium tracking-[0.18em] text-emerald-300 uppercase">
              Zero-Knowledge Vault Setup · Step {step} of 2
            </span>
            <h1 className="text-2xl font-semibold tracking-tight text-stone-50">
              {step === 1 ? 'Create your encryption vault' : 'Save your Recovery Key'}
            </h1>
            <p className="text-sm text-stone-400">
              {step === 1
                ? 'Encryption runs strictly in your browser. Neither Render nor NeonDB ever sees this passphrase.'
                : 'Your offline backup if you ever forget your Vault Passphrase.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-800 px-3 py-1.5 text-xs text-stone-400 hover:border-stone-600 hover:text-stone-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>

        {step === 1 ? (
          <form
            onSubmit={handleNextStep}
            className="space-y-5 rounded-2xl border border-stone-800 bg-stone-900/60 p-6"
          >
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="vaultPw" className="block text-xs font-medium text-stone-300">
                  Vault Passphrase
                </label>
                <input
                  id="vaultPw"
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="At least 12 characters (4-5 words recommended)"
                  className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none focus:border-emerald-500/70"
                  required
                />
                {passphrase.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <div className="flex gap-1">
                      {[0, 1, 2, 3].map((idx) => (
                        <div
                          key={idx}
                          className={`h-1 flex-1 rounded-full ${
                            idx < strength.score
                              ? barColors[strength.score]
                              : 'bg-stone-800'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-stone-400">
                      Strength: <span className="text-stone-200">{strength.label}</span>
                      {strength.feedback[0] ? ` · ${strength.feedback[0]}` : ''}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="vaultPwConfirm" className="block text-xs font-medium text-stone-300">
                  Confirm Vault Passphrase
                </label>
                <input
                  id="vaultPwConfirm"
                  type="password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Repeat Vault Passphrase"
                  className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none focus:border-emerald-500/70"
                  required
                />
              </div>
            </div>

            <div className="border-t border-stone-800 pt-4">
              <p className="mb-3 text-xs font-medium tracking-wide text-stone-400 uppercase">
                Encrypted Profile Basics
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="displayName" className="block text-xs text-stone-300">
                    Display name
                  </label>
                  <input
                    id="displayName"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-emerald-500/70"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="birthDate" className="block text-xs text-stone-300">
                    Birth date (optional now)
                  </label>
                  <input
                    id="birthDate"
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-emerald-500/70"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="horizonYears" className="block text-xs text-stone-300">
                    Horizon (years)
                  </label>
                  <input
                    id="horizonYears"
                    type="number"
                    min={10}
                    max={120}
                    value={horizonYears}
                    onChange={(e) => setHorizonYears(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-emerald-500/70"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="baseCurrency" className="block text-xs text-stone-300">
                    Base currency
                  </label>
                  <input
                    id="baseCurrency"
                    type="text"
                    maxLength={3}
                    value={baseCurrency}
                    onChange={(e) => setBaseCurrency(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-emerald-500/70"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="units" className="block text-xs text-stone-300">
                    Units
                  </label>
                  <select
                    id="units"
                    value={units}
                    onChange={(e) => setUnits(e.target.value as UnitSystem)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-emerald-500/70"
                  >
                    <option value="metric">Metric (kg / cm / km)</option>
                    <option value="imperial">Imperial (lb / in / mi)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="gridMode" className="block text-xs text-stone-300">
                    Life grid mode
                  </label>
                  <select
                    id="gridMode"
                    value={gridMode}
                    onChange={(e) => setGridMode(e.target.value as GridMode)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 outline-none focus:border-emerald-500/70"
                  >
                    <option value="birthday_52">Birthday 52-week rows</option>
                    <option value="iso_calendar">ISO calendar weeks</option>
                  </select>
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-medium text-stone-950 transition hover:bg-emerald-400"
            >
              Continue to Recovery Key
            </button>
          </form>
        ) : (
          <form
            onSubmit={(e) => void handleFinish(e)}
            className="space-y-5 rounded-2xl border border-stone-800 bg-stone-900/60 p-6"
          >
            <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                This Recovery Key is shown <strong>only once</strong>. Losing both your Vault
                Passphrase and this key makes your encrypted data permanently unrecoverable.
              </p>
            </div>

            <div className="space-y-2">
              <div
                aria-label="Recovery key"
                className="flex flex-wrap gap-x-2 gap-y-1.5 rounded-xl border border-stone-700 bg-stone-950 p-4 font-mono text-sm tracking-wide text-emerald-300 select-all"
              >
                {recoveryKey.split('-').map((group, idx, arr) => (
                  <span key={`${group}-${idx}`} className="whitespace-nowrap">
                    {group}
                    {idx < arr.length - 1 ? '-' : ''}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyRecoveryKey()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-700 px-3 py-2 text-xs font-medium text-stone-200 hover:border-stone-500"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy key'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadRecoveryKey}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-700 px-3 py-2 text-xs font-medium text-stone-200 hover:border-stone-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download .txt
                </button>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-stone-300">
              <input
                type="checkbox"
                checked={savedConfirmed}
                onChange={(e) => setSavedConfirmed(e.target.checked)}
                className="mt-0.5 accent-emerald-500"
              />
              <span>I have stored this Recovery Key safely offline.</span>
            </label>

            <div className="space-y-1.5">
              <label htmlFor="lastFour" className="block text-xs font-medium text-stone-300">
                Type the last 4 characters to verify backup
              </label>
              <input
                id="lastFour"
                type="text"
                maxLength={4}
                value={lastFourInput}
                onChange={(e) => setLastFourInput(e.target.value.toUpperCase())}
                placeholder="XXXX"
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2 font-mono text-sm uppercase tracking-widest text-stone-100 outline-none focus:border-emerald-500/70"
                required
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={submitting}
                className="rounded-lg border border-stone-700 px-4 py-2.5 text-sm text-stone-300 hover:border-stone-500"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-medium text-stone-950 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                <KeyRound className="h-4 w-4" />
                {submitting ? 'Deriving keys & encrypting…' : 'Initialize encrypted vault'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
