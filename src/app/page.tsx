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
import type { Metadata } from 'next';
import { getAppUrl } from '@/lib/app-url';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Atémi — La marketplace des talents africains',
  description:
    'Atémi — créations et vendeurs d’Afrique : mode, beauté et accessoires, au Bénin.',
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
  const featuredProduct =
    newProducts.find((product) => product.image_url && product.stock > 0) ??
    bestSellers.find((product) => product.image_url && product.stock > 0);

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
