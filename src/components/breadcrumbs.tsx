import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { getAppUrl } from '@/lib/app-url';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

// Use the same origin resolver as `metadataBase` so breadcrumb URLs and canonical
// URLs cannot disagree. Note: this component is also imported by client pages;
// only NEXT_PUBLIC_* variables exist in a browser bundle, so a preview relying on
// VERCEL_URL can differ after hydration. The server markup remains authoritative.
export default function Breadcrumbs({ items }: BreadcrumbsProps) {
  const baseUrl = getAppUrl();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.label,
      ...(item.href ? { item: `${baseUrl}${item.href}` } : {}),
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <nav aria-label="Fil d'Ariane" className="mb-4 flex flex-wrap items-center gap-1.5 text-sm text-atemi-muted sm:mb-6">
        <Link href="/" className="transition-colors hover:text-atemi-forest">
          Accueil
        </Link>
        {items.map((item, i) => (
          <span key={i} className="flex items-center gap-1.5">
            <ChevronRight className="size-3.5" aria-hidden="true" />
            {item.href ? (
              <Link href={item.href} className="transition-colors hover:text-atemi-forest">
                {item.label}
              </Link>
            ) : (
              <span className="font-medium text-atemi-charcoal">{item.label}</span>
            )}
          </span>
        ))}
      </nav>
    </>
  );
}
