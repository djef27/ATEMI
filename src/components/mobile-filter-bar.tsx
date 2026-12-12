'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useTransition } from 'react';
import { ChevronDown } from 'lucide-react';

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface MobileFilterBarProps {
  categories: Category[];
}

const SORT_OPTIONS = [
  { value: 'new', label: 'Nouveautés' },
  { value: 'best', label: 'Meilleures ventes' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix décroissant' },
  { value: 'name', label: 'Nom A-Z' },
];

export default function MobileFilterBar({ categories }: MobileFilterBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const currentCategory = searchParams.get('category') || '';
  const currentSort = searchParams.get('sort') || 'new';
  const currentAvailability = searchParams.get('availability') || '';

  const navigate = useCallback(
    (params: URLSearchParams) => {
      startTransition(() => {
        router.push(`/products?${params.toString()}`);
      });
    },
    [router, startTransition],
  );

  const selectCategory = useCallback(
    (slug: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('page');
      if (slug) {
        params.set('category', slug);
      } else {
        params.delete('category');
      }
      navigate(params);
    },
    [searchParams, navigate],
  );

  const selectSort = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('page');
      if (value === 'new') {
        params.delete('sort');
      } else {
        params.set('sort', value);
      }
      navigate(params);
    },
    [searchParams, navigate],
  );

  const selectAvailability = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('page');
      if (value === 'in-stock') {
        params.set('availability', value);
      } else {
        params.delete('availability');
      }
      navigate(params);
    },
    [searchParams, navigate],
  );

  const selectClass = 'min-h-11 w-full appearance-none truncate rounded-atemi-md border border-atemi-sand bg-white px-3 py-2.5 pr-9 text-sm font-semibold text-atemi-charcoal transition-colors hover:border-atemi-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest disabled:opacity-50';

  return (
    <div className="mb-4 grid gap-2">
      <div className="flex items-center gap-2">
      {/* Native selects provide arrows/Home/End/Escape keyboard navigation. */}
      <div className="relative min-w-0 flex-1">
        <label htmlFor="mobile-category-filter" className="sr-only">Catégorie</label>
        <select
          id="mobile-category-filter"
          value={currentCategory}
          disabled={isPending}
          onChange={(e) => selectCategory(e.target.value)}
          className={selectClass}
        >
          <option value="">Tout</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.slug}>{cat.name}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-atemi-forest" aria-hidden="true" />
      </div>

      <div className="relative min-w-0 flex-1">
        <label htmlFor="mobile-sort-filter" className="sr-only">Trier par</label>
        <select
          id="mobile-sort-filter"
          value={currentSort}
          disabled={isPending}
          onChange={(e) => selectSort(e.target.value)}
          className={selectClass}
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-atemi-forest" aria-hidden="true" />
      </div>
      </div>

      <div className="relative">
        <label htmlFor="mobile-availability-filter" className="sr-only">Disponibilité</label>
        <select
          id="mobile-availability-filter"
          value={currentAvailability}
          disabled={isPending}
          onChange={(e) => selectAvailability(e.target.value)}
          className={selectClass}
        >
          <option value="">Tous les produits</option>
          <option value="in-stock">En stock uniquement</option>
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-atemi-forest" aria-hidden="true" />
      </div>
    </div>
  );
}
