import { NextRequest, NextResponse } from 'next/server';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { dispatchPendingNotifications } from '@/lib/notifications/dispatcher';
import { isAllowedOrigin, requireAdminAuth } from '@/lib/auth-helpers';
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request';

/** Constant-time comparison of the static cron bearer (no early string exit). */
function isCronBearer(request: NextRequest, secret: string | undefined): boolean {
  if (!secret) return false;
  const presented = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return presented.length === expected.length && timingSafeEqual(presented, expected);
}

/** Key by the secret itself (hashed, never logged) so different cron secrets have separate budgets. */
function cronRateLimitKey(secret: string): string {
  return `dispatch:cron:${createHash('sha256').update(secret).digest('hex').slice(0, 16)}`;
}

function rateLimitResponse(retryAfterMs: number) {
  const retryAfter = Math.ceil(retryAfterMs / 1000);
  return NextResponse.json(
    { success: false, error: `Trop de requêtes. Réessayez dans ${retryAfter}s` },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  );
}

/**
 * POST /api/notifications/dispatch
 *
 * Processes pending WhatsApp notifications through the CENTRAL dispatcher
 * (claim atomique 'sending' + retry) — same mechanism used by the
 * post-payment automations. Two concurrent workers never send the same
 * notification twice (FOR UPDATE SKIP LOCKED at DB level).
 *
 * Auth: Requires admin session OR CRON_SECRET bearer token.
 *
 * Can be called:
 * - Manually by admin
 * - Via cron job (Vercel Cron, GitHub Actions, etc.)
 * - After payment confirmation (fire-and-forget)
 */
export async function POST(request: NextRequest) {
  try {
    // Auth: admin session or cron secret
    const cronSecret = process.env.CRON_SECRET;
    const isCron = isCronBearer(request, cronSecret);
    let isAdmin = false;

    if (isCron) {
      isAdmin = true;
    } else {
      if (!isAllowedOrigin(request)) {
        return NextResponse.json({ success: false, error: 'Origine non autorisée' }, { status: 403 });
      }
      // Check admin session
      const authSupabase = await createServerSupabaseClient();
      const { data: { user } } = await authSupabase.auth.getUser();
      if (user) {
        const { data: profile } = await authSupabase
          .from('profiles')
          .select('role, is_active')
          .eq('id', user.id)
          .single();
        isAdmin = profile?.role === 'admin' && profile.is_active;
      }
    }

    if (!isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Non autorisé' },
        { status: 401 }
      );
    }

    // Rate limit by authentication source (hashed secret for cron, trusted IP
    // for the admin session) before doing any dispatch work.
    const rl = await checkRateLimit(
      isCron ? cronRateLimitKey(cronSecret ?? '') : `dispatch:session:${getClientIp(request)}`,
      RATE_LIMIT_CONFIGS.general
    );
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterMs);

    const supabase = createAdminSupabaseClient();
    const summary = await dispatchPendingNotifications({ supabase });

    return NextResponse.json({
      success: true,
      processed: summary.claimed,
      sent: summary.sent,
      retried: summary.retried,
      failed: summary.failed,
    });
  } catch (err) {
    console.error('[Dispatcher] Erreur interne:', err);
    return NextResponse.json(
      { success: false, error: 'Erreur interne du serveur' },
      { status: 500 }
    );
  }
}

// Vercel Cron dispatches with CRON_SECRET; authenticated admin GETs return the dashboard count.
export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    // Le bearer statique est lu via request.headers.get('authorization') dans isCronBearer,
    // qui le compare en temps constant.
    if (isCronBearer(request, cronSecret)) {
      const cronRl = await checkRateLimit(
        cronRateLimitKey(cronSecret ?? ''),
        RATE_LIMIT_CONFIGS.general
      );
      if (!cronRl.allowed) return rateLimitResponse(cronRl.retryAfterMs);

      const supabase = createAdminSupabaseClient();
      const summary = await dispatchPendingNotifications({ supabase });
      return NextResponse.json({
        success: true,
        processed: summary.claimed,
        sent: summary.sent,
        retried: summary.retried,
        failed: summary.failed,
      });
    }

    if (!isAllowedOrigin(request)) {
      return NextResponse.json({ success: false, error: 'Origine non autorisée' }, { status: 403 });
    }

    const auth = await requireAdminAuth(request);
    if ('error' in auth) return auth.error;

    const adminRl = await checkRateLimit(
      `dispatch:admin:${getClientIp(request)}`,
      RATE_LIMIT_CONFIGS.general
    );
    if (!adminRl.allowed) return rateLimitResponse(adminRl.retryAfterMs);

    const supabase = auth.supabase;
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending')
      .eq('channel', 'whatsapp');

    if (error) {
      // Détail DB uniquement dans les logs serveur, corrélé pour le support.
      const correlationId = randomUUID();
      console.error('[NOTIFICATIONS_DISPATCH_ERROR]', {
        correlationId,
        error: error.message,
      });
      return NextResponse.json({ success: false, error: 'Erreur interne du serveur' }, { status: 500 });
    }

    return NextResponse.json({ success: true, pendingCount: count || 0 });
  } catch {
    return NextResponse.json({ success: false, error: 'Erreur interne' }, { status: 500 });
  }
}
