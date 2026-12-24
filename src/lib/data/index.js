import { createDemoAdapter } from './demo-adapter.js';
import { createSupabaseAdapter } from './supabase-adapter.js';
import { assertRepositoryContract, RepositoryError } from './repository.js';

let cachedDemoRepo = null;
let cachedSupabaseRepo = null;

function isDemoAllowedNow() {
  const demoFlag = process.env.SIKAU_DEMO_MODE === 'true';
  if (!demoFlag) return false;
  if (process.env.NODE_ENV === 'production' && process.env.SIKAU_ALLOW_DEMO_IN_PROD !== 'true') {
    return false;
  }
  return true;
}

function isSupabaseEnvReady() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function getDemoRepository(options = {}) {
  if (options.storePath) {
    return assertRepositoryContract(createDemoAdapter(options));
  }
  if (!cachedDemoRepo) {
    cachedDemoRepo = assertRepositoryContract(createDemoAdapter());
  }
  return cachedDemoRepo;
}

export function getSupabaseRepository(options = {}) {
  if (options.url || options.serviceRoleKey) {
    return assertRepositoryContract(createSupabaseAdapter(options));
  }
  if (!cachedSupabaseRepo) {
    cachedSupabaseRepo = assertRepositoryContract(createSupabaseAdapter());
  }
  return cachedSupabaseRepo;
}

export function getRepository(options = {}) {
  // Never silently downgrade a real Supabase deployment to demo mode.
  if (options.forceMode === 'demo') {
    return getDemoRepository(options);
  }
  if (options.forceMode === 'supabase') {
    return getSupabaseRepository(options);
  }
  if (isDemoAllowedNow()) {
    return getDemoRepository(options);
  }
  if (isSupabaseEnvReady()) {
    return getSupabaseRepository(options);
  }
  throw new RepositoryError(
    'APP_UNCONFIGURED',
    503,
    'Neither Supabase credentials nor explicit SIKAU_DEMO_MODE=true is configured.'
  );
}

export { RepositoryError, REPOSITORY_METHODS, assertRepositoryContract } from './repository.js';
export { DEMO_PASSWORD, DEMO_TOKENS, createInitialDemoStore, sha256Hex } from './fixtures.js';
