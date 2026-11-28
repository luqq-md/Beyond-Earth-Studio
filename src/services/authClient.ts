export type AuthProviderKind = 'password' | 'google' | 'both';

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  authProvider: AuthProviderKind;
  photoURL?: string | null;
  createdAt?: string;
}

export interface AuthResponsePayload {
  user: AuthUser;
  sessionToken?: string;
}

export class AuthApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function authRequest<T>(
  url: string,
  options: RequestInit = {},
  bearerToken?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    throw new AuthApiError(
      data.error || `Authentication request failed (${res.status}).`,
      res.status,
      data.code,
    );
  }
  return data as T;
}

export const authClient = {
  getMe(bearerToken?: string | null): Promise<{ user: AuthUser | null }> {
    return authRequest<{ user: AuthUser | null }>('/api/auth/me', { method: 'GET' }, bearerToken);
  },

  signup(payload: {
    displayName: string;
    email: string;
    password: string;
  }): Promise<AuthResponsePayload> {
    return authRequest<AuthResponsePayload>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }): Promise<AuthResponsePayload> {
    return authRequest<AuthResponsePayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(bearerToken?: string | null): Promise<{ ok: boolean }> {
    return authRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, bearerToken);
  },

  updateProfile(
    payload: { displayName: string },
    bearerToken?: string | null,
  ): Promise<{ user: AuthUser }> {
    return authRequest<{ user: AuthUser }>(
      '/api/auth/profile',
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      bearerToken,
    );
  },

  changePassword(
    payload: { currentPassword?: string; newPassword: string },
    bearerToken?: string | null,
  ): Promise<{ ok: boolean }> {
    return authRequest<{ ok: boolean }>(
      '/api/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      bearerToken,
    );
  },
};
