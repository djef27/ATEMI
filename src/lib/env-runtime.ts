/**
 * Detects whether the current runtime is the production environment.
 *
 * Production is defined by BOTH:
 *  - NODE_ENV === 'production' (build/runtime mode)
 *  - NEXT_PUBLIC_ATEMI_SUPABASE_ENV === 'production' (Supabase project choice)
 *
 * Sandbox and test runs (same build, different env) fall back to the
 * in-memory rate-limit store, so the checkout flow is not blocked by a
 * missing Upstash Redis dependency.
 */
export function isProductionRuntime(): boolean {
  const nodeEnv = process.env.NODE_ENV;
  const supabaseEnv = process.env.NEXT_PUBLIC_ATEMI_SUPABASE_ENV;
  return nodeEnv === 'production' && supabaseEnv === 'production';
}
