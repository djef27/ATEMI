import { isAtemiPublicPath } from '../atemi-public-routes';

describe('isAtemiPublicPath', () => {
  it('enables the ATEMI identity on public discovery pages', () => {
    expect(isAtemiPublicPath('/')).toBe(true);
    expect(isAtemiPublicPath('/products/robe-traditionnelle')).toBe(true);
    expect(isAtemiPublicPath('/comment-ca-marche')).toBe(true);
    expect(isAtemiPublicPath('/cart')).toBe(true);
    expect(isAtemiPublicPath('/checkout')).toBe(true);
  });

  it('keeps account, vendor, and admin areas on the legacy shell', () => {
    expect(isAtemiPublicPath('/mon-compte')).toBe(false);
    expect(isAtemiPublicPath('/vendor/produits')).toBe(false);
    expect(isAtemiPublicPath('/admin')).toBe(false);
  });
});
