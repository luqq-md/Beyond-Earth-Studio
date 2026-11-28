import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createAuthRateLimiter,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  isAppSessionToken,
  isSafeCookieMutationRequest,
  normalizeEmail,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  validateLoginInput,
  validateSignupInput,
  verifyPassword,
} from './authHelpers.ts';

test('authHelpers', async (t) => {
  await t.test('validates signup and login inputs with email normalization and password strength', () => {
    assert.equal(normalizeEmail('  Student@School.EDU  '), 'student@school.edu');

    const okSignup = validateSignupInput({
      displayName: '  Alex   Rivera ',
      email: 'Alex.Rivera@University.edu ',
      password: 'StudyPass2026',
    });
    assert.equal(okSignup.ok, true);
    if (okSignup.ok) {
      assert.equal(okSignup.data.displayName, 'Alex Rivera');
      assert.equal(okSignup.data.email, 'alex.rivera@university.edu');
    }

    assert.equal(
      validateSignupInput({ displayName: 'A', email: 'a@b.com', password: 'Password1' }).ok,
      false,
    );
    assert.equal(
      validateSignupInput({ displayName: 'Alex', email: 'not-an-email', password: 'Password1' }).ok,
      false,
    );
    assert.equal(
      validateSignupInput({ displayName: 'Alex', email: 'alex@edu.org', password: 'short1' }).ok,
      false,
    );
    assert.equal(
      validateSignupInput({ displayName: 'Alex', email: 'alex@edu.org', password: 'onlyletters' }).ok,
      false,
    );

    const okLogin = validateLoginInput({ email: 'ALEX@EDU.ORG', password: 'any' });
    assert.equal(okLogin.ok, true);
    assert.equal(validateLoginInput({ email: 'alex@edu.org', password: '' }).ok, false);
  });

  await t.test('hashes passwords with unique per-user scrypt salts and verifies in constant time', async () => {
    const hash1 = await hashPassword('MySecurePass99');
    const hash2 = await hashPassword('MySecurePass99');

    assert.ok(hash1.startsWith('scrypt$'));
    assert.notEqual(hash1, hash2, 'Each password hash must use a unique random salt');

    assert.equal(await verifyPassword('MySecurePass99', hash1), true);
    assert.equal(await verifyPassword('MySecurePass99', hash2), true);
    assert.equal(await verifyPassword('WrongPass99', hash1), false);
    assert.equal(await verifyPassword('MySecurePass99', null), false);
    assert.equal(await verifyPassword('MySecurePass99', 'invalid-format'), false);
  });

  await t.test('generates opaque session tokens and hashes them deterministically with SHA-256', () => {
    const { rawToken, tokenHash } = generateSessionToken();
    assert.equal(isAppSessionToken(rawToken), true);
    assert.equal(isAppSessionToken('eyJhbGciOiJSUzI1NiJ9.firebase'), false);
    assert.equal(hashSessionToken(rawToken), tokenHash);
    assert.notEqual(rawToken, tokenHash);
  });

  await t.test('builds secure HttpOnly cookies and parses Cookie headers cleanly', () => {
    const secureCookie = buildSessionCookie('bes_abc123', true);
    assert.ok(secureCookie.includes(`${SESSION_COOKIE_NAME}=bes_abc123`));
    assert.ok(secureCookie.includes('HttpOnly'));
    assert.ok(secureCookie.includes('SameSite=None'));
    assert.ok(secureCookie.includes('Secure'));
    assert.ok(secureCookie.includes('Partitioned'));

    const localCookie = buildSessionCookie('bes_abc123', false);
    assert.ok(localCookie.includes('HttpOnly'));
    assert.ok(localCookie.includes('SameSite=Lax'));
    assert.ok(!localCookie.includes('Secure'));

    const cleared = buildClearSessionCookie(true);
    assert.ok(cleared.includes('Max-Age=0'));

    const parsed = parseCookieHeader(`theme=light; ${SESSION_COOKIE_NAME}=bes_xyz789; foo=bar`);
    assert.equal(parsed[SESSION_COOKIE_NAME], 'bes_xyz789');
    assert.equal(parsed.theme, 'light');
  });

  await t.test('verifies same-origin or XHR header for cookie-authenticated mutations', () => {
    assert.equal(isSafeCookieMutationRequest({ method: 'GET' }), true);
    assert.equal(
      isSafeCookieMutationRequest({
        method: 'POST',
        origin: 'https://study.example.com',
        host: 'study.example.com',
      }),
      true,
    );
    assert.equal(
      isSafeCookieMutationRequest({
        method: 'POST',
        origin: 'https://evil.example.com',
        host: 'study.example.com',
      }),
      false,
    );
    assert.equal(
      isSafeCookieMutationRequest({
        method: 'POST',
        origin: 'https://evil.example.com',
        host: 'study.example.com',
        requestedWith: 'XMLHttpRequest',
      }),
      true,
    );
  });

  await t.test('enforces sliding-window rate limits and resets after window expires or success', () => {
    const limiter = createAuthRateLimiter(3, 10_000);
    assert.equal(limiter.isBlocked('ip:1', 1000), false);
    limiter.recordFailure('ip:1', 1000);
    limiter.recordFailure('ip:1', 2000);
    limiter.recordFailure('ip:1', 3000);
    assert.equal(limiter.isBlocked('ip:1', 4000), true);
    assert.equal(limiter.isBlocked('ip:1', 15000), false);
    limiter.recordFailure('ip:2', 1000);
    limiter.recordFailure('ip:2', 1001);
    limiter.recordFailure('ip:2', 1002);
    limiter.reset('ip:2');
    assert.equal(limiter.isBlocked('ip:2', 1003), false);
  });
});
