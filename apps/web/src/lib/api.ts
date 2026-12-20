import { healthResponseSchema, type HealthResponse } from '@life-tracker/contracts';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return 'http://localhost:4000/api/v1';
}

export async function fetchApiHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const url = `${getApiBaseUrl()}/health`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  const data: unknown = await response.json();
  const parsed = healthResponseSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(`Invalid health response (${response.status})`);
  }
  return parsed.data;
}
