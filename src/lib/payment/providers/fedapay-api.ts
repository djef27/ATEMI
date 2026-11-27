export interface FedaPayTransaction {
  id: string;
  reference: string;
  status: string | null;
  paymentUrl: string | null;
  amount: number | null;
  currency: string | null;
  currencyId: number | null;
  customMetadata: Record<string, unknown> | null;
}

const FEDA_PAY_PHONE_FORMATS: Record<string, { callingCode: string; nationalLength: number }> = {
  BJ: { callingCode: '229', nationalLength: 8 },
  CI: { callingCode: '225', nationalLength: 10 },
  TG: { callingCode: '228', nationalLength: 8 },
};

function validateFedaPayPaymentUrl(value: string): string {
  let paymentUrl: URL;
  try {
    paymentUrl = new URL(value);
  } catch {
    throw new Error('FedaPay a retourné un lien de paiement invalide');
  }
  if (
    paymentUrl.protocol !== 'https:' ||
    (paymentUrl.hostname !== 'fedapay.com' && !paymentUrl.hostname.endsWith('.fedapay.com')) ||
    paymentUrl.username ||
    paymentUrl.password ||
    paymentUrl.port
  ) {
    throw new Error('FedaPay a retourné un lien de paiement non sécurisé ou non autorisé');
  }
  return paymentUrl.toString();
}

export function normalizeFedaPayPhone(phone: string, country: string): string | null {
  const format = FEDA_PAY_PHONE_FORMATS[country.toUpperCase()];
  if (!format) return null;

  let nationalNumber = phone.replace(/\D/g, '');
  if (nationalNumber.startsWith(format.callingCode)) {
    nationalNumber = nationalNumber.slice(format.callingCode.length);
  }
  if (country.toUpperCase() === 'BJ' && nationalNumber.startsWith('01') && nationalNumber.length === 10) {
    nationalNumber = nationalNumber.slice(2);
  } else if (country.toUpperCase() === 'BJ' && nationalNumber.startsWith('0') && nationalNumber.length === 9) {
    nationalNumber = nationalNumber.slice(1);
  }

  return nationalNumber.length === format.nationalLength ? nationalNumber : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseTransaction(payload: unknown): FedaPayTransaction {
  if (!isRecord(payload)) {
    throw new Error('FedaPay a retourné une transaction invalide');
  }

  const transaction = isRecord(payload['v1/transaction'])
    ? payload['v1/transaction']
    : payload;
  const id = transaction.id;
  const reference = transaction.reference;
  if (
    (typeof id !== 'number' && typeof id !== 'string') ||
    !/^\d+$/.test(String(id)) ||
    typeof reference !== 'string' ||
    !reference
  ) {
    throw new Error('FedaPay a retourné une référence de transaction invalide');
  }

  return {
    id: String(id),
    reference,
    status: typeof transaction.status === 'string' ? transaction.status : null,
    paymentUrl: typeof transaction.payment_url === 'string'
      ? validateFedaPayPaymentUrl(transaction.payment_url)
      : null,
    amount: typeof transaction.amount === 'number' && Number.isSafeInteger(transaction.amount)
      ? transaction.amount
      : null,
    currency: typeof transaction.currency === 'string'
      ? transaction.currency.toUpperCase()
      : isRecord(transaction.currency) && typeof transaction.currency.iso === 'string'
        ? transaction.currency.iso.toUpperCase()
        : null,
    currencyId: typeof transaction.currency_id === 'number'
      ? transaction.currency_id
      : null,
    customMetadata: isRecord(transaction.custom_metadata)
      ? transaction.custom_metadata
      : isRecord(transaction.metadata)
        ? transaction.metadata
        : null,
  };
}

async function requestFedaPay(
  path: string,
  apiSecret: string,
  baseUrl: string,
  init?: RequestInit
): Promise<unknown> {
  const response = await fetch(`${baseUrl}/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiSecret}`,
      ...(init?.headers || {}),
    },
  });
  if (!response.ok) {
    throw new Error(`FedaPay API a répondu avec le statut HTTP ${response.status}`);
  }
  return response.json();
}

export function getFedaPayBaseUrl(apiSecret: string): string {
  if (apiSecret.startsWith('sk_live_')) return 'https://api.fedapay.com';
  if (apiSecret.startsWith('sk_test_')) return 'https://sandbox-api.fedapay.com';
  throw new Error('La clé secrète FedaPay doit être une clé test ou live valide');
}

export async function createFedaPayTransaction(
  input: {
    apiSecret: string;
    baseUrl: string;
    body: Record<string, unknown>;
  }
): Promise<FedaPayTransaction> {
  const amount = input.body.amount;
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Le montant de transaction FedaPay doit être un nombre entier positif en XOF');
  }
  const currency = input.body.currency;
  if (!isRecord(currency) || typeof currency.iso !== 'string' || currency.iso.toUpperCase() !== 'XOF') {
    throw new Error('La devise de transaction FedaPay doit être XOF');
  }

  const payload = await requestFedaPay('/transactions', input.apiSecret, input.baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input.body),
  });
  return parseTransaction(payload);
}

export async function getFedaPayTransaction(
  transactionId: string,
  apiSecret: string,
  baseUrl: string
): Promise<FedaPayTransaction> {
  if (!/^\d+$/.test(transactionId)) {
    throw new Error('L’identifiant de transaction FedaPay est invalide');
  }
  const payload = await requestFedaPay(
    `/transactions/${encodeURIComponent(transactionId)}`,
    apiSecret,
    baseUrl
  );
  return parseTransaction(payload);
}

export async function createFedaPayPaymentUrl(
  transactionId: string,
  apiSecret: string,
  baseUrl: string
): Promise<string> {
  if (!/^\d+$/.test(transactionId)) {
    throw new Error('L’identifiant de transaction FedaPay est invalide');
  }
  const payload = await requestFedaPay(
    `/transactions/${encodeURIComponent(transactionId)}/token`,
    apiSecret,
    baseUrl,
    { method: 'POST' }
  );
  const url = isRecord(payload) ? payload.url : null;
  if (typeof url !== 'string') {
    throw new Error('FedaPay n’a pas retourné de lien de paiement');
  }

  return validateFedaPayPaymentUrl(url);
}
