import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AccountSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export function AccountSettingsModal({ open, onClose, onNotify }: AccountSettingsModalProps) {
  const { user, updateDisplayName, changePassword, signOutUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordErr, setPasswordErr] = useState<string | null>(null);

  const activeUid = user?.uid ?? null;
  useEffect(() => {
    if (open && user) {
      setDisplayName(user.displayName);
      setProfileMsg(null);
      setProfileErr(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordMsg(null);
      setPasswordErr(null);
    }
    // Only reset modal feedback when opening or switching accounts (not after saving profile/password)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeUid]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

  const hasPasswordSet = user.authProvider === 'password' || user.authProvider === 'both';
  const initials = (user.displayName || user.email || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    if (displayName.trim().length < 2) {
      setProfileErr('Name must be at least 2 characters.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateDisplayName(displayName.trim());
      setProfileMsg('Display name updated.');
      onNotify?.('Account profile updated.');
    } catch (err: unknown) {
      setProfileErr(err instanceof Error ? err.message : 'Failed to update name.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    setPasswordErr(null);
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordErr('New password must be 8+ characters with at least one letter and one number.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordErr('New passwords do not match.');
      return;
    }
    if (hasPasswordSet && !currentPassword) {
      setPasswordErr('Please enter your current password.');
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword({
        currentPassword: hasPasswordSet ? currentPassword : undefined,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordMsg(hasPasswordSet ? 'Password updated securely.' : 'Password added to your account.');
      onNotify?.('Account password updated.');
    } catch (err: unknown) {
      setPasswordErr(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    onClose();
    onNotify?.('Signed out cleanly.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-settings-title"
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F1623] border border-[#DCE3EC] dark:border-[#222D40] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5ECF4] dark:border-[#1E2738]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#EEF6EA] dark:bg-[#172B1A] border border-[#C6E4B7] dark:border-[#2C5632] flex items-center justify-center text-xs font-bold text-[#2E7D10] dark:text-[#80FF3B]">
              {initials}
            </div>
            <div className="min-w-0">
              <h2
                id="account-settings-title"
                className="text-sm font-bold text-slate-950 dark:text-white truncate"
              >
                {user.displayName}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#192334] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[78dvh] overflow-y-auto">
          {/* Account Verification Status */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F4FAF1] dark:bg-[#122215] border border-[#CFE9C3] dark:border-[#244329] text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-[#2E7D10] dark:text-[#80FF3B]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Account Verified & Synced</span>
            </span>
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {user.authProvider === 'both'
                ? 'Email + Google'
                : user.authProvider === 'google'
                  ? 'Google'
                  : 'Email & Password'}
            </span>
          </div>

          {/* Profile Name Form */}
          <form onSubmit={handleSaveName} className="space-y-2.5">
            <label
              htmlFor="settings-display-name"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              <UserIcon className="w-3.5 h-3.5 text-slate-400" />
              <span>Display Name</span>
            </label>
            <div className="flex gap-2">
              <input
                id="settings-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131C2B] border border-[#D8E1EC] dark:border-[#243146] text-xs sm:text-sm text-slate-950 dark:text-white focus:outline-none focus:border-[#3F9E14]"
              />
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer shrink-0"
              >
                {savingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save</span>
              </button>
            </div>
            {profileMsg && (
              <p className="inline-flex items-center gap-1 text-[11px] text-[#2E7D10] dark:text-[#80FF3B]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{profileMsg}</span>
              </p>
            )}
            {profileErr && (
              <p className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{profileErr}</span>
              </p>
            )}
          </form>

          {/* Change / Set Password Form */}
          <form
            onSubmit={handleSavePassword}
            className="space-y-2.5 pt-4 border-t border-[#E5ECF4] dark:border-[#1E2738]"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <KeyRound className="w-3.5 h-3.5 text-slate-400" />
              <span>{hasPasswordSet ? 'Change Password' : 'Add Password Login'}</span>
            </div>

            {hasPasswordSet && (
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131C2B] border border-[#D8E1EC] dark:border-[#243146] text-xs sm:text-sm text-slate-950 dark:text-white focus:outline-none focus:border-[#3F9E14]"
              />
            )}
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (8+ chars, letter & number)"
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131C2B] border border-[#D8E1EC] dark:border-[#243146] text-xs sm:text-sm text-slate-950 dark:text-white focus:outline-none focus:border-[#3F9E14]"
            />
            <input
              type="password"
              autoComplete="new-password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Confirm new password"
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131C2B] border border-[#D8E1EC] dark:border-[#243146] text-xs sm:text-sm text-slate-950 dark:text-white focus:outline-none focus:border-[#3F9E14]"
            />

            {passwordMsg && (
              <p className="inline-flex items-center gap-1 text-[11px] text-[#2E7D10] dark:text-[#80FF3B]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{passwordMsg}</span>
              </p>
            )}
            {passwordErr && (
              <p className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{passwordErr}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={savingPassword}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-[#D8E1EC] dark:border-[#243146] bg-[#F8FAFC] dark:bg-[#141D2C] hover:bg-slate-100 dark:hover:bg-[#1B2639] text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-60"
            >
              {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{hasPasswordSet ? 'Update Password' : 'Save Password'}</span>
            </button>
          </form>

          {/* Sign Out */}
          <div className="pt-3 border-t border-[#E5ECF4] dark:border-[#1E2738]">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 text-xs font-semibold text-red-700 dark:text-red-300 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
