import crypto from 'node:crypto';
import { getAppMode, getSessionSecret, isDemoMode } from '../config.js';
import { createSupabaseServerClient } from './supabase-server.js';

export const SESSION_COOKIE_NAME = 'sikau_session';
const DEFAULT_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function toBase64Url(input) {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function fromBase64Url(input) {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signPayload(encodedPayload) {
  const secret = getSessionSecret();
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

function readCookieFromRequest(request, cookieName) {
  if (request && request.cookies && typeof request.cookies.get === 'function') {
    const entry = request.cookies.get(cookieName);
    return entry ? entry.value : null;
  }
  if (request && request.headers) {
    const header = request.headers.get('cookie') || '';
    for (const part of header.split(';')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const name = trimmed.slice(0, eq).trim();
      if (name === cookieName) {
        try {
          return decodeURIComponent(trimmed.slice(eq + 1).trim());
        } catch {
          return trimmed.slice(eq + 1).trim();
        }
      }
    }
  }
  return null;
}

/**
 * Creates a signed HMAC-SHA256 demo session token.
 * Stores only minimal user identifier + timestamps; role/membership/school are
 * ALWAYS re-verified live against the repository on every request.
 */
export function createDemoSessionToken(userPayload, { ttlSeconds = DEFAULT_TTL_SECONDS } = {}) {
  const userId = userPayload?.userId || userPayload?.id;
  if (!userId || typeof userId !== 'string') {
    throw new Error('Cannot create session cookie without a valid userId');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const body = {
    uid: userId,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const encoded = toBase64Url(JSON.stringify(body));
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

/**
 * Verifies signature and expiry of a signed demo session token.
 */
export function verifyDemoSessionToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  let expectedSig;
  try {
    expectedSig = signPayload(encoded);
  } catch {
    return null;
  }

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encoded));
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp <= nowSec) {
      return null;
    }
    return {
      userId: parsed.uid,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Builds an HttpOnly, SameSite=Lax signed cookie descriptor for NextResponse.cookies.set().
 */
export function createDemoSessionCookie(userPayload, { ttlSeconds = DEFAULT_TTL_SECONDS } = {}) {
  if (!isDemoMode()) {
    throw new Error('Demo session cookies cannot be issued outside demo mode');
  }
  const value = createDemoSessionToken(userPayload, { ttlSeconds });
  return {
    name: SESSION_COOKIE_NAME,
    value,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ttlSeconds,
  };
}

/**
 * Clears Sikau demo session cookie and any Supabase auth cookies from a NextResponse.
 */
export function clearSessionCookies(response, request = null) {
  if (!response || !response.cookies) {
    return response;
  }
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });

  if (request && request.cookies && typeof request.cookies.getAll === 'function') {
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith('sb-')) {
        response.cookies.set({
          name: cookie.name,
          value: '',
          path: '/',
          maxAge: 0,
        });
      }
    }
  }
  return response;
}

async function loadLiveUserContext(userId) {
  const { getRepository } = await import('../data/index.js');
  const repo = getRepository();
  if (!repo || typeof repo.getUserAuthContext !== 'function') {
    return null;
  }
  const context = await repo.getUserAuthContext(userId);
  if (!context) {
    return null;
  }

  // Enforce revocation / rejection / expiry immediately on every request
  if (context.status === 'revoked' || context.status === 'rejected') {
    return null;
  }
  if (context.expiresAt && new Date(context.expiresAt).getTime() <= Date.now()) {
    return null;
  }

  return context;
}

/**
 * Resolves the current server-verified user and live membership context.
 * Returns null if unauthenticated, revoked, expired, or unconfigured.
 */
export async function getSessionUser(request = null) {
  const mode = getAppMode();
  if (mode === 'unconfigured') {
    return null;
  }

  if (mode === 'demo') {
    let rawToken = readCookieFromRequest(request, SESSION_COOKIE_NAME);
    if (!rawToken && !request) {
      try {
        const { cookies } = await import('next/headers');
        const cookieStore = await cookies();
        rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value || null;
      } catch {
        rawToken = null;
      }
    }
    const verified = verifyDemoSessionToken(rawToken);
    if (!verified) {
      return null;
    }
    const liveContext = await loadLiveUserContext(verified.userId);
    if (!liveContext) {
      return null;
    }
    return {
      ...liveContext,
      authMode: 'demo',
    };
  }

  // Real Supabase SSR mode: ALWAYS verify via supabase.auth.getUser() (never getSession/client claims)
  const supabase = await createSupabaseServerClient(request);
  if (!supabase) {
    return null;
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data || !data.user) {
    return null;
  }
  const liveContext = await loadLiveUserContext(data.user.id);
  if (!liveContext) {
    return null;
  }
  return {
    ...liveContext,
    email: liveContext.email || data.user.email || null,
    authMode: 'supabase',
  };
}

/**
 * Enforces authentication, approved membership status, and portal role boundaries.
 *
 * @param {Request|null} request
 * @param {string[]|null} [allowedRoles] e.g. ['teacher'], ['school'], ['student'], ['school', 'teacher']
 * @param {{ allowPending?: boolean }} [options]
 * @returns {Promise<{ ok: boolean, user: object|null, error: string|null, status: number }>}
 */
export async function requireSessionUser(request, allowedRoles = null, options = {}) {
  const user = await getSessionUser(request);
  if (!user) {
    return {
      ok: false,
      user: null,
      error: 'UNAUTHENTICATED',
      status: 401,
    };
  }

  if (!options.allowPending && user.status !== 'approved') {
    return {
      ok: false,
      user: null,
      error: 'MEMBERSHIP_NOT_APPROVED',
      status: 403,
    };
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    if (!allowedRoles.includes(user.role)) {
      return {
        ok: false,
        user: null,
        error: 'FORBIDDEN_PORTAL',
        status: 403,
      };
    }
  }

  return {
    ok: true,
    user,
    error: null,
    status: 200,
  };
}
