import HeroSection from '@/components/home/HeroSection';
import CategoryGrid from '@/components/home/CategoryGrid';
import ProductGrid from '@/components/home/ProductGrid';
import StorySection from '@/components/home/StorySection';
import TrustEngagements from '@/components/home/TrustEngagements';
import PromoBanner from '@/components/home/PromoBanner';
import NewsletterSignup from '@/components/home/NewsletterSignup';
import HowItWorks from '@/components/home/HowItWorks';
import CtaSection from '@/components/home/CtaSection';
import { getNewProducts, getBestSellers, type HomeProduct } from '@/lib/supabase/queries';
import { isEligibleFeaturedProduct } from '@/lib/catalog/featured';
import type { Metadata } from 'next';
import { getAppUrl } from '@/lib/app-url';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Atémi — Beauté, soins et accessoires',
  description:
    'Perruques, extensions, soins capillaires, maquillage, soins du visage et du corps, parfums et accessoires sélectionnés auprès de vendeurs indépendants.',
  alternates: { canonical: `${getAppUrl()}/` },
};

async function safeGetProducts(
  fn: (limit: number) => Promise<HomeProduct[]>,
  limit: number
): Promise<HomeProduct[]> {
  try {
    return await fn(limit);
  } catch {
    return [];
  }
}

export default async function Home() {
  const [newProducts, bestSellers] = await Promise.all([
    safeGetProducts(getNewProducts, 8),
    safeGetProducts(getBestSellers, 8),
  ]);
  // Phase 6 §3.1: featured slot requires the explicit admin marker plus
  // beauty category, stock and a valid image (see lib/catalog/featured).
  const featuredProduct =
    newProducts.find(isEligibleFeaturedProduct) ??
    bestSellers.find(isEligibleFeaturedProduct);

  return (
    <main className="min-h-screen bg-atemi-ivory">
      <HeroSection featuredProduct={featuredProduct} />

      <CategoryGrid />

      <ProductGrid
        tagline="Juste arrivé"
        title="Nouveautés"
        products={newProducts}
        viewAllHref="/products"
      />

      <HowItWorks />

      <ProductGrid
        tagline="À explorer"
        title="À découvrir"
        products={bestSellers}
        viewAllHref="/products"
      />

      <StorySection />

      <PromoBanner />

      <TrustEngagements />

      <NewsletterSignup />

      <CtaSection />
    </main>
  );
}
