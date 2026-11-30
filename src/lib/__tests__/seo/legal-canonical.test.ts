const environmentKeys = [
  'NEXT_PUBLIC_APP_URL',
  'VERCEL_ENV',
  'VERCEL_URL',
  'CONTEXT',
  'URL',
  'DEPLOY_PRIME_URL',
] as const;

const originalEnvironment = Object.fromEntries(
  environmentKeys.map((key) => [key, process.env[key]])
) as Record<(typeof environmentKeys)[number], string | undefined>;

describe('SEO UX-03 — canonical des pages légales', () => {
  afterAll(() => {
    for (const key of environmentKeys) {
      const value = originalEnvironment[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it.each([
    ['cgv', '/cgv'],
    ['politique-de-confidentialite', '/politique-de-confidentialite'],
  ])('%s expose un canonical absolu via getAppUrl()', async (route, path) => {
    for (const key of environmentKeys) delete process.env[key];
    process.env.NEXT_PUBLIC_APP_URL = 'https://atemi.example';
    jest.resetModules();

    const page = await import(`@/app/${route}/page`);

    expect(page.metadata.alternates?.canonical).toBe(`https://atemi.example${path}`);
  });
});
