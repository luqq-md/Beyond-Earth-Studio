import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'be_study_session';
export const SESSION_TOKEN_PREFIX = 'bes_';
export const SESSION_TTL_DAYS = 14;
export const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

export type AuthProviderKind = 'password' | 'google' | 'both';

export interface PublicAuthUser {
  uid: string;
  email: string;
  displayName: string;
  authProvider: AuthProviderKind;
  createdAt?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export function validateDisplayName(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (cleaned.length < 2) {
    return { ok: false, error: 'Please enter your name (at least 2 characters).' };
  }
  if (cleaned.length > 80) {
    return { ok: false, error: 'Name must be 80 characters or fewer.' };
  }
  return { ok: true, value: cleaned };
}

export function validateEmailAddress(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const normalized = normalizeEmail(raw);
  if (!normalized || normalized.length > 254 || !EMAIL_RE.test(normalized)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true, value: normalized };
}

export function validatePasswordStrength(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Please enter a password.' };
  }
  if (raw.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  if (raw.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }
  if (!/[A-Za-z]/.test(raw) || !/\d/.test(raw)) {
    return {
      ok: false,
      error: 'Password must include at least one letter and one number.',
    };
  }
  return { ok: true, value: raw };
}

export function validateSignupInput(payload: {
  displayName?: unknown;
  email?: unknown;
  password?: unknown;
}):
  | { ok: true; data: { displayName: string; email: string; password: string } }
  | { ok: false; error: string } {
  const nameRes = validateDisplayName(payload.displayName);
  if (!nameRes.ok) return nameRes;
  const emailRes = validateEmailAddress(payload.email);
  if (!emailRes.ok) return emailRes;
  const passRes = validatePasswordStrength(payload.password);
  if (!passRes.ok) return passRes;

  return {
    ok: true,
    data: {
      displayName: nameRes.value,
      email: emailRes.value,
      password: passRes.value,
    },
  };
}

export function validateLoginInput(payload: {
  email?: unknown;
  password?: unknown;
}):
  | { ok: true; data: { email: string; password: string } }
  | { ok: false; error: string } {
  const emailRes = validateEmailAddress(payload.email);
  if (!emailRes.ok) return emailRes;
  if (typeof payload.password !== 'string' || payload.password.length === 0 || payload.password.length > 128) {
    return { ok: false, error: 'Please enter your password.' };
  }
  return {
    ok: true,
    data: {
      email: emailRes.value,
      password: payload.password,
    },
  };
}

/**
 * Hashes a user password using Node.js scrypt with a unique 16-byte random salt.
 * Output format: `scrypt$<saltHex>$<derivedKeyHex>`
 */
export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derived) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`scrypt$${salt}$${derived.toString('hex')}`);
    });
  });
}

/**
 * Verifies a plaintext password against a stored `scrypt$<salt>$<hash>` string
 * using constant-time comparison (`crypto.timingSafeEqual`).
 */
export function verifyPassword(
  password: string,
  storedHash: string | null | undefined,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (!password || !storedHash || typeof storedHash !== 'string') {
      resolve(false);
      return;
    }
    const parts = storedHash.split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      resolve(false);
      return;
    }
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex || expectedHex.length % 2 !== 0) {
      resolve(false);
      return;
    }
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derived) => {
      if (err) {
        resolve(false);
        return;
      }
      try {
        const expectedBuf = Buffer.from(expectedHex, 'hex');
        if (expectedBuf.length !== derived.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(expectedBuf, derived));
      } catch {
        resolve(false);
      }
    });
  });
}

/**
 * Generates a cryptographically strong opaque session token and its SHA-256 storage hash.
 * Only `tokenHash` is persisted in the database; `rawToken` is handed exclusively to the client.
 */
export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = `${SESSION_TOKEN_PREFIX}${crypto.randomBytes(32).toString('hex')}`;
  return {
    rawToken,
    tokenHash: hashSessionToken(rawToken),
  };
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function isAppSessionToken(token: string): boolean {
  return token.startsWith(SESSION_TOKEN_PREFIX) && token.length >= SESSION_TOKEN_PREFIX.length + 32;
}

/**
 * Zero-dependency cookie header parser.
 */
export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      map[key] = decodeURIComponent(val);
    } catch {
      map[key] = val;
    }
  }
  return map;
}

/**
 * Builds an HttpOnly Set-Cookie header compatible with both HTTPS/iframe previews
 * (`SameSite=None; Secure; Partitioned`) and local HTTP dev (`SameSite=Lax`).
 */
export function buildSessionCookie(rawToken: string, isSecure: boolean): string {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const base = `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; Max-Age=${maxAge}`;
  return isSecure ? `${base}; SameSite=None; Secure; Partitioned` : `${base}; SameSite=Lax`;
}

export function buildClearSessionCookie(isSecure: boolean): string {
  const base = `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`;
  return isSecure ? `${base}; SameSite=None; Secure; Partitioned` : `${base}; SameSite=Lax`;
}

/**
 * Verifies same-origin or explicit XHR intent on cookie-authenticated state-changing requests
 * to defend against cross-site request forgery (CSRF).
 */
export function isSafeCookieMutationRequest(params: {
  method: string;
  origin?: string;
  host?: string;
  forwardedHost?: string;
  requestedWith?: string;
}): boolean {
  const method = (params.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  if ((params.requestedWith || '').toLowerCase() === 'xmlhttprequest') {
    return true;
  }
  const expectedHost = (params.forwardedHost || params.host || '').split(',')[0].trim().toLowerCase();
  if (!expectedHost || !params.origin) {
    return false;
  }
  try {
    const originHost = new URL(params.origin).host.toLowerCase();
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

/**
 * Lightweight in-memory sliding-window rate limiter to protect login and signup endpoints
 * against credential-stuffing and brute-force attacks.
 */
export function createAuthRateLimiter(maxAttempts = 12, windowMs = 15 * 60 * 1000) {
  const buckets = new Map<string, number[]>();

  const prune = (key: string, now: number): number[] => {
    const timestamps = buckets.get(key) || [];
    const active = timestamps.filter((t) => now - t < windowMs);
    if (active.length > 0) {
      buckets.set(key, active);
    } else {
      buckets.delete(key);
    }
    return active;
  };

  return {
    isBlocked(key: string, now = Date.now()): boolean {
      return prune(key, now).length >= maxAttempts;
    },
    recordFailure(key: string, now = Date.now()): void {
      const active = prune(key, now);
      active.push(now);
      buckets.set(key, active);
    },
    reset(key: string): void {
      buckets.delete(key);
    },
  };
}
