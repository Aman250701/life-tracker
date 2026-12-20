import { useState, type FormEvent } from 'react';
import { KeyRound, LockOpen, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useVault } from '../context/VaultContext';

export function VaultUnlockPage() {
  const { me, logout } = useAuth();
  const { unlockWithPassphrase, unlockWithRecoveryKey } = useVault();

  const [mode, setMode] = useState<'passphrase' | 'recovery'>('passphrase');
  const [passphrase, setPassphrase] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [newPassphrase, setNewPassphrase] = useState('');
  const [confirmNew, setConfirmNew] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'passphrase') {
        await unlockWithPassphrase(passphrase);
      } else {
        if (newPassphrase.length < 12) {
          throw new Error('New Vault Passphrase must be at least 12 characters.');
        }
        if (newPassphrase !== confirmNew) {
          throw new Error('New Vault Passphrases do not match.');
        }
        await unlockWithRecoveryKey(recoveryKey, newPassphrase);
      }
    } catch (err) {
      if (mode === 'passphrase') {
        setError('Incorrect Vault Passphrase or corrupted vault envelope.');
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Invalid Recovery Key. Check the formatting and try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-950 px-5 py-12 text-stone-100">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-stone-800 bg-stone-900 text-amber-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-50">
            Vault locked
          </h1>
          <p className="text-sm text-stone-400">
            Signed in as <span className="text-stone-200">@{me?.username}</span>. Enter your
            Vault Passphrase to decrypt keys in RAM.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 rounded-2xl border border-stone-800 bg-stone-900/60 p-6"
        >
          {mode === 'passphrase' ? (
            <div className="space-y-1.5">
              <label htmlFor="unlockPw" className="block text-xs font-medium text-stone-300">
                Vault Passphrase
              </label>
              <input
                id="unlockPw"
                type="password"
                autoFocus
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter your Vault Passphrase"
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2.5 text-sm text-stone-100 placeholder-stone-500 outline-none focus:border-emerald-500/70"
                required
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="recoveryInput" className="block text-xs font-medium text-stone-300">
                  Recovery Key
                </label>
                <textarea
                  id="recoveryInput"
                  rows={3}
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-..."
                  className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2 font-mono text-xs text-stone-100 placeholder-stone-500 outline-none focus:border-emerald-500/70"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="newPassphrase" className="block text-xs font-medium text-stone-300">
                  New Vault Passphrase
                </label>
                <input
                  id="newPassphrase"
                  type="password"
                  value={newPassphrase}
                  onChange={(e) => setNewPassphrase(e.target.value)}
                  placeholder="At least 12 characters"
                  className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2.5 text-sm text-stone-100 outline-none focus:border-emerald-500/70"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="confirmNewPw" className="block text-xs font-medium text-stone-300">
                  Confirm new Vault Passphrase
                </label>
                <input
                  id="confirmNewPw"
                  type="password"
                  value={confirmNew}
                  onChange={(e) => setConfirmNew(e.target.value)}
                  placeholder="Repeat new Vault Passphrase"
                  className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3.5 py-2.5 text-sm text-stone-100 outline-none focus:border-emerald-500/70"
                  required
                />
              </div>
            </div>
          )}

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
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-medium text-stone-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            <LockOpen className="h-4 w-4" />
            {submitting
              ? 'Deriving key in browser…'
              : mode === 'passphrase'
                ? 'Unlock vault'
                : 'Recover & set new passphrase'}
          </button>

          <div className="flex items-center justify-between border-t border-stone-800 pt-4 text-xs">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode((prev) => (prev === 'passphrase' ? 'recovery' : 'passphrase'));
              }}
              className="text-emerald-300 hover:underline"
            >
              {mode === 'passphrase' ? 'Forgot passphrase? Use Recovery Key' : 'Back to passphrase'}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1 text-stone-400 hover:text-stone-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
