import fs from 'fs';
import path from 'path';
import { productCreateSchema, productUpdateSchema } from '@/lib/validations';

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf-8');

const VENDOR_ID = '550e8400-e29b-41d4-a716-446655440001';
const CATEGORY_ID = '550e8400-e29b-41d4-a716-446655440002';

const createPayload = {
  vendor_id: VENDOR_ID,
  category_id: CATEGORY_ID,
  name: 'Produit test',
  supplier_price: 1000,
  selling_price: 2000,
  stock: 3,
};

describe('BIZ-001 — modèle de paiement intégral (100 %)', () => {
  it('impose un taux de 100 % lors de la création', () => {
    const parsed = productCreateSchema.safeParse(createPayload);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.deposit_rate).toBe(100);
  });

  it('force tout taux valide à 100 % à la création et à la mise à jour', () => {
    for (const rate of [0, 50]) {
      const created = productCreateSchema.safeParse({ ...createPayload, deposit_rate: rate });
      expect(created.success).toBe(true);
      if (created.success) expect(created.data.deposit_rate).toBe(100);

      const updated = productUpdateSchema.safeParse({ deposit_rate: rate });
      expect(updated.success).toBe(true);
      if (updated.success) expect(updated.data.deposit_rate).toBe(100);
    }

    // La borne haute reste rejetée (invalidité métier), mais dès qu'elle est
    // valide, la valeur est normalisée en full_payment.
    expect(productCreateSchema.safeParse({ ...createPayload, deposit_rate: 150 }).success).toBe(false);
    expect(productUpdateSchema.safeParse({ deposit_rate: 150 }).success).toBe(false);
    expect(productUpdateSchema.safeParse({ deposit_rate: 100 }).success).toBe(true);
  });

  it('écrit deposit_rate=100, deposit_amount=prix et remaining_amount=0 dans les deux routes API', () => {
    for (const routePath of [
      'src/app/api/admin/produits/route.ts',
      'src/app/api/vendor/produits/route.ts',
    ]) {
      const source = read(routePath);
      expect(source).toMatch(/deposit_rate:\s*100/);
      expect(source).toMatch(/deposit_amount:\s*selling_price/);
      expect(source).toMatch(/remaining_amount:\s*0/);
    }
  });

  it('remplace les libellés acompte/solde dans l’interface vendeur', () => {
    const source = read('src/app/vendor/produits/page.tsx');
    expect(source).not.toContain('Acompte (%)');
    expect(source).not.toContain('Solde à la livraison');
    expect(source).toContain('Paiement intégral');
    expect(source).not.toMatch(/deposit_rate:\s*50/);
  });
});
