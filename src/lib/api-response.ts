interface ApiResponse {
  success?: boolean;
  error?: string;
}

type JsonResponse = {
  headers: Pick<Headers, 'get'>;
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

export async function readApiJson<T extends ApiResponse>(
  response: JsonResponse,
  fallbackMessage: string
): Promise<T> {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('json')) {
    throw new Error(`${fallbackMessage} (HTTP ${response.status}, réponse serveur non JSON).`);
  }

  let result: T;
  try {
    result = await response.json() as T;
  } catch {
    throw new Error(`${fallbackMessage} (réponse JSON invalide).`);
  }

  if (!response.ok || result.success === false) {
    throw new Error(result.error || `${fallbackMessage} (HTTP ${response.status}).`);
  }

  return result;
}
