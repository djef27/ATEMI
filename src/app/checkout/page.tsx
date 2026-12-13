'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '@/hooks/use-cart';
import { useAuth } from '@/contexts/auth-context';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Loader2, AlertTriangle, ShoppingBag } from 'lucide-react';
import { formatPrice } from '@/lib/utils';
import { normalizeCity } from '@/lib/delivery-zones';
import { checkoutCustomerFieldsSchema } from '@/lib/validations';
import { readApiJson } from '@/lib/api-response';
import PhoneInput, { PhoneCountry, getFullPhoneNumber, AFRICAN_COUNTRIES } from '@/components/PhoneInput';
import { groupCountriesByContinent } from '@/lib/geography';
import type { GeographyCountry, GeographyCity, GeographySubdivision } from '@/lib/geography';
import { useGeographyCities, useGeographyCountries, useGeographyRegions } from '@/hooks/use-geography';

type CheckoutCustomerField = keyof typeof checkoutCustomerFieldsSchema.shape;

function isCheckoutCustomerField(value: unknown): value is CheckoutCustomerField {
  return value === 'customer_name' ||
    value === 'customer_phone' ||
    value === 'customer_whatsapp' ||
    value === 'customer_email' ||
    value === 'delivery_address' ||
    value === 'delivery_city' ||
    value === 'customer_notes';
}

interface DeliveryZone {
  id: string;
  name: string;
  fee: number;
  city: string;
}

interface CityInfo {
  name: string;
  min_fee: number;
  zones_count: number;
  region_code?: string | null;
}

interface StockIssue {
  product_id: string;
  name: string;
  requested: number;
  available: number;
}

interface CartQuoteLine {
  product_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  available_stock: number;
}

interface CartQuoteData {
  items: CartQuoteLine[];
  subtotal: number;
  delivery: {
    required: boolean;
    zone_id: string | null;
    zone_name: string | null;
    city: string | null;
    country: string | null;
    fee: number;
  };
  delivery_fee: number;
  total: number;
  currency: string;
  payment_model: 'full_payment';
  deposit_rate: number;
  deposit_amount: number;
  remaining_amount: number;
  stock_changed: boolean;
  stock_issues: Array<StockIssue & { reason?: string }>;
  warnings: string[];
  quoted_at: string;
}

interface PaymentMethod {
  id: string;
  displayName: string;
}

const OTHER_DELIVERY_CITIES_REGION = '__other_configured_cities__';
const CHECKOUT_LABEL_CLASS = 'mb-1 block text-sm font-medium text-atemi-charcoal';
const CHECKOUT_INPUT_CLASS = 'w-full rounded-atemi-md border border-atemi-sand bg-white px-4 py-3 text-atemi-charcoal shadow-sm transition-colors placeholder:text-atemi-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40 disabled:cursor-not-allowed disabled:bg-atemi-ivory';
const CHECKOUT_SEARCH_CLASS = `${CHECKOUT_INPUT_CLASS} mb-2 py-2.5`;

