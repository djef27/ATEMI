jest.mock('@/lib/supabase/server', () => {
  const rows: Record<string, Array<Record<string, unknown>>> = {
    products: [
      { slug: 'robe-bleue', updated_at: '2026-01-01T00:00:00.000Z' },
      { slug: 'sac-en-cuir', updated_at: '2026-02-01T00:00:00.000Z' },
    ],
    categories: [{ slug: 'mode' }, { slug: 'beaute' }],
  };

  function makeQuery(table: string) {
    const query: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'not', 'limit', 'order', 'in']) {
      query[method] = jest.fn(() => query);
    }
    query.single = jest.fn(() => Promise.resolve({ data: rows[table]?.[0] ?? null, error: null }));
    query.then = (
      resolve: (value: unknown) => unknown,
      reject?: (reason: unknown) => unknown
    ) => Promise.resolve({ data: rows[table] ?? [], error: null }).then(resolve, reject);
    return query;
  }

  return {
    createPublicServerSupabaseClient: jest.fn(async () => ({
      from: (table: string) => makeQuery(table),
    })),
  };
});

describe('SEO UX-05 — sitemap', () => {
  const originalEnvironment = {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_URL: process.env.VERCEL_URL,
    CONTEXT: process.env.CONTEXT,
    URL: process.env.URL,
    DEPLOY_PRIME_URL: process.env.DEPLOY_PRIME_URL,
  };

  beforeEach(() => {
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_URL;
    delete process.env.CONTEXT;
    delete process.env.URL;
    delete process.env.DEPLOY_PRIME_URL;
    process.env.NEXT_PUBLIC_APP_URL = 'https://atemi.bj';
  });

  afterAll(() => {
    for (const [name, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('ne publie pas de /products?category=... sans canonical dédiée, mais conserve les produits', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    const urls = entries.map((entry) => String(entry.url));

    expect(urls).toContain('https://atemi.bj');
    expect(urls).toContain('https://atemi.bj/products');
    expect(urls).toContain('https://atemi.bj/products/robe-bleue');
    expect(urls).toContain('https://atemi.bj/products/sac-en-cuir');
    expect(urls.filter((url) => url.includes('category='))).toEqual([]);
  });

  it('ne contient aucune URL sensible ou paginée', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const urls = (await sitemap()).map((entry) => String(entry.url));

    for (const url of urls) {
      expect(url).not.toMatch(/\/cart|\/checkout|\/suivi|\/mon-compte/);
      expect(url).not.toContain('?');
    }
  });
});
