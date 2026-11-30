/**
 * API: Autopilot
 * GET /api/content-engine/autopilot - Get status
 * POST /api/content-engine/autopilot - Run cycle / pause / resume
 */

import { NextRequest, NextResponse } from 'next/server';
import { withContentAdminAuth } from '@/lib/ai-engine/config/feature-flag';
import {
  getAutopilotStatus,
  runAutopilotCycle,
  pauseAutopilot,
  resumeAutopilot,
  updateAutopilotConfig,
} from '@/lib/ai-engine/pipeline/autopilot-engine';
import { z } from 'zod';

const contentPlatformSchema = z.enum(['tiktok', 'instagram', 'facebook', 'youtube']);

const autopilotConfigSchema = z.object({
  enabled: z.boolean().optional(),
  autoPublish: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  postsPerDay: z.number().int().min(0).max(100).optional(),
  platforms: z.array(contentPlatformSchema).max(4).optional(),
  contentTypes: z.array(z.string().max(50)).max(20).optional(),
}).strict().partial();

const autopilotActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('run') }).strict(),
  z.object({ action: z.literal('pause') }).strict(),
  z.object({ action: z.literal('resume') }).strict(),
  z.object({ action: z.literal('update_config'), config: autopilotConfigSchema }).strict(),
]);

export const GET = withContentAdminAuth(async () => {
  try {
    const status = await getAutopilotStatus();
    return NextResponse.json({ success: true, data: status });
  } catch (error) {
    console.error('[CONTENT_ENGINE_AUTOPILOT_GET_ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de la lecture du statut autopilot' },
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
      return NextResponse.json({ success: false, error: 'Action invalide' }, { status: 400 });
    }

    const parsed = autopilotActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Action invalide' }, { status: 400 });
    }
    const { action } = parsed.data;

    switch (action) {
      case 'run': {
        const result = await runAutopilotCycle();
        return NextResponse.json({ success: true, data: result });
      }

      case 'pause': {
        await pauseAutopilot();
        return NextResponse.json({ success: true, message: 'Autopilot mis en pause' });
      }

      case 'resume': {
        await resumeAutopilot();
        return NextResponse.json({ success: true, message: 'Autopilot réactivé' });
      }

      case 'update_config': {
        await updateAutopilotConfig(parsed.data.config);
        return NextResponse.json({ success: true, message: 'Configuration mise à jour' });
      }

      default:
        return NextResponse.json(
          { success: false, error: 'Action invalide' },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('[CONTENT_ENGINE_AUTOPILOT_POST_ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de l\'exécution de l\'action autopilot' },
      { status: 500 }
    );
  }
});
