// Résolution serveur d'une livraison à partir d'une adresse libre.
//
// Le checkout ne collecte qu'un seul champ « adresse », alors que le RPC
// `create_order` exige `delivery_city` + `delivery_zone_id`. Ce module dérive
// les deux côté serveur, et sert de source unique pour :
//   - POST /api/orders      (frais réellement facturés)
//   - POST /api/cart/quote  (frais affichés au checkout)
// Les deux routes doivent donc obtenir le même résultat pour la même adresse.

import { normalizeCity } from './delivery-zones';

export interface DeliveryZoneRow {
  id: string;
  country: string;
  city: string;
  zone_name: string;
  delivery_fee: number | string;
}

export type DeliveryResolution =
  | { ok: true; city: string; zone: DeliveryZoneRow }
  | { ok: false; reason: 'city_not_found'; message: string };

export const CITY_NOT_FOUND_MESSAGE =
  'Nous ne trouvons pas de ville desservie dans votre adresse. ' +
  'Ajoutez le nom de votre ville (ex. Cotonou, Abomey-Calavi, Porto-Novo).';

/** Forme compacte sans caractères non alphanumériques (« Abomey-Calavi » → « abomeycalavi »). */
function squash(input: string): string {
  return input.replace(/[^a-z0-9]/g, '');
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** true si `term` apparaît comme mot dans `text` (les deux déjà normalisés). */
function containsTerm(text: string, term: string): boolean {
  if (!term) return false;
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`).test(text);
}

/** true si `term` apparaît dans `text` après compaction (gère « Abomey Calavi »). */
function containsSquashed(textSquashed: string, termSquashed: string): boolean {
  return termSquashed.length >= 4 && textSquashed.includes(termSquashed);
}

/**
 * Choisit la canditate la plus longue (donc la plus précise) présente dans
 * l'adresse. « Abomey » ne peut pas l'emporter sur « Abomey-Calavi ».
 */
function pickLongestMatch(
  candidates: string[],
  addressNorm: string,
  addressSquashed: string
): string | null {
  const matches = candidates.filter(
    (candidate) =>
      containsTerm(addressNorm, candidate) ||
      containsSquashed(addressSquashed, squash(candidate))
  );
  if (matches.length === 0) return null;
  matches.sort((a, b) => b.length - a.length || a.localeCompare(b));
  return matches[0];
}

/**
 * Détermine la ville puis la zone de livraison.
 *
 * Ordre de résolution :
 *   1. ville écrite dans l'adresse (sinon ville fournie par le client) ;
 *   2. zone explicitement choisie par le client (si elle appartient à la ville) ;
 *   3. zone dont le nom apparaît dans l'adresse ;
 *   4. zone la moins chère de la ville (défaut déterministe).
 *
 * Règle 4 : le tarif affiché au quote et le tarif facturé par le RPC sont
 * calculés avec cette même fonction, donc jamais divergents.
 */
export function resolveDeliveryZone(input: {
  address?: string | null;
  providedCity?: string | null;
  providedZoneId?: string | null;
  zones: DeliveryZoneRow[];
}): DeliveryResolution {
  const addressNorm = normalizeCity(input.address || '');
  const addressSquashed = squash(addressNorm);

  const cities = [...new Set(input.zones.map((zone) => normalizeCity(zone.city)))];
  const city =
    pickLongestMatch(cities, addressNorm, addressSquashed) ??
    (input.providedCity && cities.includes(normalizeCity(input.providedCity))
      ? normalizeCity(input.providedCity)
      : null);

  if (!city) {
    return { ok: false, reason: 'city_not_found', message: CITY_NOT_FOUND_MESSAGE };
  }

  const cityZones = input.zones.filter((zone) => normalizeCity(zone.city) === city);
  if (cityZones.length === 0) {
    return { ok: false, reason: 'city_not_found', message: CITY_NOT_FOUND_MESSAGE };
  }

  if (input.providedZoneId) {
    const chosen = cityZones.find((zone) => zone.id === input.providedZoneId);
    if (chosen) return { ok: true, city: chosen.city, zone: chosen };
  }

  const named = pickLongestMatch(
    cityZones.map((zone) => normalizeCity(zone.zone_name)),
    addressNorm,
    addressSquashed
  );
  if (named) {
    const zone = cityZones.find((z) => normalizeCity(z.zone_name) === named);
    if (zone) return { ok: true, city: zone.city, zone };
  }

  const sorted = [...cityZones].sort(
    (a, b) =>
      Number(a.delivery_fee) - Number(b.delivery_fee) ||
      a.zone_name.localeCompare(b.zone_name)
  );
  return { ok: true, city: sorted[0].city, zone: sorted[0] };
}
