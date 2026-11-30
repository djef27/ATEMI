import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { createHash } from 'crypto';

export interface IdempotencyCheckResult {
  isNew: boolean;
  existingResponse?: unknown;
  /** HTTP status persisted alongside the stored response, when available. */
  existingStatus?: number;
  error?: string;
}

export interface IdempotencyContext {
  requesterType: 'admin' | 'webhook' | 'customer' | 'system';
  requesterId: string;
  requestMethod: string;
  requestPath: string;
}

function sortObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObjectKeys);
  if (typeof value !== 'object' || value === null) return value;

  const record = value as Record<string, unknown>;
  return Object.keys(record)
    .sort()
    .reduce<Record<string, unknown>>((sorted, key) => {
      sorted[key] = sortObjectKeys(record[key]);
      return sorted;
    }, {});
}

/**
 * Generate a deterministic hash of the request body for idempotency checking.
 * Uses SHA-256 for collision resistance.
 */
export function generateRequestHash(body: unknown): string {
  const normalized = typeof body === 'string'
    ? body
    : JSON.stringify(sortObjectKeys(body)) || '';
  return createHash('sha256').update(normalized).digest('hex');
}

/**
 * Check idempotency key atomically in the database.
 * Returns { isNew: true } if this is a new request.
 * Returns { isNew: false, existingResponse } if the key was already processed.
 * Throws if same key used with different payload.
 */
export async function checkIdempotencyKey(
  idempotencyKey: string,
  context: IdempotencyContext,
  requestHash: string
): Promise<IdempotencyCheckResult> {
  const supabase = createAdminSupabaseClient();

  const { data, error } = await supabase.rpc('check_idempotency_key', {
    p_key: idempotencyKey,
    p_requester_type: context.requesterType,
    p_requester_id: context.requesterId,
    p_request_hash: requestHash,
    p_request_method: context.requestMethod,
    p_request_path: context.requestPath,
  });

  if (error) {
    // Check for our custom exception
    if (error.message?.includes('Idempotency key reuse with different request payload')) {
      return { isNew: false, error: 'IDEMPOTENCY_KEY_CONFLICT' };
    }
    return { isNew: false, error: error.message };
  }

  const result = data?.[0];
  if (!result) {
    return { isNew: false, error: 'Unexpected response from idempotency check' };
  }

  let existingStatus: number | undefined;
  if (!result.is_new && result.existing_response != null) {
    // The RPC only returns the stored body; the status lives on the row and is
    // needed to replay the original response faithfully.
    const { data: stored, error: storedError } = await supabase
      .from('idempotency_keys')
      .select('response_status')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (!storedError && typeof stored?.response_status === 'number') {
      existingStatus = stored.response_status;
    }
  }

  return {
    isNew: result.is_new,
    existingResponse: result.existing_response,
    existingStatus,
  };
}

/**
 * Store the response for an idempotency key after successful processing.
 */
export async function storeIdempotencyResponse(
  idempotencyKey: string,
  status: number,
  body: unknown
): Promise<void> {
  const supabase = createAdminSupabaseClient();

  const { error } = await supabase.rpc('store_idempotency_response', {
    p_key: idempotencyKey,
    p_response_status: status,
    p_response_body: body,
  });

  if (error) {
    // Log but don't throw - idempotency storage failure shouldn't break the main flow
    console.error('Failed to store idempotency response:', error);
  }
}

/**
 * Release a reservation that never produced a stored response (PAY-014).
 *
 * The RPC reserves the key before the handler runs. Without this cleanup a
 * transient provider/database failure leaves the key locked for 24h and every
 * identical retry is answered 409. The `response_status IS NULL` condition
 * guarantees a completed response is never deleted, even if a stale request
 * reaches this cleanup after another attempt stored its response.
 */
export async function releaseIdempotencyKey(idempotencyKey: string): Promise<void> {
  const supabase = createAdminSupabaseClient();

  const { error } = await supabase
    .from('idempotency_keys')
    .delete()
    .eq('idempotency_key', idempotencyKey)
    .is('response_status', null);

  if (error) {
    // Best effort: cleanup failure must not mask the handler's real error.
    console.error('Failed to release idempotency reservation:', error);
  }
}

/**
 * Middleware helper to extract or generate idempotency key from request.
 * Priority: Idempotency-Key header > generated from method + URL (+ body hash).
 *
 * The fallback must include a body hash: an URL-only key would collapse two
 * genuinely different POSTs to the same endpoint into one bucket, which the
 * idempotency RPC then rejects as a payload conflict (409) even though no
 * replay occurred. Including the hash keeps distinct payloads distinct while
 * still making an identical retry a replay.
 */
export function getIdempotencyKey(request: Request, fallbackPrefix: string, body?: unknown): string {
  const headerKey = request.headers.get('idempotency-key');
  if (headerKey) {
    return headerKey;
  }
  const base = `${fallbackPrefix}:${request.method}:${request.url}`;
  return body === undefined ? base : `${base}:${generateRequestHash(body)}`;
}
