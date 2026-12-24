/**
 * Central environment & mode configuration for Sikau Nepal.
 *
 * CRITICAL INVARIANT:
 * Never silently switch a real Supabase account into demo mode.
 * Demo mode is enabled ONLY when explicitly opted in via SIKAU_DEMO_MODE=true
 * (and in production builds requires SIKAU_ALLOW_DEMO_IN_PROD=true as well).
 */

const PLACEHOLDER_MARKERS = ['placeholder', 'your-project-ref', 'replace-with'];

function isRealValue(value) {
  if (!value || typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  return !PLACEHOLDER_MARKERS.some((marker) => lower.includes(marker));
}

export function isDemoMode() {
  if (process.env.SIKAU_DEMO_MODE !== 'true') {
    return false;
  }
  if (process.env.NODE_ENV === 'production' && process.env.SIKAU_ALLOW_DEMO_IN_PROD !== 'true') {
    return false;
  }
  return true;
}

export function isDemoModeClient() {
  return process.env.NEXT_PUBLIC_SIKAU_DEMO_MODE === 'true';
}

export function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!isRealValue(url) || !isRealValue(anonKey)) {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSupabaseServiceRoleConfigured() {
  return isSupabaseConfigured() && isRealValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Returns the explicit operating mode of the application:
 * - 'demo': isolated local demo mode (only when SIKAU_DEMO_MODE=true)
 * - 'supabase': real Supabase SSR mode
 * - 'unconfigured': neither demo mode nor Supabase credentials are configured
 */
export function getAppMode() {
  if (isDemoMode()) {
    return 'demo';
  }
  if (isSupabaseConfigured()) {
    return 'supabase';
  }
  return 'unconfigured';
}

export function normalizeOrigin(rawOrigin) {
  if (!rawOrigin || typeof rawOrigin !== 'string') {
    return null;
  }
  const trimmed = rawOrigin.trim();
  if (!trimmed || trimmed === '*' || trimmed.includes('*')) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getAllowedEmbedOrigins(extraOrigins = []) {
  const envRaw = process.env.SIKAU_ALLOWED_EMBED_ORIGINS || '';
  const candidates = [
    ...envRaw.split(/[\s,]+/),
    ...(Array.isArray(extraOrigins) ? extraOrigins : []),
  ];

  const valid = new Set();
  for (const candidate of candidates) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) {
      valid.add(normalized);
    }
  }

  return Array.from(valid);
}

export function getAppUrl() {
  const raw = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const normalized = normalizeOrigin(raw);
  return normalized || 'http://localhost:3000';
}

export function getSessionSecret() {
  const secret = process.env.SIKAU_SESSION_SECRET;
  if (isRealValue(secret) && secret.trim().length >= 16) {
    return secret.trim();
  }
  if (isDemoMode()) {
    return 'sikau-nepal-local-demo-hmac-key-not-for-production';
  }
  throw new Error(
    'SIKAU_SESSION_SECRET is not configured. Set a strong random secret (>= 16 chars) in environment variables.'
  );
}
