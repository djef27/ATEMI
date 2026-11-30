import { readFileSync } from 'fs';
import { join } from 'path';
import { render } from '@testing-library/react';
import Breadcrumbs from '@/components/breadcrumbs';

const originalEnvironment = {
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  VERCEL_ENV: process.env.VERCEL_ENV,
  VERCEL_URL: process.env.VERCEL_URL,
  CONTEXT: process.env.CONTEXT,
  URL: process.env.URL,
  DEPLOY_PRIME_URL: process.env.DEPLOY_PRIME_URL,
};

function jsonLdFrom(container: HTMLElement) {
  const script = container.querySelector('script[type="application/ld+json"]');
  expect(script).not.toBeNull();
  return JSON.parse(script?.textContent || '{}');
}

describe('SEO UX-04 — fil d’Ariane', () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_URL;
    delete process.env.CONTEXT;
    delete process.env.URL;
    delete process.env.DEPLOY_PRIME_URL;
  });

  afterAll(() => {
    for (const [name, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('émet des URLs absolues même avec le fallback de développement', () => {
    const { container } = render(
      <Breadcrumbs
        items={[{ label: 'Catalogue', href: '/products' }, { label: 'Robe' }]}
      />
    );

    const jsonLd = jsonLdFrom(container);
    expect(jsonLd['@type']).toBe('BreadcrumbList');
    expect(jsonLd.itemListElement[0].item).toBe('http://localhost:3000/products');
    expect(jsonLd.itemListElement[1]).not.toHaveProperty('item');
  });

  it('suit getAppUrl() (et non seulement NEXT_PUBLIC_APP_URL) sur un preview Vercel', () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://atemi.bj';
    process.env.VERCEL_ENV = 'preview';
    process.env.VERCEL_URL = 'preview.atemi.app';

    const { container } = render(
      <Breadcrumbs items={[{ label: 'Catalogue', href: '/products' }]} />
    );

    expect(jsonLdFrom(container).itemListElement[0].item).toBe(
      'https://preview.atemi.app/products'
    );
  });

  it('importe et appelle getAppUrl dans breadcrumbs.tsx', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/components/breadcrumbs.tsx'),
      'utf8'
    ).replace(/\s+/g, ' ');
    expect(source).toContain("from '@/lib/app-url'");
    expect(source).toContain('getAppUrl()');
    expect(source).not.toContain('getJsonLdBaseUrl');
  });
});