function generateIdempotencyToken(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function CheckoutPage() {
  const cartState = useCart();
  const { getVendorId } = cartState;
  // Phase 4 §4.2: persisted cart items only render after mount so the first
  // client render matches the server HTML (no React #418 divergence).
  const [cartMounted, setCartMounted] = useState(false);
  useEffect(() => {
    setCartMounted(true);
  }, []);
  const items = useMemo(() => (cartMounted ? cartState.items : []), [cartMounted, cartState.items]);
  const { user, profile } = useAuth();
  const router = useRouter();
  const countryCatalog = useGeographyCountries();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry | null>(null);
  const [phoneCountryManuallySelected, setPhoneCountryManuallySelected] = useState(false);
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('BJ');
  const [countrySearch, setCountrySearch] = useState('');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const geographyRegions = useGeographyRegions(country);
  const geographyCities = useGeographyCities(
    country,
    region === OTHER_DELIVERY_CITIES_REGION ? '' : region,
    !geographyRegions.error &&
      (Boolean(region && region !== OTHER_DELIVERY_CITIES_REGION) ||
        (!geographyRegions.loading && geographyRegions.data.length === 0))
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [deliveryRequired, setDeliveryRequired] = useState(true);
  const [deliveryZoneId, setDeliveryZoneId] = useState<string | null>(null);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [deliveryZonesLoading, setDeliveryZonesLoading] = useState(false);
  const [deliveryZonesError, setDeliveryZonesError] = useState<string | null>(null);
  const [deliveryZonesRetry, setDeliveryZonesRetry] = useState(0);
  const [deliveryZonesKey, setDeliveryZonesKey] = useState('');
  const [deliveryCities, setDeliveryCities] = useState<CityInfo[]>([]);
  const [deliveryCitiesLoading, setDeliveryCitiesLoading] = useState(false);
  const [deliveryCitiesError, setDeliveryCitiesError] = useState<string | null>(null);
  const [deliveryCitiesRetry, setDeliveryCitiesRetry] = useState(0);
  const [regionSearch, setRegionSearch] = useState('');
  const [citySearch, setCitySearch] = useState('');
  const [zoneSearch, setZoneSearch] = useState('');
  const [paymentMethodsLoading, setPaymentMethodsLoading] = useState(true);
  const [paymentMethodsError, setPaymentMethodsError] = useState<string | null>(null);
  const [paymentMethodsRetry, setPaymentMethodsRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<CheckoutCustomerField, string>>>({});
  const [loading, setLoading] = useState(false);
  const [stockIssues, setStockIssues] = useState<StockIssue[]>([]);
  const [stockCheckLoading, setStockCheckLoading] = useState(items.length > 0);
  const [stockCheckError, setStockCheckError] = useState<string | null>(null);
  const [stockCheckRetry, setStockCheckRetry] = useState(0);
  // BIZ-002: devis serveur autoritatif. Le panier n'est qu'une photographie ;
  // les prix affichés et le montant à payer viennent de /api/cart/quote.
  const [quote, setQuote] = useState<CartQuoteData | null>(null);
  const [quoteSignature, setQuoteSignature] = useState('');
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(items.length > 0);
  const [quoteRetry, setQuoteRetry] = useState(0);
  const errorRef = useRef<HTMLDivElement>(null);

  // Idempotency: reuse the SAME key for a given order payload so that a
  // double-tap or a retry after a network error is deduplicated server-side
  // (no duplicate orders). A new key is minted only when the payload changes,
  // so a genuinely edited cart can still place a new order.
  const orderSignature = useMemo(
    () =>
      JSON.stringify({
        items: items.map((i) => [i.product_id, i.quantity]),
        fullName,
        phone,
        email,
        address,
        city,
        country,
        paymentMethod,
        deliveryRequired,
        deliveryZoneId,
      }),
    [
      items,
      fullName,
      phone,
      email,
      address,
      city,
      country,
      paymentMethod,
      deliveryRequired,
      deliveryZoneId,
    ]
  );
  const idempotencyTokenRef = useRef<string>(generateIdempotencyToken());
  useEffect(() => {
    idempotencyTokenRef.current = generateIdempotencyToken();
  }, [orderSignature]);

  const vendorId = getVendorId();
  const countryGroups = useMemo(
    () => groupCountriesByContinent(countryCatalog.data.filter((item) => {
      const query = normalizeCity(countrySearch);
      const callingCodeQuery = countrySearch.replace(/\D/g, '');
      return !query ||
        normalizeCity(item.name).includes(query) ||
        normalizeCity(item.internationalName).includes(query) ||
        item.code.toLowerCase().includes(query) ||
        (callingCodeQuery.length > 0 && item.callingCode.includes(callingCodeQuery));
    })),
    [countryCatalog.data, countrySearch]
  );
  const phoneCountries = useMemo<PhoneCountry[]>(
    () => countryCatalog.data
      .filter((item) => item.callingCode.length > 0)
      .map((item: GeographyCountry) => ({
        code: item.code,
        name: item.name,
        internationalName: item.internationalName,
        callingCode: item.callingCode,
        flag: item.flag,
        mask: AFRICAN_COUNTRIES.find((countryOption) => countryOption.code === item.code)?.mask,
      })),
    [countryCatalog.data]
  );
  useEffect(() => {
    if (!phoneCountryManuallySelected) {
      setPhoneCountry(phoneCountries.find((item) => item.code === country) || null);
    }
  }, [country, phoneCountries, phoneCountryManuallySelected]);
  const knownRegionCodes = useMemo(
    () => new Set(geographyRegions.data.map((item) => item.code)),
    [geographyRegions.data]
  );
  const hasUnmappedDeliveryCities = deliveryCities.some(
    (deliveryCity) => !deliveryCity.region_code || !knownRegionCodes.has(deliveryCity.region_code)
  );
  const availableRegions = useMemo<GeographySubdivision[]>(() => [
    ...geographyRegions.data,
    ...(geographyRegions.data.length > 0 && hasUnmappedDeliveryCities
      ? [{
          code: OTHER_DELIVERY_CITIES_REGION,
          name: 'Autres villes desservies (division non référencée)',
        }]
      : []),
  ], [geographyRegions.data, hasUnmappedDeliveryCities]);
  const availableCities = useMemo(() => {
    const geographicCities = geographyCities.data.map((city: GeographyCity) => ({
      name: city.name,
      min_fee: 0,
      zones_count: 0,
      region_code: city.regionCode,
    }));
    const configuredCities = availableRegions.length > 0
      ? deliveryCities.filter((deliveryCity) => region === OTHER_DELIVERY_CITIES_REGION
        ? !deliveryCity.region_code || !knownRegionCodes.has(deliveryCity.region_code)
        : deliveryCity.region_code === region)
      : deliveryCities;
    const citiesByName = new Map<string, CityInfo>();

    for (const city of [...geographicCities, ...configuredCities]) {
      const key = normalizeCity(city.name);
      const existing = citiesByName.get(key);
      citiesByName.set(key, existing
        ? {
            ...existing,
            min_fee: city.zones_count > 0 ? city.min_fee : existing.min_fee,
            zones_count: Math.max(existing.zones_count, city.zones_count),
          }
        : city);
    }

    return Array.from(citiesByName.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [availableRegions.length, deliveryCities, geographyCities.data, knownRegionCodes, region]);

  // Pre-fill form when auth profile loads (async)
  useEffect(() => {
    if (profile?.full_name && !fullName) setFullName(profile.full_name);
    if (profile?.phone && !phone && phoneCountries.length > 0) {
      const rawPhone = profile.phone.trim();
      const digits = rawPhone.replace(/\D/g, '');
      const matchingCountries = rawPhone.startsWith('+')
        ? phoneCountries
          .filter((item) => digits.startsWith(item.callingCode))
          .sort((left, right) => right.callingCode.length - left.callingCode.length)
        : [];
      const longestPrefix = matchingCountries[0]?.callingCode;
      const inferredCountries = matchingCountries.filter((item) => item.callingCode === longestPrefix);
      if (inferredCountries.length === 1 && longestPrefix) {
        setPhoneCountry(inferredCountries[0]);
        setPhoneCountryManuallySelected(true);
        setPhone(digits.slice(longestPrefix.length));
      } else {
        setPhone(digits);
      }
    }
    if (user?.email && !email) setEmail(user.email);
  }, [profile, user, fullName, phone, email, phoneCountries]);

  const knownCity = availableCities.find(
    (c) => normalizeCity(c.name) === normalizeCity(city)
  );
  const normalizedRegionSearch = normalizeCity(regionSearch);
  const filteredRegions = useMemo(() => {
    if (!normalizedRegionSearch) return availableRegions;

    const matchingCityRegionCodes = new Set<string>();
    let searchMatchesOtherRegion = false;
    for (const deliveryCity of deliveryCities) {
      if (!normalizeCity(deliveryCity.name).includes(normalizedRegionSearch)) continue;
      if (deliveryCity.region_code && knownRegionCodes.has(deliveryCity.region_code)) {
        matchingCityRegionCodes.add(deliveryCity.region_code);
      } else {
        searchMatchesOtherRegion = true;
      }
    }

    return availableRegions.filter((item) =>
      item.code === region ||
      normalizeCity(item.name).includes(normalizedRegionSearch) ||
      matchingCityRegionCodes.has(item.code) ||
      (item.code === OTHER_DELIVERY_CITIES_REGION && searchMatchesOtherRegion)
    );
  }, [availableRegions, deliveryCities, knownRegionCodes, normalizedRegionSearch, region]);

  // Load only cities with active delivery zones for the selected country.
  useEffect(() => {
    const controller = new AbortController();
    setDeliveryCities([]);
    setDeliveryCitiesLoading(true);
    setDeliveryCitiesError(null);
    fetch(`/api/delivery-zones?cities=1&country=${encodeURIComponent(country)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await readApiJson<{ success: boolean; data: CityInfo[] }>(
          response,
          'Impossible de charger les villes desservies.'
        );
        if (!Array.isArray(result.data)) {
          throw new Error('La réponse des villes desservies est invalide.');
        }
        return result.data;
      })
      .then(setDeliveryCities)
      .catch((fetchError: unknown) => {
        if ((fetchError as { name?: string }).name !== 'AbortError') {
          setDeliveryCities([]);
          setDeliveryCitiesError(
            fetchError instanceof Error
              ? fetchError.message
              : 'Impossible de charger les villes desservies.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDeliveryCitiesLoading(false);
      });
    return () => controller.abort();
  }, [country, deliveryCitiesRetry]);

  // Fetch delivery zones
  useEffect(() => {
    const requestKey = `${country}:${normalizeCity(city)}`;
    if (!deliveryRequired || !city.trim()) {
      setDeliveryZones([]);
      setDeliveryZonesKey(requestKey);
      setDeliveryZoneId(null);
      setDeliveryZonesLoading(false);
      setDeliveryZonesError(null);
      return;
    }
    const controller = new AbortController();
    setDeliveryZonesLoading(true);
    setDeliveryZonesError(null);
    const timeoutId = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/delivery-zones?city=${encodeURIComponent(city.trim())}&country=${encodeURIComponent(country)}`,
          { signal: controller.signal }
        );
        const result = await readApiJson<{ success: boolean; data: DeliveryZone[] }>(
          response,
          'Impossible de vérifier la zone de livraison.'
        );
        if (!Array.isArray(result.data)) {
          throw new Error('La réponse des zones de livraison est invalide.');
        }

        setDeliveryZonesKey(requestKey);
        setDeliveryZones(result.data);
        setDeliveryZoneId((prev) => {
          if (prev && !result.data.some((z) => z.id === prev)) {
            return result.data.length === 1 ? result.data[0].id : null;
          }
          return prev || (result.data.length === 1 ? result.data[0].id : null);
        });
      } catch (fetchError) {
        if ((fetchError as { name?: string }).name !== 'AbortError') {
          setDeliveryZonesKey(requestKey);
          setDeliveryZones([]);
          setDeliveryZoneId(null);
          setDeliveryZonesError(
            fetchError instanceof Error
              ? fetchError.message
              : 'Impossible de vérifier la zone de livraison. Réessayez.'
          );
        }
      } finally {
        if (!controller.signal.aborted) setDeliveryZonesLoading(false);
      }
    }, 400);
    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [city, country, deliveryRequired, deliveryZonesRetry]);

  const currentDeliveryZonesKey = `${country}:${normalizeCity(city)}`;
  const currentDeliveryZones = deliveryZonesKey === currentDeliveryZonesKey ? deliveryZones : [];
  const currentDeliveryZonesLoading = deliveryRequired && city.trim() &&
    (deliveryZonesLoading || deliveryZonesKey !== currentDeliveryZonesKey);
  const currentDeliveryZonesError = deliveryZonesKey === currentDeliveryZonesKey
    ? deliveryZonesError
    : null;

  // Validate stock on mount
  useEffect(() => {
    if (items.length === 0) {
      setStockIssues([]);
      setStockCheckError(null);
      setStockCheckLoading(false);
      return;
    }

    const controller = new AbortController();
    setStockCheckLoading(true);
    setStockCheckError(null);
    fetch('/api/products/stock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: items.map((i) => ({ product_id: i.product_id, quantity: i.quantity })) }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await readApiJson<{ success: boolean; issues: StockIssue[] }>(
          response,
          'Impossible de vérifier le stock.'
        );
        if (!Array.isArray(result.issues)) {
          throw new Error('La réponse de vérification du stock est invalide.');
        }
        return result.issues;
      })
      .then(setStockIssues)
      .catch((fetchError: unknown) => {
        if ((fetchError as { name?: string }).name !== 'AbortError') {
          setStockIssues([]);
          setStockCheckError(
            fetchError instanceof Error ? fetchError.message : 'Impossible de vérifier le stock.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setStockCheckLoading(false);
      });
    return () => controller.abort();
  }, [items, stockCheckRetry]);

  const quoteRequestBody = useMemo(() => ({
    items: items.map((item) => ({ product_id: item.product_id, quantity: item.quantity })),
    delivery_required: deliveryRequired,
    delivery_zone_id: deliveryZoneId,
    country,
    city: city.trim() || null,
  }), [items, deliveryRequired, deliveryZoneId, country, city]);
  const quoteRequestSignature = JSON.stringify(quoteRequestBody);

  // BIZ-002 / PAY-007 : on ne fait jamais confiance aux prix du panier client.
  // Seuls les identifiants et les quantités sont envoyés ; le serveur relit
  // les prix produits et les frais de livraison dans la base.
  useEffect(() => {
    if (items.length === 0) {
      setQuote(null);
      setQuoteSignature('');
      setQuoteError(null);
      setQuoteLoading(false);
      return;
    }

    const controller = new AbortController();
    setQuote(null);
    setQuoteError(null);
    setQuoteLoading(true);

    void (async () => {
      try {
        const response = await fetch('/api/cart/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(quoteRequestBody),
          signal: controller.signal,
        });
        const result = await readApiJson<{ success: boolean; data: CartQuoteData }>(
          response,
          'Impossible de calculer le devis.'
        );
        if (!result.data || typeof result.data.total !== 'number' || !Array.isArray(result.data.items)) {
          throw new Error('La réponse du devis est invalide.');
        }
        if (!controller.signal.aborted) {
          setQuote(result.data);
          setQuoteSignature(quoteRequestSignature);
        }
      } catch (quoteFetchError) {
        if ((quoteFetchError as { name?: string }).name !== 'AbortError' && !controller.signal.aborted) {
          setQuoteError(
            quoteFetchError instanceof Error ? quoteFetchError.message : 'Devis indisponible.'
          );
        }
      } finally {
        if (!controller.signal.aborted) setQuoteLoading(false);
      }
    })();

    return () => controller.abort();
  }, [items.length, quoteRequestBody, quoteRequestSignature, quoteRetry]);

  const currentQuote = quoteSignature === quoteRequestSignature ? quote : null;
  const selectedZone = currentDeliveryZones.find((z) => z.id === deliveryZoneId);
  const deliveryFee = currentQuote?.delivery_fee ?? 0;
  const deliveryLabel = currentQuote?.delivery?.zone_name || selectedZone?.name;
  const quoteLineByProductId = new Map(
    (currentQuote?.items || []).map((line) => [line.product_id, line])
  );
  const priceChanged = Boolean(currentQuote && currentQuote.items.some((line) => {
    const localItem = items.find((item) => item.product_id === line.product_id);
    return localItem && localItem.selling_price !== line.unit_price;
  }));

  useEffect(() => {
    if (!error) return;
    errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    errorRef.current?.focus({ preventScroll: true });
  }, [error]);

  const focusFirstFieldError = (errors: Partial<Record<CheckoutCustomerField, string>>) => {
    const orderedFields: Array<{ field: CheckoutCustomerField; id: string }> = [
      { field: 'customer_name', id: 'fullName' },
      { field: 'customer_email', id: 'email' },
      { field: 'customer_phone', id: 'phone' },
      { field: 'delivery_city', id: 'city' },
      { field: 'delivery_address', id: 'address' },
    ];
    for (const { field, id } of orderedFields) {
      if (!errors[field]) continue;
      const element = document.getElementById(id);
      if (!element) continue;
      element.focus();
      if (typeof element.scrollIntoView === 'function') {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setPaymentMethodsLoading(true);
    setPaymentMethodsError(null);
    fetch(`/api/payment/methods?country=${country}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await readApiJson<{
          success: boolean;
          data?: { paymentMethods?: PaymentMethod[] };
        }>(response, 'Moyens de paiement indisponibles.');
        if (!Array.isArray(result.data?.paymentMethods)) {
          throw new Error('La réponse des moyens de paiement est invalide.');
        }
        return result.data.paymentMethods;
      })
      .then((methods) => {
        setPaymentMethods(methods);
        setPaymentMethod((current) => methods.some((method) => method.id === current) ? current : methods[0]?.id || '');
      })
      .catch((fetchError: unknown) => {
        if ((fetchError as { name?: string }).name !== 'AbortError') {
          setPaymentMethods([]);
          setPaymentMethod('');
          setPaymentMethodsError(
            fetchError instanceof Error
              ? fetchError.message
              : 'Impossible de charger les moyens de paiement. Réessayez.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setPaymentMethodsLoading(false);
      });
    return () => controller.abort();
  }, [country, paymentMethodsRetry]);

  if (items.length === 0) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-atemi-ivory px-4 py-16">
        <div className="w-full max-w-xl rounded-atemi-xl border border-atemi-sand/70 bg-white p-8 text-center shadow-atemi-card sm:p-12">
          <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-atemi-sand/50 text-atemi-terracotta-text">
            <ShoppingBag className="size-6" aria-hidden="true" />
          </div>
          <h1 className="font-atemiDisplay text-2xl font-semibold text-atemi-charcoal">Panier vide</h1>
          <p className="mb-6 mt-2 text-sm leading-6 text-atemi-muted">Ajoutez des produits avant de passer commande.</p>
          <Link href="/products" className="inline-flex items-center justify-center rounded-atemi-pill bg-atemi-charcoal px-6 py-3 font-semibold text-atemi-ivory transition-colors hover:bg-atemi-charcoal/90">
            Voir le catalogue
          </Link>
        </div>
      </main>
    );
  }

  if (!vendorId) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-atemi-ivory px-4 py-16">
        <div className="w-full max-w-xl rounded-atemi-xl border border-atemi-sand/70 bg-white p-8 text-center shadow-atemi-card sm:p-12">
          <h1 className="font-atemiDisplay text-2xl font-semibold text-atemi-charcoal">Erreur</h1>
          <p className="mt-2 text-sm leading-6 text-atemi-muted">Impossible d&apos;identifier le vendeur.</p>
        </div>
      </main>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const customerFields = checkoutCustomerFieldsSchema.safeParse({
      customer_name: fullName,
      customer_phone: phoneCountry ? getFullPhoneNumber(phone, phoneCountry) : phone,
      customer_whatsapp: null,
      customer_email: email.trim() || null,
      delivery_address: address.trim() || null,
      delivery_city: city.trim() || null,
      customer_notes: null,
    });

    if (!customerFields.success) {
      const validationErrors: Partial<Record<CheckoutCustomerField, string>> = {};
      for (const issue of customerFields.error.issues) {
        const field = issue.path[0];
        if (isCheckoutCustomerField(field)) {
          validationErrors[field] = issue.message;
        }
      }
      setFieldErrors(validationErrors);
      focusFirstFieldError(validationErrors);
      return;
    }
    if (deliveryRequired && !address.trim()) {
      const addressError = { delivery_address: 'L’adresse de livraison est requise.' };
      setFieldErrors(addressError);
      focusFirstFieldError(addressError);
      return;
    }
    if (deliveryRequired && countryCatalog.loading) {
      setError('Chargement de la liste des pays en cours. Veuillez patienter.');
      return;
    }
    if (deliveryRequired && countryCatalog.error) {
      setError(countryCatalog.error);
      return;
    }
    if (deliveryRequired && (geographyRegions.loading || deliveryCitiesLoading)) {
      setError('Chargement des régions et des localités en cours. Veuillez patienter.');
      return;
    }
    if (deliveryRequired && geographyRegions.error) {
      setError(geographyRegions.error);
      return;
    }
    if (deliveryRequired && geographyCities.loading) {
      setError('Chargement des villes de la région en cours. Veuillez patienter.');
      return;
    }
    if (deliveryRequired && geographyCities.error) {
      setError(geographyCities.error);
      return;
    }
    if (deliveryRequired && availableRegions.length === 0 && availableCities.length === 0) {
      setError(
        deliveryCitiesError ||
          'Aucune ville de référence ni zone de livraison n’est configurée pour ce pays. Choisissez le retrait ou contactez-nous.'
      );
      return;
    }
    if (deliveryRequired && geographyRegions.data.length > 0 && !region) {
      setError('Veuillez sélectionner une région ou un département.');
      return;
    }
    if (deliveryRequired && !city.trim()) {
      const cityError = { delivery_city: 'La ville est requise.' };
      setFieldErrors(cityError);
      focusFirstFieldError(cityError);
      return;
    }
    if (deliveryRequired && !availableCities.some((c) => normalizeCity(c.name) === normalizeCity(city))) {
      setError('Cette ville n\'est pas couverte pour la livraison dans ce pays. Modifiez la ville ou choisissez le retrait.');
      return;
    }
    if (deliveryRequired && currentDeliveryZonesLoading) { setError('Vérification de la zone de livraison en cours. Veuillez patienter.'); return; }
    if (deliveryRequired && currentDeliveryZonesError) { setError(currentDeliveryZonesError); return; }
    if (deliveryRequired && currentDeliveryZones.length > 0 && !deliveryZoneId) { setError('Veuillez sélectionner une zone de livraison'); return; }
    if (deliveryRequired && city.trim() && currentDeliveryZones.length === 0 && !deliveryZoneId) { setError('Aucune zone de livraison disponible pour cette ville. Modifiez la ville ou choisissez le retrait.'); return; }
    if (quoteLoading) { setError('Calcul du montant en cours. Veuillez patienter.'); return; }
    if (!currentQuote) {
      setError('Le montant exact n’a pas pu être vérifié. Réessayez le calcul avant de passer commande.');
      return;
    }
    if (stockCheckLoading) { setError('Vérification du stock en cours. Veuillez patienter.'); return; }
    if (stockCheckError) { setError(stockCheckError); return; }
    if (currentQuote.stock_changed || stockIssues.length > 0) {
      setError('Les stocks ont changé. Modifiez votre panier avant de poursuivre.');
      return;
    }
    if (paymentMethodsLoading) { setError('Chargement du moyen de paiement en cours. Veuillez patienter.'); return; }
    if (paymentMethodsError) { setError(paymentMethodsError); return; }
    if (!paymentMethod) { setError('Aucun moyen de paiement disponible pour ce pays.'); return; }

    setLoading(true);

    // Payload-stable idempotency token (minted once per distinct order payload,
    // reused on retry / double-tap so the server can dedupe — see ref above).
    const idempotencyToken = idempotencyTokenRef.current;

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `order-${idempotencyToken}`,
        },
        body: JSON.stringify({
          customer_name: fullName.trim(),
          customer_phone: phoneCountry ? getFullPhoneNumber(phone, phoneCountry) : phone.trim(),
          customer_email: email.trim() || null,
          delivery_address: address.trim() || null,
          delivery_city: city.trim() || null,
          items: items.map((item) => ({ product_id: item.product_id, quantity: item.quantity })),
          customer_whatsapp: null,
          delivery_zone_id: deliveryZoneId || null,
          delivery_required: deliveryRequired,
          customer_notes: null,
          country,
          payment_method: paymentMethod,
        }),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        const serverField = result?.field;
        if (isCheckoutCustomerField(serverField) && typeof result?.error === 'string') {
          setFieldErrors({ [serverField]: result.error });
        } else {
          setError(
            result?.error ||
              `La commande n’a pas pu être créée (erreur ${response.status}). Vérifiez vos informations et réessayez.`
          );
        }
        setLoading(false);
        return;
      }

      const data = result.data;
      if (
        data &&
        typeof data === 'object' &&
        'order_id' in data &&
        typeof data.order_number === 'string' &&
        typeof data.tracking_token === 'string'
      ) {
        const orderNum = data.order_number;
        const trackingToken = data.tracking_token;
        router.replace(
          `/paiement?order=${encodeURIComponent(orderNum)}&token=${encodeURIComponent(trackingToken)}` +
          `&country=${encodeURIComponent(country)}&payment_method=${encodeURIComponent(paymentMethod)}`
        );
      } else {
        setError('Réponse inattendue du serveur');
        setLoading(false);
      }
    } catch {
      setError('Une erreur inattendue est survenue');
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-atemi-ivory font-atemiBody">
      <section className="relative isolate overflow-hidden border-b border-atemi-sand/70 bg-atemi-sand/45">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-[26rem] lg:block xl:w-[32rem]">
          <Image
            src="/images/editorial/checkout-motif.svg"
            alt=""
            fill
            priority
            sizes="(min-width: 1280px) 512px, 416px"
            className="object-contain object-center opacity-80"
          />
        </div>
        <div className="relative mx-auto max-w-7xl px-4 pb-6 pt-4 sm:px-6 sm:pb-7 sm:pt-5">
          <Link href="/cart" className="inline-flex min-h-10 items-center gap-2 text-sm text-atemi-muted transition-colors hover:text-atemi-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Retour au panier
          </Link>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-atemi-terracotta-text">
                Une dernière étape
              </p>
              <h1 className="font-atemiDisplay text-2xl font-semibold tracking-tight text-atemi-charcoal sm:text-3xl">
                Passer la commande
              </h1>
              <p className="mt-1.5 max-w-xl text-sm leading-6 text-atemi-muted">
                Confirmez vos informations pour finaliser votre commande.
              </p>
            </div>
            <div className="hidden items-center gap-2 rounded-atemi-pill border border-atemi-sand bg-atemi-ivory/80 px-4 py-2.5 text-sm text-atemi-charcoal sm:flex">
              <span aria-hidden="true" className="size-2 rounded-full bg-atemi-terracotta" />
              Aucun compte requis
            </div>
          </div>

          <ol aria-label="Progression de la commande" className="mt-5 grid grid-cols-3 gap-2 rounded-atemi-xl border border-atemi-sand bg-atemi-ivory/80 p-2.5 sm:gap-4 sm:p-3">
            <li className="flex items-center gap-2.5 text-atemi-muted sm:gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-atemi-sand text-xs font-semibold">01</span>
              <span className="text-xs font-medium sm:text-sm">Panier</span>
            </li>
            <li aria-current="step" className="flex items-center gap-2.5 text-atemi-charcoal sm:gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-atemi-charcoal text-xs font-semibold text-atemi-ivory">02</span>
              <span className="text-xs font-semibold sm:text-sm">Commande</span>
            </li>
            <li className="flex items-center gap-2.5 text-atemi-muted sm:gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-atemi-sand text-xs font-semibold">03</span>
              <span className="text-xs font-medium sm:text-sm">Paiement</span>
            </li>
          </ol>
        </div>
      </section>

      <div className="relative mx-auto max-w-7xl px-4 py-8 pb-16 sm:px-6 lg:py-10">
        {/* Stock warnings */}
        {stockCheckLoading && (
          <p role="status" aria-live="polite" className="mb-4 rounded-atemi-lg border border-atemi-sand bg-white p-4 text-sm text-atemi-muted shadow-atemi-card">
            Vérification du stock…
          </p>
        )}
        {stockIssues.length > 0 && (
          <div role="alert" className="mb-4 rounded-atemi-lg border border-atemi-sand bg-atemi-sand/45 p-4 text-sm text-atemi-terracotta-text">
            <div className="flex items-center gap-2 font-medium mb-2">
              <AlertTriangle className="size-4" aria-hidden="true" />
              Problème de stock
            </div>
            {stockIssues.map((issue) => (
              <p key={issue.product_id}>
                {issue.name} — demandé: {issue.requested}, disponible: {issue.available}
              </p>
            ))}
          </div>
        )}
        {stockCheckError && (
          <div role="alert" className="mb-4 rounded-atemi-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <p>{stockCheckError}</p>
            <button type="button" onClick={() => setStockCheckRetry((attempt) => attempt + 1)} className="mt-2 font-medium underline">
              Réessayer
            </button>
          </div>
        )}

        {/* BIZ-003: le devis serveur compare le stock réel au snapshot du panier. */}
        {currentQuote?.stock_changed && (
          <div role="alert" className="mb-4 rounded-atemi-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <div className="mb-2 flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4" aria-hidden="true" />
              Les stocks ont changé depuis l’ajout au panier
            </div>
            {currentQuote.stock_issues.map((issue) => (
              <p key={issue.product_id}>
                {issue.name} — demandé: {issue.requested}, disponible: {issue.available}
              </p>
            ))}
            {currentQuote.warnings.map((warning, index) => (
              <p key={`${warning}-${index}`}>{warning}</p>
            ))}
            <p className="mt-2">Modifiez votre panier avant de poursuivre.</p>
          </div>
        )}

        {/* BIZ-002: prix produits mis à jour depuis la photographie du panier. */}
        {priceChanged && (
          <div role="alert" className="mb-4 rounded-atemi-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <div className="mb-2 flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4" aria-hidden="true" />
              Écart de prix détecté
            </div>
            <p>Le prix de vos articles a changé. Le résumé et le montant à payer ont été recalculés à partir du devis serveur.</p>
            <ul className="mt-2 space-y-1">
              {currentQuote?.items.map((line) => {
                const localItem = items.find((item) => item.product_id === line.product_id);
                if (!localItem || localItem.selling_price === line.unit_price) return null;
                return (
                  <li key={line.product_id}>
                    {line.name} : {formatPrice(localItem.selling_price)} → {formatPrice(line.unit_price)} (mis à jour)
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {quoteError && (
          <div role="alert" className="mb-4 rounded-atemi-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <p>{quoteError}</p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setQuoteRetry((attempt) => attempt + 1);
              }}
              className="mt-2 font-semibold underline underline-offset-2"
            >
              Réessayer le calcul
            </button>
          </div>
        )}

        {error && (
          <div
            ref={errorRef}
            role="alert"
            aria-live="assertive"
            tabIndex={-1}
            className="mb-4 rounded-atemi-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.8fr)] lg:gap-8">
            <div className="space-y-6">
            {/* Personal info */}
            <div className="rounded-atemi-xl border border-atemi-sand/70 bg-white p-5 shadow-atemi-card sm:p-7">
              <div className="mb-6">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-atemi-terracotta-text">Vos coordonnées</p>
                <h2 className="mt-1 font-atemiDisplay text-xl font-semibold text-atemi-charcoal">Informations personnelles</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="fullName" className={CHECKOUT_LABEL_CLASS}>Nom complet *</label>
                  <input id="fullName" name="name" type="text" autoComplete="name" required value={fullName} onChange={(e) => {
                    setFullName(e.target.value);
                    setFieldErrors((current) => ({ ...current, customer_name: undefined }));
                  }}
                    aria-invalid={Boolean(fieldErrors.customer_name)}
                    aria-describedby={fieldErrors.customer_name ? 'fullName-error' : undefined}
                    className={`${CHECKOUT_INPUT_CLASS} ${fieldErrors.customer_name ? 'border-rose-300 focus-visible:ring-rose-400' : ''}`}
                    placeholder="Prénom et Nom" />
                  {fieldErrors.customer_name && <p id="fullName-error" className="mt-1.5 text-sm text-rose-600" role="alert">{fieldErrors.customer_name}</p>}
                </div>
                <div>
                  <label htmlFor="email" className={CHECKOUT_LABEL_CLASS}>Email (facultatif)</label>
                  <input id="email" name="email" type="email" autoComplete="email" spellCheck={false} value={email} onChange={(e) => {
                    setEmail(e.target.value);
                    setFieldErrors((current) => ({ ...current, customer_email: undefined }));
                  }}
                    aria-invalid={Boolean(fieldErrors.customer_email)}
                    aria-describedby={fieldErrors.customer_email ? 'email-error' : undefined}
                    className={`${CHECKOUT_INPUT_CLASS} ${fieldErrors.customer_email ? 'border-rose-300 focus-visible:ring-rose-400' : ''}`}
                    placeholder="email@exemple.com" />
                  {fieldErrors.customer_email && <p id="email-error" className="mt-1.5 text-sm text-rose-600" role="alert">{fieldErrors.customer_email}</p>}
                </div>
                <div>
                  <PhoneInput
                    className="atemi-phone-input"
                    id="phone"
                    name="tel"
                    label="Téléphone"
                    value={phone}
                    onChange={(val, c) => {
                      setPhone(val);
                      setPhoneCountry(c);
                      setFieldErrors((current) => ({ ...current, customer_phone: undefined }));
                    }}
                    country={phoneCountry?.code}
                    onCountryChange={(selectedCountry) => {
                      setPhoneCountry(selectedCountry);
                      setPhoneCountryManuallySelected(true);
                    }}
                    countries={phoneCountries.length > 0 ? phoneCountries : AFRICAN_COUNTRIES}
                    required
                    error={fieldErrors.customer_phone}
                    autoComplete="tel"
                    helperText={`Indicatif +${phoneCountry?.callingCode || '229'} — saisissez le numéro local.`}
                  />
                </div>
              </div>
            </div>

            {/* Delivery */}
            <div className="rounded-atemi-xl border border-atemi-sand/70 bg-white p-5 shadow-atemi-card sm:p-7">
              <div className="mb-5">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-atemi-terracotta-text">Options de commande</p>
                <h2 className="mt-1 font-atemiDisplay text-xl font-semibold text-atemi-charcoal">Livraison et paiement</h2>
              </div>
              <div className="flex items-center gap-4 mb-4">
                <label className="flex items-center gap-2">
                  <input type="radio" name="deliveryMethod" value="delivery" checked={deliveryRequired} onChange={() => setDeliveryRequired(true)} className="accent-atemi-charcoal focus-visible:ring-atemi-terracotta/40" />
                  <span className="text-sm text-atemi-charcoal">Livraison à domicile</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="deliveryMethod" value="pickup" checked={!deliveryRequired} onChange={() => setDeliveryRequired(false)} className="accent-atemi-charcoal focus-visible:ring-atemi-terracotta/40" />
                  <span className="text-sm text-atemi-charcoal">Retrait</span>
                </label>
              </div>

              {/* Payment country and method */}
              <div className="mt-6 border-t border-atemi-sand/70 pt-6">
                <h3 className="mb-4 font-atemiDisplay text-lg font-semibold text-atemi-charcoal">Paiement</h3>
                <label htmlFor="country-search" className={CHECKOUT_LABEL_CLASS}>Rechercher un pays</label>
                <input
                  id="country-search"
                  type="search"
                  autoComplete="off"
                  value={countrySearch}
                  onChange={(event) => setCountrySearch(event.target.value)}
                  disabled={countryCatalog.loading || Boolean(countryCatalog.error)}
                  placeholder="Nom, code ISO ou indicatif"
                  className={CHECKOUT_SEARCH_CLASS}
                />
                <label htmlFor="country" className={CHECKOUT_LABEL_CLASS}>Pays *</label>
                <select id="country" name="country" autoComplete="country" value={country}
                  disabled={countryCatalog.loading || Boolean(countryCatalog.error)}
                  onChange={(e) => {
                  const nextCountry = e.target.value;
                  setCountry(nextCountry);
                  setCountrySearch('');
                  setRegion('');
                  setCity('');
                  setRegionSearch('');
                  setCitySearch('');
                  setZoneSearch('');
                  setDeliveryCities([]);
                  setDeliveryZones([]);
                  setDeliveryZonesKey('');
                  setDeliveryZoneId(null);
                  setError(null);
                  setFieldErrors((current) => ({ ...current, delivery_city: undefined }));
                }}
                  className={CHECKOUT_INPUT_CLASS}>
                  {countryCatalog.loading && <option value={country}>Chargement des pays…</option>}
                  {countryGroups.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.countries.map((locationCountry) => (
                        <option key={locationCountry.code} value={locationCountry.code}>{locationCountry.name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {countryCatalog.error && (
                  <p role="alert" className="mt-1.5 text-sm text-rose-600">
                    {countryCatalog.error}{' '}
                    <button type="button" onClick={countryCatalog.retry} className="underline">Réessayer</button>
                  </p>
                )}
                {!countryCatalog.loading && !countryCatalog.error && countryGroups.length === 0 && (
                  <p role="status" className="mt-1.5 text-sm text-atemi-muted">Aucun pays ne correspond à cette recherche.</p>
                )}
                <div className="mt-4">
                  <p className={`${CHECKOUT_LABEL_CLASS} mb-2`}>Moyen disponible *</p>
                  {paymentMethodsLoading ? (
                    <p role="status" aria-live="polite" className="rounded-atemi-md bg-atemi-ivory p-3 text-sm text-atemi-muted">
                      Chargement des moyens de paiement…
                    </p>
                  ) : paymentMethodsError ? (
                    <div role="alert" className="text-sm text-rose-700 bg-rose-50 p-3 rounded-lg">
                      <p>{paymentMethodsError}</p>
                      <button
                        type="button"
                        onClick={() => setPaymentMethodsRetry((attempt) => attempt + 1)}
                        className="mt-2 font-medium underline underline-offset-2"
                      >
                        Réessayer
                      </button>
                    </div>
                  ) : paymentMethods.length === 0 ? (
                    <p role="status" aria-live="polite" className="rounded-atemi-md bg-atemi-sand/45 p-3 text-sm text-atemi-terracotta-text">
                      Aucun moyen n&apos;est configuré pour ce pays.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {paymentMethods.map((method) => (
                        <label key={method.id} className="flex cursor-pointer items-center gap-3 rounded-atemi-md border border-atemi-sand/70 p-3 transition-colors hover:bg-atemi-ivory">
                          <input type="radio" name="paymentMethod" value={method.id} checked={paymentMethod === method.id}
                            onChange={() => setPaymentMethod(method.id)} className="accent-atemi-charcoal focus-visible:ring-atemi-terracotta/40" />
                          <span className="text-sm text-atemi-charcoal">{method.displayName}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {deliveryRequired && (
                <div className="space-y-4">
                  {geographyRegions.loading && (
                    <p role="status" aria-live="polite" className="rounded-atemi-md bg-atemi-ivory p-3 text-sm text-atemi-muted">
                      Chargement des régions de ce pays…
                    </p>
                  )}
                  {geographyRegions.error && (
                    <div role="alert" className="text-sm text-rose-700 bg-rose-50 p-3 rounded-lg">
                      <p>{geographyRegions.error}</p>
                      <button type="button" onClick={geographyRegions.retry} className="mt-2 font-medium underline">
                        Réessayer
                      </button>
                    </div>
                  )}
                  {!geographyRegions.loading && !geographyRegions.error && geographyRegions.data.length === 0 && (
                    <p role="status" className="rounded-atemi-md bg-atemi-ivory p-3 text-sm text-atemi-muted">
                      Aucune subdivision n’est référencée pour ce pays. Vous pouvez sélectionner une ville directement.
                    </p>
                  )}
                  {availableRegions.length > 0 && (
                    <div>
                      <label htmlFor="region-search" className={CHECKOUT_LABEL_CLASS}>Rechercher un département ou une ville</label>
                      <input id="region-search" type="search" value={regionSearch} onChange={(e) => setRegionSearch(e.target.value)}
                        placeholder="Ex. Littoral ou Cotonou" className={CHECKOUT_SEARCH_CLASS} />
                      <label htmlFor="region" className={CHECKOUT_LABEL_CLASS}>Région / Département *</label>
                      <select id="region" name="region" autoComplete="address-level1" required value={region} onChange={(e) => {
                        setRegion(e.target.value);
                        setRegionSearch('');
                        setCity('');
                        setCitySearch('');
                        setZoneSearch('');
                        setDeliveryZones([]);
                        setDeliveryZonesKey('');
                        setDeliveryZoneId(null);
                        setError(null);
                        setFieldErrors((current) => ({ ...current, delivery_city: undefined }));
                      }}
                        className={CHECKOUT_INPUT_CLASS}>
                        <option value="">Sélectionnez une région</option>
                        {filteredRegions.map((item) => (
                            <option key={item.code} value={item.code}>{item.name}</option>
                          ))}
                      </select>
                      {normalizedRegionSearch && filteredRegions.length === 0 && (
                        <p role="status" className="mt-1.5 text-sm text-atemi-muted">
                          Aucun département ni ville ne correspond à cette recherche.{' '}
                          <button type="button" onClick={() => setRegionSearch('')} className="font-medium text-atemi-charcoal underline underline-offset-2">
                            Effacer
                          </button>
                        </p>
                      )}
                    </div>
                  )}
                  {geographyRegions.data.length > 0 && !region && !geographyRegions.loading && !geographyRegions.error && (
                    <p role="status" className="text-sm text-atemi-muted">
                      Sélectionnez une région pour charger ses villes.
                    </p>
                  )}
                  {((geographyRegions.data.length === 0 &&
                    !geographyRegions.loading &&
                    !geographyRegions.error) || Boolean(region)) && (
                    <>
                      {geographyCities.loading && (
                        <p role="status" aria-live="polite" className="rounded-atemi-md bg-atemi-ivory p-3 text-sm text-atemi-muted">
                          Chargement des villes…
                        </p>
                      )}
                      {geographyCities.error && (
                        <div role="alert" className="text-sm text-rose-700 bg-rose-50 p-3 rounded-lg">
                          <p>{geographyCities.error}</p>
                          <button type="button" onClick={geographyCities.retry} className="mt-2 font-medium underline">
                            Réessayer
                          </button>
                        </div>
                      )}
                      {!geographyCities.loading && !geographyCities.error && availableCities.length > 0 ? (
                    <div>
                      <label htmlFor="city-search" className={CHECKOUT_LABEL_CLASS}>Rechercher une ville</label>
                      <input id="city-search" type="search" value={citySearch} onChange={(e) => setCitySearch(e.target.value)}
                        placeholder="Rechercher une ville"
                        className={CHECKOUT_SEARCH_CLASS} />
                      <label htmlFor="city" className={CHECKOUT_LABEL_CLASS}>Ville *</label>
                      <select id="city" name="address-level2" autoComplete="address-level2" required value={city}
                        disabled={geographyCities.loading || Boolean(geographyCities.error)}
                        onChange={(e) => {
                          setCity(e.target.value);
                          setZoneSearch('');
                          setDeliveryZones([]);
                          setDeliveryZonesKey('');
                          setDeliveryZoneId(null);
                          setFieldErrors((current) => ({ ...current, delivery_city: undefined }));
                        }}
                        aria-invalid={Boolean(fieldErrors.delivery_city)}
                        aria-describedby={fieldErrors.delivery_city ? 'city-error' : undefined}
                        className={`${CHECKOUT_INPUT_CLASS} ${fieldErrors.delivery_city ? 'border-rose-300 focus-visible:ring-rose-400' : ''}`}>
                        <option value="">Sélectionnez une ville</option>
                        {availableCities
                          .filter((item) =>
                            item.name === city ||
                            normalizeCity(item.name).includes(normalizeCity(citySearch))
                          )
                          .map((item) => (
                            <option key={normalizeCity(item.name)} value={item.name}>{item.name}</option>
                          ))}
                      </select>
                      {availableCities.filter((item) =>
                        normalizeCity(item.name).includes(normalizeCity(citySearch))
                      ).length === 0 && (
                        <p role="status" className="mt-1.5 text-sm text-atemi-muted">Aucune ville ne correspond à cette recherche.</p>
                      )}
                      {fieldErrors.delivery_city && <p id="city-error" className="mt-1.5 text-sm text-rose-600" role="alert">{fieldErrors.delivery_city}</p>}
                      {knownCity && currentDeliveryZones.length > 0 && (
                        <p role="status" aria-live="polite" className="mt-1.5 flex items-start gap-2 rounded-atemi-md border border-atemi-sand bg-atemi-sand/45 p-2.5 text-sm text-atemi-charcoal">
                          <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-atemi-terracotta" />
                          Livraison disponible à {knownCity.name} — à partir de {formatPrice(knownCity.min_fee)} selon la zone.
                        </p>
                      )}
                    </div>
                      ) : !geographyCities.loading && !geographyCities.error && !deliveryCitiesLoading && (
                        <p role="status" className="rounded-atemi-md bg-atemi-sand/45 p-3 text-sm text-atemi-terracotta-text">
                          Aucune ville n’est référencée ou desservie dans cette région. Choisissez une autre région ou le retrait.
                        </p>
                      )}
                      {deliveryCitiesError && !deliveryCitiesLoading && (
                        <p role="alert" className="text-sm text-rose-700 bg-rose-50 p-3 rounded-lg">
                          {deliveryCitiesError}{' '}
                          <button type="button" onClick={() => setDeliveryCitiesRetry((attempt) => attempt + 1)}
                            className="font-medium underline">Réessayer</button>
                        </p>
                      )}
                    </>
                  )}
                  <div>
                    <label htmlFor="address" className={CHECKOUT_LABEL_CLASS}>Adresse complète *</label>
                    <textarea id="address" name="street-address" autoComplete="street-address" required rows={2} value={address} onChange={(e) => {
                      setAddress(e.target.value);
                      setFieldErrors((current) => ({ ...current, delivery_address: undefined }));
                    }}
                      aria-invalid={Boolean(fieldErrors.delivery_address)}
                      aria-describedby={fieldErrors.delivery_address ? 'address-error' : undefined}
                      className={`${CHECKOUT_INPUT_CLASS} resize-none ${fieldErrors.delivery_address ? 'border-rose-300 focus-visible:ring-rose-400' : ''}`}
                      placeholder="Rue, quartier, point de repère (ex: en face de la pharmacie du quartier)" />
                    {fieldErrors.delivery_address && <p id="address-error" className="mt-1.5 text-sm text-rose-600" role="alert">{fieldErrors.delivery_address}</p>}
                  </div>
                  {currentDeliveryZones.length > 0 && (
                    <div>
                      <label htmlFor="zone-search" className={CHECKOUT_LABEL_CLASS}>Zone de livraison</label>
                      <input id="zone-search" type="search" value={zoneSearch}
                        onChange={(e) => setZoneSearch(e.target.value)}
                        placeholder="Rechercher un quartier ou une zone"
                        className={CHECKOUT_SEARCH_CLASS} />
                      <div className="space-y-2">
                        {currentDeliveryZones
                          .filter((zone) => normalizeCity(zone.name).includes(normalizeCity(zoneSearch)))
                          .map((zone) => (
                          <label key={zone.id} className="flex cursor-pointer items-center gap-3 rounded-atemi-md border border-atemi-sand/70 p-3 transition-colors hover:bg-atemi-ivory">
                            <input type="radio" name="deliveryZone" value={zone.id} checked={deliveryZoneId === zone.id}
                              onChange={() => setDeliveryZoneId(zone.id)} className="accent-atemi-charcoal focus-visible:ring-atemi-terracotta/40" />
                            <div className="flex-1">
                              <span className="text-sm font-medium text-atemi-charcoal">{zone.name}</span>
                              <span className="ml-2 text-sm text-atemi-muted">— {formatPrice(zone.fee)}</span>
                            </div>
                          </label>
                        ))}
                        {currentDeliveryZones.filter((zone) =>
                          normalizeCity(zone.name).includes(normalizeCity(zoneSearch))
                        ).length === 0 && (
                          <p role="status" className="text-sm text-atemi-muted">Aucune zone ne correspond à cette recherche.</p>
                        )}
                      </div>
                    </div>
                  )}
                  {city.trim() && currentDeliveryZonesLoading && (
                    <p role="status" aria-live="polite" className="rounded-atemi-md bg-atemi-ivory p-3 text-sm text-atemi-muted">
                      Vérification des zones de livraison…
                    </p>
                  )}
                  {city.trim() && currentDeliveryZonesError && !currentDeliveryZonesLoading && (
                    <div role="alert" className="text-sm text-rose-700 bg-rose-50 p-3 rounded-lg">
                      <p>{currentDeliveryZonesError}</p>
                      <button
                        type="button"
                        onClick={() => setDeliveryZonesRetry((attempt) => attempt + 1)}
                        className="mt-2 font-medium underline underline-offset-2"
                      >
                        Réessayer
                      </button>
                    </div>
                  )}
                  {city.trim() && !currentDeliveryZonesLoading && !currentDeliveryZonesError && currentDeliveryZones.length === 0 && (
                    <p className="rounded-atemi-md bg-atemi-sand/45 p-3 text-sm text-atemi-terracotta-text">
                      Aucune zone de livraison disponible pour cette ville. Modifiez la ville ou choisissez le retrait.
                    </p>
                  )}
                </div>
              )}
            </div>

            </div>

            {/* Summary */}
            <aside className="lg:sticky lg:top-28">
            <div className="rounded-atemi-xl border border-atemi-sand bg-atemi-sand/45 p-5 shadow-atemi-card sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-atemi-terracotta-text">Votre sélection</p>
              <h2 className="mb-6 mt-1 font-atemiDisplay text-xl font-semibold text-atemi-charcoal">Résumé de la commande</h2>
              <div className="mb-6 max-h-[34rem] space-y-4 overflow-y-auto pr-1 text-sm">
                {items.map((item) => {
                  const lineTotal = quoteLineByProductId.get(item.product_id)?.line_total;
                  const imageSrc = item.image || '/images/placeholders/product.svg';
                  return (
                    <div key={item.product_id} className="flex items-center gap-3">
                      <div className="relative block size-12 shrink-0 overflow-hidden rounded-atemi-md border border-atemi-sand/70 bg-atemi-ivory sm:size-14">
                        <Image
                          src={imageSrc}
                          alt=""
                          fill
                          unoptimized={imageSrc.toLowerCase().endsWith('.svg')}
                          sizes="(max-width: 640px) 48px, 56px"
                          className="object-cover"
                        />
                      </div>
                      <span className="min-w-0 flex-1 text-atemi-muted">{item.name} × {item.quantity}</span>
                      <span className="shrink-0 font-medium text-atemi-charcoal">
                        {typeof lineTotal === 'number'
                          ? formatPrice(lineTotal)
                          : quoteLoading ? 'Calcul…' : '—'}
                      </span>
                    </div>
                  );
                })}
                <div className="flex justify-between border-t border-atemi-sand/70 pt-4">
                  <span className="text-atemi-muted">Sous-total</span>
                  <span className="font-medium text-atemi-charcoal">
                    {currentQuote ? formatPrice(currentQuote.subtotal) : quoteLoading ? 'Calcul…' : '—'}
                  </span>
                </div>
                {deliveryRequired && deliveryFee > 0 && (
                  <div className="flex justify-between text-atemi-muted">
                    <span>Frais de livraison ({deliveryLabel})</span>
                    <span>{formatPrice(deliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-atemi-sand/70 pt-4 text-atemi-charcoal">
                  <span className="font-semibold">Total à payer intégralement</span>
                  <span className="font-bold text-lg">
                    {currentQuote ? formatPrice(currentQuote.total) : quoteLoading ? 'Calcul…' : '—'}
                  </span>
                </div>
              </div>

              <button type="submit" disabled={loading || quoteLoading || !currentQuote || stockCheckLoading || Boolean(stockCheckError) || stockIssues.length > 0 || Boolean(currentQuote?.stock_changed) || paymentMethodsLoading || Boolean(currentDeliveryZonesLoading)}
                className="flex w-full items-center justify-center gap-2 rounded-atemi-pill bg-atemi-charcoal px-5 py-3.5 font-semibold text-atemi-ivory transition-colors hover:bg-atemi-charcoal/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atemi-terracotta/40 focus-visible:ring-offset-2 focus-visible:ring-offset-atemi-ivory disabled:cursor-not-allowed disabled:opacity-50">
                {loading ? (
                  <span role="status" aria-live="polite" className="flex items-center gap-2"><Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />Redirection vers le paiement…</span>
                ) : (
                  `Payer intégralement ${currentQuote ? formatPrice(currentQuote.total) : '—'}`
                )}
              </button>

              {!user && (
                <p className="mt-4 text-center text-xs leading-5 text-atemi-muted">
                  Vous pourrez créer un compte après votre commande pour retrouver votre historique.
                </p>
              )}
            </div>
            </aside>
          </div>
        </form>
      </div>
    </main>
  );
}
