/**
 * API: Analyze a product
 * POST /api/content-engine/products/[id]/analyze
 */

import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { withContentAdminAuth } from '@/lib/ai-engine/config/feature-flag';
import { analyzeProduct, fetchProductForAnalysis } from '@/lib/ai-engine/text/product-analyzer';
import { createProductTruth } from '@/lib/ai-engine/text/product-truth';
import { createAdminSupabaseClient } from '@/lib/supabase/server';
import { z } from 'zod';

const productIdSchema = z.string().uuid('Product ID invalide');

export const POST = withContentAdminAuth(async (request: NextRequest) => {
  try {
    // Extract product ID from URL
    const url = new URL(request.url);
    const pathParts = url.pathname.split('/');
    const rawProductId = pathParts[pathParts.indexOf('products') + 1];
    const parsedId = productIdSchema.safeParse(rawProductId);

    if (!parsedId.success) {
      return NextResponse.json(
        { success: false, error: 'Product ID invalide' },
        { status: 400 }
      );
    }
    const productId = parsedId.data;

    // Fetch product data
    const productInput = await fetchProductForAnalysis(productId);
    if (!productInput) {
      return NextResponse.json(
        { success: false, error: 'Produit non trouvé' },
        { status: 404 }
      );
    }

    // Analyze product
    const analysis = await analyzeProduct(productInput);

    // Create/update product truth
    const supabase = createAdminSupabaseClient();
    const { data: existing } = await supabase
      .from('content_projects')
      .select('id')
      .eq('product_id', productId)
      .single();

    const projectId = existing?.id || productId;

    const truth = await createProductTruth(
      projectId,
      productId,
      analysis,
      productInput.images
    );

    return NextResponse.json({
      success: true,
      data: {
        analysis,
        truth,
        projectId,
      },
    });
  } catch (error) {
    // Détail technique uniquement côté serveur, jamais renvoyé au client.
    const correlationId = randomUUID();
    console.error('[CONTENT_ENGINE_ANALYZE_ERROR]', {
      correlationId,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { success: false, error: 'Erreur lors de l\'analyse' },
      { status: 500 }
    );
  }
});
