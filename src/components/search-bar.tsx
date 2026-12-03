'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useCallback, useTransition } from 'react';

export default function SearchBar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [isPending, startTransition] = useTransition();

  const handleSearch = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    if (query.trim()) {
      params.set('q', query.trim());
    } else {
      params.delete('q');
    }
    startTransition(() => {
      router.push(`/products?${params.toString()}`);
    });
  }, [query, searchParams, router]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSearch();
  };

  return (
    <form onSubmit={handleSubmit} className="relative mb-4 sm:mb-6">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <svg
            aria-hidden="true"
            className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-atemi-muted"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <label htmlFor="catalog-search" className="sr-only">Rechercher un produit</label>
          <input
            id="catalog-search"
            name="q"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un produit…"
            className="min-h-11 w-full rounded-atemi-md border border-atemi-sand bg-white py-2.5 pl-10 pr-3 text-sm text-atemi-charcoal placeholder:text-atemi-muted focus-visible:border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest sm:py-3 sm:pr-4 sm:text-base"
          />
        </div>
        <button
          type="submit"
          disabled={isPending}
          aria-label="Rechercher"
          className="min-h-11 rounded-atemi-md bg-atemi-forest px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-forest focus-visible:ring-offset-2 disabled:opacity-50 sm:px-5 sm:py-3 sm:text-base"
        >
          {isPending ? (
            <svg className="w-5 h-5 animate-spin motion-reduce:animate-none" fill="none" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <span className="hidden sm:inline">Rechercher</span>
          )}
          {isPending ? null : (
            <svg className="w-5 h-5 sm:hidden" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          )}
        </button>
      </div>
    </form>
  );
}
