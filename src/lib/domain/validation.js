/**
 * Sikau Nepal — Pure JavaScript Input Validation & Text Sanitization
 */

export const VALID_ROLES = ['school', 'teacher', 'student'];
export const VALID_CHOICES = ['A', 'B', 'C', 'D'];
export const VALID_SKILL_STATUSES = ['not_checked', 'practising', 'demonstrated'];

export function sanitizeText(value, maxLength = 500) {
  if (value == null) return '';
  const cleaned = String(value)
    // Strip ASCII control characters except tab and newline
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

export function validateEmail(email) {
  const cleaned = String(email ?? '').trim().toLowerCase();
  if (!cleaned) {
    return { valid: false, error: 'Email address is required.', value: '' };
  }
  if (cleaned.length > 254) {
    return { valid: false, error: 'Email address is too long.', value: cleaned };
  }
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
  return ok
    ? { valid: true, error: null, value: cleaned }
    : { valid: false, error: 'Enter a valid email address.', value: cleaned };
}

export function validatePassword(password) {
  const raw = String(password ?? '');
  if (raw.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters.' };
  }
  if (raw.length > 128) {
    return { valid: false, error: 'Password must be 128 characters or fewer.' };
  }
  if (!/[A-Za-z]/.test(raw) || !/[0-9]/.test(raw)) {
    return { valid: false, error: 'Password must contain at least one letter and one number.' };
  }
  return { valid: true, error: null };
}

/**
 * Validate Nepal School IEMIS code (e.g. IEMIS-27-045, 270450001) or 9-digit PAN (e.g. PAN-601234567, 601234567).
 */
export function validateSchoolCode(code) {
  const cleaned = String(code ?? '').trim().toUpperCase();
  if (!cleaned) {
    return { valid: false, error: 'IEMIS or PAN code is required.', value: '' };
  }
  const isIemis = /^(IEMIS-[A-Z0-9-]{2,20}|[0-9]{6,12})$/.test(cleaned);
  const isPan = /^(PAN-)?[0-9]{9}$/.test(cleaned);
  if (!isIemis && !isPan) {
    return {
      valid: false,
      error: 'Enter a valid IEMIS code (e.g. IEMIS-27-045) or 9-digit PAN.',
      value: cleaned,
    };
  }
  return { valid: true, error: null, value: cleaned, codeType: isPan ? 'pan' : 'iemis' };
}

export function validateRole(role) {
  const cleaned = String(role ?? '').trim().toLowerCase();
  if (!VALID_ROLES.includes(cleaned)) {
    return { valid: false, error: `Role must be one of: ${VALID_ROLES.join(', ')}.`, value: cleaned };
  }
  return { valid: true, error: null, value: cleaned };
}

export function validateChoice(choice) {
  const cleaned = String(choice ?? '').trim().toUpperCase();
  if (!VALID_CHOICES.includes(cleaned)) {
    return { valid: false, error: 'Choice must be A, B, C, or D.', value: cleaned };
  }
  return { valid: true, error: null, value: cleaned };
}

export function validateSkillStatus(status) {
  const cleaned = String(status ?? '').trim().toLowerCase();
  if (!VALID_SKILL_STATUSES.includes(cleaned)) {
    return {
      valid: false,
      error: `Skill status must be one of: ${VALID_SKILL_STATUSES.join(', ')}.`,
      value: cleaned,
    };
  }
  return { valid: true, error: null, value: cleaned };
}

export function validateMarks(marks, maxMarks = 100) {
  const m = Number(marks);
  const max = Number(maxMarks);
  if (!Number.isFinite(max) || max <= 0 || max > 1000) {
    return { valid: false, error: 'Maximum marks must be a positive number up to 1000.', value: null };
  }
  if (!Number.isFinite(m) || m < 0 || m > max) {
    return { valid: false, error: `Marks must be between 0 and ${max}.`, value: null };
  }
  return { valid: true, error: null, value: m, maxMarks: max };
}

/**
 * Validate a single allowed embed origin (strict origin only, no path/query/hash/wildcards).
 * Allows https:// anywhere and http://localhost / http://127.0.0.1 for local dev.
 */
export function validateOriginUrl(origin) {
  const cleaned = String(origin ?? '').trim();
  if (!cleaned) {
    return { valid: false, error: 'Origin URL is required.', value: '' };
  }
  if (cleaned.includes('*')) {
    return { valid: false, error: 'Wildcard origins are not permitted.', value: cleaned };
  }

  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    return { valid: false, error: 'Invalid URL format.', value: cleaned };
  }

  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return {
      valid: false,
      error: 'Embed origins must use https:// (or http://localhost for local development).',
      value: cleaned,
    };
  }

  if (parsed.pathname !== '/' || parsed.search || parsed.hash) {
    return {
      valid: false,
      error: 'Provide origin only (e.g. https://erp.school.edu.np) with no path or query.',
      value: cleaned,
    };
  }

  return { valid: true, error: null, value: parsed.origin };
}

/**
 * Validate a list (array or comma/newline-separated string) of allowed embed origins.
 */
export function validateAllowedOrigins(originsInput) {
  const list = Array.isArray(originsInput)
    ? originsInput
    : String(originsInput ?? '')
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const validOrigins = [];
  const errors = [];
  const seen = new Set();

  for (const raw of list) {
    const res = validateOriginUrl(raw);
    if (!res.valid) {
      errors.push({ origin: raw, error: res.error });
    } else if (!seen.has(res.value)) {
      seen.add(res.value);
      validOrigins.push(res.value);
    }
  }

  return {
    valid: errors.length === 0,
    origins: validOrigins,
    errors,
  };
}
