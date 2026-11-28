import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { resolveValidSession } from '../db/authStore.ts';
import {
  hashSessionToken,
  isAppSessionToken,
  isSafeCookieMutationRequest,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  type AuthProviderKind,
} from '../server/authHelpers.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  name: string;
  authProvider: AuthProviderKind;
  sessionTokenHash?: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * Resolves the authenticated user from either:
 * 1) In-memory Bearer session token (`Authorization: Bearer bes_...`)
 * 2) HttpOnly session cookie (`be_study_session`) with same-origin CSRF verification on mutations
 * 3) Firebase Google Sign-In ID token (`Authorization: Bearer <firebase-jwt>`)
 */
export async function resolveRequestUser(
  req: Request,
): Promise<{ user: AuthenticatedUser | null; csrfRejected?: boolean }> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      if (isAppSessionToken(token)) {
        const tokenHash = hashSessionToken(token);
        const sessionUser = await resolveValidSession(tokenHash);
        if (sessionUser) {
          return {
            user: {
              uid: sessionUser.uid,
              email: sessionUser.email,
              name: sessionUser.displayName,
              authProvider: sessionUser.authProvider,
              sessionTokenHash: tokenHash,
            },
          };
        }
        return { user: null };
      }

      // Firebase Google ID Token
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        const email = decoded.email || `${decoded.uid}@student.local`;
        const name = decoded.name || email.split('@')[0] || 'Student';
        return {
          user: {
            uid: decoded.uid,
            email,
            name,
            authProvider: 'google',
          },
        };
      } catch {
        return { user: null };
      }
    }
  }

  // Fallback: HttpOnly session cookie (persists across full page refreshes)
  const cookies = parseCookieHeader(req.headers.cookie);
  const rawCookieToken = cookies[SESSION_COOKIE_NAME];
  if (rawCookieToken && isAppSessionToken(rawCookieToken)) {
    const safeOrigin = isSafeCookieMutationRequest({
      method: req.method,
      origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      host: typeof req.headers.host === 'string' ? req.headers.host : undefined,
      forwardedHost:
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : undefined,
      requestedWith:
        typeof req.headers['x-requested-with'] === 'string'
          ? req.headers['x-requested-with']
          : undefined,
    });
    if (!safeOrigin) {
      return { user: null, csrfRejected: true };
    }

    const tokenHash = hashSessionToken(rawCookieToken);
    const sessionUser = await resolveValidSession(tokenHash);
    if (sessionUser) {
      return {
        user: {
          uid: sessionUser.uid,
          email: sessionUser.email,
          name: sessionUser.displayName,
          authProvider: sessionUser.authProvider,
          sessionTokenHash: tokenHash,
        },
      };
    }
  }

  return { user: null };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { user, csrfRejected } = await resolveRequestUser(req);
    if (csrfRejected) {
      return res.status(403).json({ error: 'Forbidden: Invalid request origin.' });
    }
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized: Please log in to continue.' });
    }
    req.user = user;
    next();
  } catch (error) {
    console.error('Authentication check failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid session.' });
  }
};
