import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { signupPasswordSchema, usernameSchema } from '@life-tracker/contracts';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';
import { ThemeToggle } from '../components/ThemeToggle';

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { login, signup } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignup = mode === 'signup';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const parsedUsername = usernameSchema.safeParse(username);
    if (!parsedUsername.success) {
      setError(parsedUsername.error.issues[0]?.message ?? 'Invalid username');
      return;
    }

    if (isSignup) {
      const parsedPassword = signupPasswordSchema.safeParse(password);
      if (!parsedPassword.success) {
        setError(parsedPassword.error.issues[0]?.message ?? 'Weak password');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (password.length === 0) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      if (isSignup) {
        await signup(parsedUsername.data, password);
      } else {
        await login(parsedUsername.data, password);
      }
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach the server. If it was asleep, wait a few seconds and retry.');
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
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/20 to-emerald-600/10 text-emerald-300 ring-1 ring-emerald-400/30">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            {isSignup ? 'Create your Life Tracker account' : 'Sign in to Life Tracker'}
          </h1>
          <p className="text-sm text-zinc-400">
            {isSignup
              ? 'Your login password is separate from your zero-knowledge Vault Passphrase.'
              : 'Zero-knowledge personal Life Operating System.'}
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="card-surface space-y-4 p-6"
        >
          <div className="space-y-1.5">
            <label htmlFor="username" className="block text-xs font-medium text-zinc-300">
              Username
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. aman"
              className="input-base py-2.5"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-xs font-medium text-zinc-300">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignup ? 'At least 10 characters' : 'Your account password'}
                className="input-base py-2.5 pr-10"
                required
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-2.5 flex items-center text-zinc-400 transition hover:text-zinc-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {isSignup && (
            <div className="space-y-1.5">
              <label
                htmlFor="confirmPassword"
                className="block text-xs font-medium text-zinc-300"
              >
                Confirm password
              </label>
              <input
                id="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat account password"
                className="input-base py-2.5"
                required
              />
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
            <Lock className="h-4 w-4" />
            {submitting
              ? isSignup
                ? 'Creating account…'
                : 'Signing in…'
              : isSignup
                ? 'Create account'
                : 'Sign in'}
          </button>

          <div className="border-t border-white/[0.07] pt-4 text-center text-xs text-zinc-400">
            {isSignup ? (
              <>
                Already have an account?{' '}
                <Link to="/login" className="font-medium text-emerald-300 hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New here?{' '}
                <Link to="/signup" className="font-medium text-emerald-300 hover:underline">
                  Create an account
                </Link>
              </>
            )}
          </div>
        </form>

        <p className="text-center text-xs text-zinc-500">
          OAuth sign-in (Google / GitHub) is planned for a future milestone and will link to this
          same account.
        </p>
      </div>
    </div>
  );
}
