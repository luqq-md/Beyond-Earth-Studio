import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { AuthApiError, authClient, type AuthUser } from '../services/authClient';

export type { AuthUser };

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signUpWithEmail: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<AuthUser>;
  signInWithEmail: (params: { email: string; password: string }) => Promise<AuthUser>;
  signInWithGoogle: () => Promise<AuthUser | null>;
  updateDisplayName: (displayName: string) => Promise<AuthUser>;
  changePassword: (params: { currentPassword?: string; newPassword: string }) => Promise<void>;
  signOutUser: () => Promise<void>;
  getToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  authError: null,
  clearAuthError: () => {},
  signUpWithEmail: async () => {
    throw new Error('AuthProvider not mounted.');
  },
  signInWithEmail: async () => {
    throw new Error('AuthProvider not mounted.');
  },
  signInWithGoogle: async () => null,
  updateDisplayName: async () => {
    throw new Error('AuthProvider not mounted.');
  },
  changePassword: async () => {},
  signOutUser: async () => {},
  getToken: async () => null,
});

function mapFirebaseUser(fbUser: FirebaseUser): AuthUser {
  return {
    uid: fbUser.uid,
    email: fbUser.email || `${fbUser.uid}@student.local`,
    displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Student',
    authProvider: 'google',
    photoURL: fbUser.photoURL,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [serverUser, setServerUser] = useState<AuthUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [serverChecked, setServerChecked] = useState(false);
  const [firebaseChecked, setFirebaseChecked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Held strictly in JS/React memory (never localStorage/sessionStorage)
  const sessionTokenRef = useRef<string | null>(null);

  // 1. Restore server-backed Email/Password session from HttpOnly cookie on mount
  useEffect(() => {
    let active = true;
    authClient
      .getMe(sessionTokenRef.current)
      .then((res) => {
        if (!active) return;
        setServerUser(res.user ?? null);
      })
      .catch(() => {
        if (!active) return;
        setServerUser(null);
      })
      .finally(() => {
        if (active) setServerChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // 2. Listen to Firebase Google Sign-In state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseChecked(true);
    });
    return () => unsub();
  }, []);

  const user: AuthUser | null = serverUser ?? (firebaseUser ? mapFirebaseUser(firebaseUser) : null);
  const loading = !serverChecked || !firebaseChecked;

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signUpWithEmail = useCallback(
    async (params: { displayName: string; email: string; password: string }) => {
      setAuthError(null);
      try {
        const res = await authClient.signup(params);
        sessionTokenRef.current = res.sessionToken || null;
        setServerUser(res.user);
        return res.user;
      } catch (err: unknown) {
        const msg =
          err instanceof AuthApiError || err instanceof Error
            ? err.message
            : 'Unable to create your account.';
        setAuthError(msg);
        throw err;
      }
    },
    [],
  );

  const signInWithEmail = useCallback(
    async (params: { email: string; password: string }) => {
      setAuthError(null);
      try {
        const res = await authClient.login(params);
        sessionTokenRef.current = res.sessionToken || null;
        setServerUser(res.user);
        return res.user;
      } catch (err: unknown) {
        const msg =
          err instanceof AuthApiError || err instanceof Error
            ? err.message
            : 'Unable to log in.';
        setAuthError(msg);
        throw err;
      }
    },
    [],
  );

  const signInWithGoogle = useCallback(async (): Promise<AuthUser | null> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      setFirebaseUser(cred.user);
      return mapFirebaseUser(cred.user);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or blocked.';
      setAuthError(msg);
      return null;
    }
  }, []);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (sessionTokenRef.current) {
      return sessionTokenRef.current;
    }
    if (serverUser) {
      // Authenticated via HttpOnly session cookie (survives full page reloads)
      return 'cookie-session';
    }
    if (auth.currentUser) {
      try {
        return await auth.currentUser.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  }, [serverUser]);

  const updateDisplayName = useCallback(
    async (displayName: string): Promise<AuthUser> => {
      setAuthError(null);
      const token = await getToken();
      const bearer = token && token !== 'cookie-session' ? token : null;
      const res = await authClient.updateProfile({ displayName }, bearer);
      setServerUser(res.user);
      return res.user;
    },
    [getToken],
  );

  const changePassword = useCallback(
    async (params: { currentPassword?: string; newPassword: string }): Promise<void> => {
      setAuthError(null);
      const token = await getToken();
      const bearer = token && token !== 'cookie-session' ? token : null;
      await authClient.changePassword(params, bearer);
      if (serverUser && serverUser.authProvider === 'google') {
        setServerUser({ ...serverUser, authProvider: 'both' });
      }
    },
    [getToken, serverUser],
  );

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    const token = sessionTokenRef.current;
    sessionTokenRef.current = null;
    try {
      await authClient.logout(token);
    } catch {
      // ignore network error on logout
    }
    setServerUser(null);
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
    }
    setFirebaseUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        clearAuthError,
        signUpWithEmail,
        signInWithEmail,
        signInWithGoogle,
        updateDisplayName,
        changePassword,
        signOutUser,
        getToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
