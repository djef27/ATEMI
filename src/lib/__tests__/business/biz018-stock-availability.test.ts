import fs from 'fs';
import path from 'path';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

describe('BIZ-018 — contrôle stock aligné sur la RPC', () => {
  it('/api/products/stock ignore les produits inactifs et supprimés', () => {
    const route = read('src/app/api/products/stock/route.ts');

    expect(route).toMatch(/\.eq\(\s*'status'\s*,\s*'active'\s*\)/);
    expect(route).toMatch(/\.is\(\s*'deleted_at'\s*,\s*null\s*\)/);
  });
});
