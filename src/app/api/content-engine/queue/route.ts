/**
 * API: Content Queue
 * GET /api/content-engine/queue - List queue items
 * POST /api/content-engine/queue - Add to queue
 */

import { NextRequest, NextResponse } from 'next/server';
import { withContentAdminAuth } from '@/lib/ai-engine/config/feature-flag';
import { getQueueItems, addToQueue, getQueueStats } from '@/lib/ai-engine/queue/content-queue';
import { z } from 'zod';

const contentPlatformSchema = z.enum(['tiktok', 'instagram', 'facebook', 'youtube']);

const queueStatusSchema = z.enum([
  'draft', 'ready', 'scheduled', 'publishing', 'published', 'failed', 'cancelled',
]);

const queueQuerySchema = z.object({
  status: queueStatusSchema.optional(),
  platform: contentPlatformSchema.optional(),
  stats: z.enum(['true', 'false']).optional(),
});

const queueCreateSchema = z.object({
  projectId: z.string().guid(),
  conceptId: z.string().guid().optional(),
  platform: contentPlatformSchema,
  mediaAssetId: z.string().guid().optional(),
  caption: z.string().max(5000).optional(),
  hashtags: z.array(z.string().max(100)).max(30).optional(),
  scheduledAt: z.string().datetime().optional()
    .transform((value) => (value ? new Date(value) : undefined)),
}).strict();

export const GET = withContentAdminAuth(async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const parsedQuery = queueQuerySchema.safeParse(Object.fromEntries(searchParams));
    if (!parsedQuery.success) {
      return NextResponse.json(
        { success: false, error: 'Paramètres de requête invalides' },
        { status: 400 }
      );
    }
    const { status, platform } = parsedQuery.data;
    const stats = parsedQuery.data.stats === 'true';

    if (stats) {
      const queueStats = await getQueueStats();
      return NextResponse.json({ success: true, data: queueStats });
    }

    const items = await getQueueItems({
      status: status || undefined,
      platform: platform || undefined,
    });

    return NextResponse.json({ success: true, data: items });
  } catch (error) {
    console.error('[CONTENT_ENGINE_QUEUE_GET_ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de la lecture de la file d\'attente' },
      { status: 500 }
    );
  }
});

export const POST = withContentAdminAuth(async (request: NextRequest) => {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'projectId et platform requis' },
        { status: 400 }
      );
    }

    const parsed = queueCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'projectId et platform requis' },
        { status: 400 }
      );
    }

    const item = await addToQueue(parsed.data);

    return NextResponse.json({ success: true, data: item });
  } catch (error) {
    console.error('[CONTENT_ENGINE_QUEUE_POST_ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de l\'ajout à la file d\'attente' },
      { status: 500 }
    );
  }
});
