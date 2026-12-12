import { getHomeCategories, type HomeCategory } from '@/lib/supabase/queries';
import CategoryCard from './CategoryCard';
import SectionHeader from './SectionHeader';
import { ScrollReveal } from './ScrollReveal';

const BEAUTY_CATEGORY_PRIORITY = [
  'beaute',
  'perruques',
  'extensions',
  'cheveux',
  'maquillage',
  'soins-visage',
  'soins-du-visage',
  'soins-corps',
  'parfums',
  'onglerie',
  'accessoires-beaute',
  'accessoires',
  'bijoux',
  'sacs',
] as const;

function normalizeCategorySlug(slug: string): string {
  return slug
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function prioritizeBeautyCategories(categories: HomeCategory[]): HomeCategory[] {
  const rank = (slug: string) => {
    const index = BEAUTY_CATEGORY_PRIORITY.indexOf(normalizeCategorySlug(slug) as never);
    return index === -1 ? BEAUTY_CATEGORY_PRIORITY.length : index;
  };
  return [...categories].sort((a, b) => rank(a.slug) - rank(b.slug));
}

export default async function CategoryGrid() {
  let categories: HomeCategory[] = [];
  try {
    categories = prioritizeBeautyCategories(await getHomeCategories());
  } catch {
    return null;
  }

  if (categories.length === 0) return null;

  return (
    <section className="relative overflow-hidden bg-atemi-ivory py-16 sm:py-24">
      <div aria-hidden="true" className="absolute -right-28 top-10 size-72 rounded-full border border-atemi-forest/10 sm:size-[26rem]" />
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal>
          <SectionHeader
            tagline="Par catégorie"
            title="Des envies, des univers"
            description="Explorez les sélections réelles proposées par les vendeurs d’Atémi."
            align="center"
          />
        </ScrollReveal>

        <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {categories.map((cat, idx) => (
            <ScrollReveal key={cat.id} delay={idx * 100}>
              <CategoryCard
                name={cat.name}
                slug={cat.slug}
                imageUrl={cat.image_url}
              />
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
