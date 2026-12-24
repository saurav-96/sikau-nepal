import { NextResponse } from 'next/server';

export const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

export function apiJson(payload, status = 200, extraHeaders = {}) {
  return NextResponse.json(payload, {
    status,
    headers: {
      ...NO_STORE_HEADERS,
      ...extraHeaders,
    },
  });
}

export function apiError(err, fallbackStatus = 500, fallbackCode = 'INTERNAL_ERROR') {
  if (!err) {
    return apiJson({ error: fallbackCode, message: 'Unexpected error' }, fallbackStatus);
  }
  const status = Number.isInteger(err.status) ? err.status : fallbackStatus;
  const code = err.code || err.error || fallbackCode;
  const message =
    status >= 500
      ? 'An internal server error occurred.'
      : err.message || 'Request could not be completed.';
  const body = { error: code, message };
  if (err.details && status < 500) {
    body.details = err.details;
  }
  return apiJson(body, status);
}

export async function readJsonBody(request) {
  try {
    const text = await request.text();
    if (!text || !text.trim()) return {};
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') return parsed;
    return {};
  } catch {
    const error = new Error('Invalid JSON request body.');
    error.status = 400;
    error.code = 'INVALID_JSON';
    throw error;
  }
}

export function getClientKey(request, scope = 'api') {
  const forwarded = request?.headers?.get?.('x-forwarded-for') || '';
  const realIp = request?.headers?.get?.('x-real-ip') || '';
  const ip = (forwarded.split(',')[0] || realIp || 'local').trim();
  return `${scope}:${ip}`;
}

export function applyRateLimit(checkRateLimit, request, scope, options) {
  const key = getClientKey(request, scope);
  const result = checkRateLimit(key, options);
  if (result && result.allowed === false) {
    const retryAfterSec = Math.max(
      1,
      Number(result.retryAfterSeconds) ||
        Math.ceil((result.retryAfterMs || 60000) / 1000)
    );
    return apiJson(
      {
        error: 'RATE_LIMITED',
        message: 'Too many attempts. Please wait before trying again.',
        retryAfterSeconds: retryAfterSec,
      },
      429,
      { 'Retry-After': String(retryAfterSec) }
    );
  }
  return null;
}

export function authErrorResponse(authResult) {
  const status = authResult?.status || 401;
  const code = authResult?.error || (status === 403 ? 'FORBIDDEN_PORTAL' : 'UNAUTHENTICATED');
  const message =
    authResult?.message ||
    (status === 403
      ? 'You do not have permission to access this portal or resource.'
      : 'Authentication is required.');
  return apiJson({ error: code, message }, status);
}
