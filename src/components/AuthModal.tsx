import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth, type AuthUser } from '../context/AuthContext';
import { AuthApiError } from '../services/authClient';

export type AuthModalMode = 'login' | 'signup';

interface AuthPortalProps {
  mode: AuthModalMode;
  variant?: 'modal' | 'page';
  open?: boolean;
  onModeChange?: (mode: AuthModalMode) => void;
  onSuccess?: (user: AuthUser) => void;
  onClose?: () => void;
  onContinueGuest?: () => void;
  onBackHome?: () => void;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.86z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.61H1.28a12 12 0 0 0 0 10.78l4-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.09C6.23 6.86 8.88 4.75 12 4.75z"
      />
    </svg>
  );
}

export function AuthPortal({
  mode: initialMode,
  variant = 'modal',
  open = true,
  onModeChange,
  onSuccess,
  onClose,
  onContinueGuest,
  onBackHome,
}: AuthPortalProps) {
  const { signUpWithEmail, signInWithEmail, signInWithGoogle, clearAuthError } = useAuth();
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestLoginSwitch, setSuggestLoginSwitch] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg(null);
    setSuggestLoginSwitch(false);
  }, [initialMode, open]);

  useEffect(() => {
    if (variant !== 'modal' || !open || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, open, onClose]);

  if (variant === 'modal' && !open) return null;

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setErrorMsg(null);
    setSuggestLoginSwitch(false);
    clearAuthError();
    onModeChange?.(next);
  };

  const hasMinLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuggestLoginSwitch(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (mode === 'signup') {
      if (displayName.trim().length < 2) {
        setErrorMsg('Please enter your full name (at least 2 characters).');
        return;
      }
      if (!hasMinLen || !hasLetter || !hasNumber) {
        setErrorMsg('Password must be at least 8 characters with at least one letter and one number.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please re-enter your password.');
        return;
      }
    } else if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      const authenticatedUser =
        mode === 'signup'
          ? await signUpWithEmail({
              displayName: displayName.trim(),
              email: trimmedEmail,
              password,
            })
          : await signInWithEmail({
              email: trimmedEmail,
              password,
            });
      onSuccess?.(authenticatedUser);
      onClose?.();
    } catch (err: unknown) {
      if (err instanceof AuthApiError) {
        setErrorMsg(err.message);
        if (err.code === 'EMAIL_EXISTS') {
          setSuggestLoginSwitch(true);
        }
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Authentication failed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleClick = async () => {
    setErrorMsg(null);
    setSuggestLoginSwitch(false);
    setGoogleBusy(true);
    try {
      const signedIn = await signInWithGoogle();
      if (signedIn) {
        onSuccess?.(signedIn);
        onClose?.();
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const card = (
    <div
      role={variant === 'modal' ? 'dialog' : undefined}
      aria-modal={variant === 'modal' ? true : undefined}
      aria-labelledby="be-auth-heading"
      className="relative w-full max-w-[440px] rounded-2xl bg-white dark:bg-[#0F1623] border border-[#DCE3EC] dark:border-[#222D40] shadow-2xl overflow-hidden"
    >
      {/* Top Accent Bar */}
      <div className="h-1 w-full bg-gradient-to-r from-[#3F9E14] via-[#68D32D] to-[#3F9E14]" />

      {variant === 'modal' && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication window"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#192334] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className="p-6 sm:p-7 space-y-5">
        {/* Brand & Heading */}
        <div className="space-y-1.5 pr-6">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E7D10] dark:text-[#80FF3B]">
            <ShieldCheck className="w-4 h-4" />
            <span>Beyond Earth Study Account</span>
          </div>
          <h1
            id="be-auth-heading"
            className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
          >
            {mode === 'signup' ? 'Create your student account' : 'Welcome back'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {mode === 'signup'
              ? 'Save your notes, quizzes, study plans, and exam progress securely across sessions.'
              : 'Log in to access your synced notes, quizzes, and study history.'}
          </p>
        </div>

        {/* Clean 2-Tab Switcher */}
        <div
          role="tablist"
          aria-label="Account authentication mode"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EEF2F7] dark:bg-[#141D2C] border border-[#E2E8F2] dark:border-[#202B3D]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-[#1E2A3D] text-slate-950 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === 'signup'
                ? 'bg-white dark:bg-[#1E2A3D] text-slate-950 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            Sign Up
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl px-3.5 py-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium leading-snug">{errorMsg}</p>
              {suggestLoginSwitch && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="underline font-semibold text-red-800 dark:text-red-200 hover:opacity-80 cursor-pointer"
                >
                  Switch to Log In with this email
                </button>
              )}
            </div>
          </div>
        )}

        {/* Email & Password Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {mode === 'signup' && (
            <div className="space-y-1">
              <label
                htmlFor="auth-display-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#131C2B] border border-[#D8E1EC] dark:border-[#243146] text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#3F9E14] dark:focus:border-[#80FF3B] focus:bg-white dark:focus:bg-[#101826] transition-colors"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="auth-email"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@school.edu"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#131C2B] border border-[#D8E1EC] dark:border-[#243146] text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#3F9E14] dark:focus:border-[#80FF3B] focus:bg-white dark:focus:bg-[#101826] transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Create a strong password' : 'Enter your password'}
                className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#131C2B] border border-[#D8E1EC] dark:border-[#243146] text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#3F9E14] dark:focus:border-[#80FF3B] focus:bg-white dark:focus:bg-[#101826] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {mode === 'signup' && (
              <div className="grid grid-cols-3 gap-1.5 pt-1 text-[11px]">
                {[
                  { ok: hasMinLen, label: '8+ chars' },
                  { ok: hasLetter, label: '1 letter' },
                  { ok: hasNumber, label: '1 number' },
                ].map((rule) => (
                  <div
                    key={rule.label}
                    className={`inline-flex items-center gap-1 font-medium ${
                      rule.ok
                        ? 'text-[#2E7D10] dark:text-[#80FF3B]'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    <Check className="w-3 h-3 shrink-0" />
                    <span>{rule.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {mode === 'signup' && (
            <div className="space-y-1">
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-confirm-password"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#131C2B] border border-[#D8E1EC] dark:border-[#243146] text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#3F9E14] dark:focus:border-[#80FF3B] focus:bg-white dark:focus:bg-[#101826] transition-colors"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || googleBusy}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#3F9E14] hover:bg-[#348710] disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
          >
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{mode === 'signup' ? 'Creating Account…' : 'Logging In…'}</span>
              </>
            ) : (
              <>
                <span>{mode === 'signup' ? 'Create Account' : 'Log In'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative flex items-center py-0.5">
          <div className="flex-1 border-t border-[#E2E8F2] dark:border-[#202B3D]" />
          <span className="px-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            or
          </span>
          <div className="flex-1 border-t border-[#E2E8F2] dark:border-[#202B3D]" />
        </div>

        {/* Official Google Sign-In */}
        <button
          type="button"
          disabled={busy || googleBusy}
          onClick={() => void handleGoogleClick()}
          className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-white dark:bg-[#141D2C] hover:bg-slate-50 dark:hover:bg-[#1B2639] border border-[#D8E1EC] dark:border-[#253247] text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer disabled:opacity-60"
        >
          {googleBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleMark />}
          <span>Continue with Google</span>
        </button>

        {/* Helpful Footer Links */}
        <div className="pt-1 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
          {mode === 'login' ? (
            <p>
              No account yet?{' '}
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="font-semibold text-[#2E7D10] dark:text-[#80FF3B] hover:underline cursor-pointer"
              >
                Sign up first
              </button>
            </p>
          ) : (
            <p>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-[#2E7D10] dark:text-[#80FF3B] hover:underline cursor-pointer"
              >
                Log in here
              </button>
            </p>
          )}

          {onContinueGuest && (
            <button
              type="button"
              onClick={onContinueGuest}
              className="block mx-auto text-[11.5px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 underline underline-offset-2 cursor-pointer"
            >
              Continue as guest (saved on this device only)
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (variant === 'page') {
    return (
      <div className="min-h-dvh w-full bg-[#F6F8FB] dark:bg-[#090D12] text-slate-900 dark:text-slate-100 flex flex-col">
        <header className="w-full px-4 sm:px-8 h-14 flex items-center justify-between border-b border-[#DCE3EC] dark:border-[#1E2738] bg-white/90 dark:bg-[#0D131D]/90 backdrop-blur-md">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Beyond Earth Study</span>
          </button>
          <span className="text-xs text-slate-400 hidden sm:inline">
            Encrypted password & session protection
          </span>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">{card}</main>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      {card}
    </div>
  );
}
