import { useState, type FormEvent } from 'react';
import { KeyRound, LockOpen, LogOut } from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput';
import { ThemeToggle } from '../components/ThemeToggle';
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
    <div className="bg-app-backdrop relative flex min-h-screen items-center justify-center px-5 py-12 text-zinc-100">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="animate-modal-in w-full max-w-md space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/20 to-amber-600/10 text-amber-300 ring-1 ring-amber-400/30">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Vault locked
          </h1>
          <p className="text-sm text-zinc-400">
            Signed in as <span className="text-zinc-200">@{me?.username}</span>. Enter your
            Vault Passphrase to decrypt keys in RAM.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="card-surface space-y-4 p-6"
        >
          {mode === 'passphrase' ? (
            <div className="space-y-1.5">
              <label htmlFor="unlockPw" className="block text-xs font-medium text-zinc-300">
                Vault Passphrase
              </label>
              <PasswordInput
                id="unlockPw"
                autoFocus
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter your Vault Passphrase"
                inputClassName="input-base py-2.5"
                required
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="recoveryInput" className="block text-xs font-medium text-zinc-300">
                  Recovery Key
                </label>
                <textarea
                  id="recoveryInput"
                  rows={3}
                  value={recoveryKey}
                  onChange={(e) => setRecoveryKey(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-..."
                  className="input-base font-mono text-xs"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="newPassphrase" className="block text-xs font-medium text-zinc-300">
                  New Vault Passphrase
                </label>
                <PasswordInput
                  id="newPassphrase"
                  value={newPassphrase}
                  onChange={(e) => setNewPassphrase(e.target.value)}
                  placeholder="At least 12 characters"
                  inputClassName="input-base py-2.5"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="confirmNewPw" className="block text-xs font-medium text-zinc-300">
                  Confirm new Vault Passphrase
                </label>
                <PasswordInput
                  id="confirmNewPw"
                  value={confirmNew}
                  onChange={(e) => setConfirmNew(e.target.value)}
                  placeholder="Repeat new Vault Passphrase"
                  inputClassName="input-base py-2.5"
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

          <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
            <LockOpen className="h-4 w-4" />
            {submitting
              ? 'Deriving key in browser…'
              : mode === 'passphrase'
                ? 'Unlock vault'
                : 'Recover & set new passphrase'}
          </button>

          <div className="flex items-center justify-between border-t border-white/[0.07] pt-4 text-xs">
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
              className="inline-flex items-center gap-1 text-zinc-400 transition hover:text-zinc-200"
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
