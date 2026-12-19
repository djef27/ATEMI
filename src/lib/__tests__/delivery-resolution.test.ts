import { resolveDeliveryZone, CITY_NOT_FOUND_MESSAGE, type DeliveryZoneRow } from '@/lib/delivery-resolution';

const ZONES: DeliveryZoneRow[] = [
  { id: 'z-cotonou-centre', country: 'BJ', city: 'Cotonou', zone_name: 'Centre-ville', delivery_fee: 1000 },
  { id: 'z-cotonou-fidjrosse', country: 'BJ', city: 'Cotonou', zone_name: 'Fidjrossè', delivery_fee: 2000 },
  { id: 'z-cotonou-agla', country: 'BJ', city: 'Cotonou', zone_name: 'Agla', delivery_fee: 2000 },
  { id: 'z-calavi-heve', country: 'BJ', city: 'Abomey-Calavi', zone_name: 'Calavi / Hêvié', delivery_fee: 2500 },
  { id: 'z-calavi-zinvie', country: 'BJ', city: 'Abomey-Calavi', zone_name: 'Zinvié', delivery_fee: 3500 },
  { id: 'z-abomey-centre', country: 'BJ', city: 'Abomey', zone_name: 'Centre', delivery_fee: 2500 },
];

describe('resolveDeliveryZone', () => {
  it('choisit la zone dont le nom figure dans l’adresse', () => {
    const result = resolveDeliveryZone({
      address: 'Lot 45, Fidjrossè, Cotonou, en face de la pharmacie',
      zones: ZONES,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.city).toBe('Cotonou');
      expect(result.zone.id).toBe('z-cotonou-fidjrosse');
      expect(result.zone.delivery_fee).toBe(2000);
    }
  });

  it('retombe sur la zone la moins chère de la ville quand aucun nom ne correspond', () => {
    const result = resolveDeliveryZone({ address: 'Rue 12.045, Cotonou', zones: ZONES });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.city).toBe('Cotonou');
      expect(result.zone.id).toBe('z-cotonou-centre');
    }
  });

  it('privilégie la ville la plus longue (Abomey-Calavi ≠ Abomey)', () => {
    const result = resolveDeliveryZone({ address: 'Quartier Zinvié, Abomey-Calavi', zones: ZONES });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.city).toBe('Abomey-Calavi');
      expect(result.zone.id).toBe('z-calavi-zinvie');
    }
  });

  it('gère les accents, la casse et les espaces (« abomey calavi »)', () => {
    const result = resolveDeliveryZone({ address: 'ABOMEY  calavi', zones: ZONES });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.city).toBe('Abomey-Calavi');
      expect(result.zone.id).toBe('z-calavi-heve');
    }
  });

  it('respecte une zone explicitement fournie par le client si elle appartient à la ville', () => {
    const result = resolveDeliveryZone({
      address: 'Cotonou',
      providedZoneId: 'z-cotonou-agla',
      zones: ZONES,
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.zone.id).toBe('z-cotonou-agla');
  });

  it('ignore une zone fournie qui appartient à une autre ville', () => {
    const result = resolveDeliveryZone({
      address: 'Cotonou',
      providedZoneId: 'z-calavi-zinvie',
      zones: ZONES,
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.city).toBe('Cotonou');
  });

  it('retombe sur la ville fournie par le client si l’adresse n’en contient aucune', () => {
    const result = resolveDeliveryZone({
      address: 'Rue 5.210, près du marché',
      providedCity: 'Abomey',
      zones: ZONES,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.city).toBe('Abomey');
      expect(result.zone.id).toBe('z-abomey-centre');
    }
  });

  it('refuse une adresse sans ville desservie avec un message exploitable', () => {
    const result = resolveDeliveryZone({ address: 'Derrière le grand arbre', zones: ZONES });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('city_not_found');
      expect(result.message).toBe(CITY_NOT_FOUND_MESSAGE);
    }
  });

  it('est déterministe : même adresse → même zone et même frais', () => {
    const address = 'Cotonou, quartier inconnu';
    const first = resolveDeliveryZone({ address, zones: ZONES });
    const second = resolveDeliveryZone({ address, zones: [...ZONES].reverse() });

    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(first.zone.id).toBe(second.zone.id);
      expect(first.zone.delivery_fee).toBe(second.zone.delivery_fee);
    }
  });
});
