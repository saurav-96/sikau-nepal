import { getAppMode, isDemoMode, isSupabaseConfigured } from '@/lib/config';
import { apiJson } from '@/app/api/_helpers';

export async function GET() {
  return apiJson({
    ok: true,
    service: 'sikau-nepal',
    mode: getAppMode(),
    demoMode: isDemoMode(),
    supabaseConfigured: isSupabaseConfigured(),
    timestamp: new Date().toISOString(),
  });
}
