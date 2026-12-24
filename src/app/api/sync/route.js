import { requireSessionUser } from '@/lib/auth/session';
import { getRepository } from '@/lib/data';
import {
  apiError,
  apiJson,
  authErrorResponse,
  readJsonBody,
} from '@/app/api/_helpers';

export async function POST(request) {
  const auth = await requireSessionUser(request, ['teacher']);
  if (auth.error) return authErrorResponse(auth);

  try {
    const body = await readJsonBody(request);
    const deviceId = String(body.deviceId || body.device_id || 'unknown-device').trim();
    const rawEvents = Array.isArray(body.events) ? body.events : [];

    // Normalize both snake_case (sync-client) and camelCase (repository) event shapes
    const events = rawEvents.map((ev) => ({
      eventId: ev.eventId || ev.event_id || null,
      entityType: ev.entityType || ev.entity_type || ev.type || null,
      baseRevision: ev.baseRevision ?? ev.base_revision ?? null,
      payload: ev.payload || ev,
    }));

    const repo = getRepository();
    const result = await repo.processSyncBatch(auth.user, {
      deviceId,
      events,
    });

    const normalizedAcks = Array.isArray(result?.acks)
      ? result.acks.map((ack) => ({
          ...ack,
          eventId: ack.eventId ?? ack.event_id ?? null,
          event_id: ack.event_id ?? ack.eventId ?? null,
        }))
      : [];

    return apiJson({
      ok: true,
      syncedAt: result?.syncedAt || new Date().toISOString(),
      acks: normalizedAcks,
    });
  } catch (err) {
    return apiError(err, 400, 'SYNC_BATCH_FAILED');
  }
}
