import fs from 'fs';
import path from 'path';

const source = fs.readFileSync(
  path.join(process.cwd(), 'src/app/api/products/stock/route.ts'),
  'utf-8'
);

describe('BIZ-018 — vérification lecture seule du stock', () => {
  it('effectue uniquement une lecture de disponibilité', () => {
    expect(source).toContain(".from('products')");
    expect(source).toContain(".select('id, name, stock')");
    expect(source).toContain('.single()');
  });

  it('ne réserve, ne décrémente et ne modifie aucun stock', () => {
    expect(source).not.toMatch(/\.(update|upsert|insert|delete|rpc)\s*\(/);
    expect(source).not.toMatch(/reserve|reservation|decrement|stock\s*=\s*stock/i);
  });
});
