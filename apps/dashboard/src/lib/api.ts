import type { ApiErrorBody } from '@nexora/shared';
import { t } from '@nexora/shared';

/** Alle Aufrufe laufen über denselben Ursprung (/api), damit das httpOnly-Session-Cookie greift. */
export const API_BASE = '/api';

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
  get isPremiumRequired() {
    return this.status === 402;
  }
}

let csrfToken: string | null = null;
export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const method = init.method ?? 'GET';
  const headers: Record<string, string> = { accept: 'application/json' };
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['x-csrf-token'] = csrfToken;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
    cache: 'no-store',
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : undefined;
  if (!res.ok) {
    const err = (data ?? {}) as Partial<ApiErrorBody>;
    throw new ApiRequestError(
      res.status,
      err.error ?? err.code ?? 'ERROR',
      err.message ?? t('Anfrage fehlgeschlagen ({status})', { status: res.status }),
      err.details,
    );
  }
  return data as T;
}

/** Fehlermeldungen inkl. Zod-Details lesbar machen. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiRequestError) {
    const issues = Array.isArray(e.details)
      ? (e.details as { path: (string | number)[]; message: string }[])
      : undefined;
    if (issues?.length)
      return `${e.message}: ${issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.') || t('Eingabe')} – ${i.message}`)
        .join('; ')}`;
    return e.message;
  }
  return e instanceof Error ? e.message : t('Unbekannter Fehler');
}

export const loginUrl = (next?: string) =>
  `${API_BASE}/auth/login${next ? `?next=${encodeURIComponent(next)}` : ''}`;
