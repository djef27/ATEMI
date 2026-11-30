/**
 * API: Settings
 * GET /api/content-engine/settings - Get settings
 * PUT /api/content-engine/settings - Update settings
 */

import { NextRequest, NextResponse } from 'next/server';
import { withContentAdminAuth } from '@/lib/ai-engine/config/feature-flag';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { loadBrandConfig, saveBrandConfig } from '@/lib/ai-engine/config/brand-config';
import { getCostSummary, updateLimits } from '@/lib/ai-engine/cost/cost-tracker';
import { getAIRouter } from '@/lib/ai-engine/router/ai-router';
import { z } from 'zod';

const colorSchema = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Couleur invalide');

const brandConfigSchema = z.object({
  brandName: z.string().min(1).max(100),
  primaryColor: colorSchema,
  secondaryColor: colorSchema,
  accentColor: colorSchema,
  defaultLanguage: z.string().min(2).max(10),
  defaultCTA: z.string().min(1).max(200),
  logoUrl: z.string().url().max(2000).optional(),
  watermarkUrl: z.string().url().max(2000).optional(),
  fontFamily: z.string().max(100).optional(),
}).strict().partial();

const costLimitsSchema = z.object({
  maxDailyCost: z.number().finite().min(0).max(1_000_000),
  maxMonthlyCost: z.number().finite().min(0).max(10_000_000),
  maxDailyGenerations: z.number().int().min(0).max(100_000),
  maxMonthlyGenerations: z.number().int().min(0).max(1_000_000),
}).strict().partial();

const settingsUpdateSchema = z.object({
  brand: brandConfigSchema.optional(),
  limits: costLimitsSchema.optional(),
}).strict();

export const GET = withContentAdminAuth(async (request: NextRequest) => {
  try {
    const brand = await loadBrandConfig();
    const costSummary = await getCostSummary();
    const router = getAIRouter();
    const providerStatus = router.getProviderStatus();

    return NextResponse.json({
      success: true,
      data: {
        brand,
        cost: costSummary,
        providers: providerStatus,
      },
    });
  } catch (error) {
    console.error('[CONTENT_ENGINE_SETTINGS_ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de la lecture des paramètres' },
      { status: 500 }
    );
  }
});

export const PUT = withContentAdminAuth(async (request: NextRequest) => {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ success: false, error: 'Body invalide' }, { status: 400 });
    }

    const parsed = settingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Données invalides' }, { status: 400 });
    }

    const { brand, limits } = parsed.data;

    if (brand) {
      await saveBrandConfig(brand);
    }

    if (limits) {
      await updateLimits(limits);
    }

    return NextResponse.json({
      success: true,
      message: 'Paramètres mis à jour',
    });
  } catch (error) {
    console.error('[CONTENT_ENGINE_SETTINGS_UPDATE_ERROR]', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de la mise à jour des paramètres' },
      { status: 500 }
    );
  }
});
