import { generateRequestHash } from '@/lib/idempotency';

describe('payment idempotency request hashes', () => {
  it('distinguishes raw webhook payloads', () => {
    expect(generateRequestHash('{"id":"evt-1"}')).not.toBe(
      generateRequestHash('{"id":"evt-2"}')
    );
  });

  it('keeps object hashes independent of top-level property order', () => {
    expect(generateRequestHash({ order: 'A', country: 'BJ' })).toBe(
      generateRequestHash({ country: 'BJ', order: 'A' })
    );
  });

  it('keeps nested object keys stable without collapsing different nested values', () => {
    expect(generateRequestHash({ items: [{ id: 'one', quantity: 1 }] })).toBe(
      generateRequestHash({ items: [{ quantity: 1, id: 'one' }] })
    );
    expect(generateRequestHash({ items: [{ id: 'one', quantity: 1 }] })).not.toBe(
      generateRequestHash({ items: [{ id: 'two', quantity: 1 }] })
    );
  });
});
