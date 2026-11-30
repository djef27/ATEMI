import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/rate-limit';

// ---------------------------------------------------------------------------
// GET /api/cron/cleanup-trash — Auto-delete expired trash products (>48h)
//                                AND clean up expired idempotency keys (>24h)
//
// Called by external cron (e.g. Vercel Cron, GitHub Actions, or manual).
// A deployed environment (NODE_ENV=production or VERCEL_ENV=production)
// always requires CRON_SECRET. The only unauthenticated cases are Jest
// (NODE_ENV=test) and the explicit local opt-in
// ALLOW_UNAUTHENTICATED_CRON_LOCALLY=1 — never a deployed environment.
// ---------------------------------------------------------------------------

const LOCAL_NO_SECRET_FLAG = 'ALLOW_UNAUTHENTICATED_CRON_LOCALLY';

// Scoped to this route so cron calls do not consume another endpoint's quota.
const CRON_RATE_LIMIT = {
  windowMs: 60_000,
  max: 10,
  keyPrefix: 'rl:cron:cleanup-trash:',
};

function isDeployedEnvironment(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
}

function canSkipCronSecret(): boolean {
  if (isDeployedEnvironment()) return false;
  return process.env.NODE_ENV === 'test' || process.env[LOCAL_NO_SECRET_FLAG] === '1';
}

function isCronBearerValid(authHeader: string | null, cronSecret: string): boolean {
  const prefix = 'Bearer ';
  if (!authHeader || !authHeader.startsWith(prefix)) return false;

  const provided = Buffer.from(authHeader.slice(prefix.length), 'utf8');
  const expected = Buffer.from(cronSecret, 'utf8');
  // timingSafeEqual throws on length mismatch: refuse before comparing.
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();

    if (!cronSecret) {
      if (!canSkipCronSecret()) {
        return NextResponse.json({ success: false, error: 'Configuration manquante' }, { status: 500 });
      }
    } else if (!isCronBearerValid(request.headers.get('authorization'), cronSecret)) {
      return NextResponse.json({ success: false, error: 'Non autorisé' }, { status: 401 });
    }

    const rl = await checkRateLimit('cleanup-trash', CRON_RATE_LIMIT);
    if (!rl.allowed) {
      const retryAfter = Math.ceil(rl.retryAfterMs / 1000);
      return NextResponse.json(
        { success: false, error: `Trop de requêtes. Réessayez dans ${retryAfter}s` },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      );
    }

    const supabase = createAdminSupabaseClient();
    const results: { trash?: number; idempotency?: number } = {};

    // 1. Clean up expired trash products (>48h)
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

    const { data: expiredProducts } = await supabase
      .from('products')
      .select('id')
      .not('deleted_at', 'is', null)
      .lte('deleted_at', cutoff);

    if (expiredProducts && expiredProducts.length > 0) {
      const productIds = expiredProducts.map(p => p.id);

      await supabase.from('product_images').delete().in('product_id', productIds);
      const { count } = await supabase.from('products').delete().in('id', productIds);
      results.trash = count || productIds.length;
    } else {
      results.trash = 0;
    }

    // 2. Clean up expired idempotency keys (>24h)
    const idempotencyCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const { count: idempCount } = await supabase
      .from('idempotency_keys')
      .delete()
      .lt('created_at', idempotencyCutoff);

    results.idempotency = idempCount || 0;

    return NextResponse.json({
      success: true,
      deleted_trash: results.trash,
      deleted_idempotency: results.idempotency,
      message: `${results.trash} produit(s) et ${results.idempotency} clé(s) d'idempotence nettoyé(s)`,
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Erreur interne' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
