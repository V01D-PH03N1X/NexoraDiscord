import type { MeDTO } from '@nexora/shared';
import { ApiRequestError, api, setCsrfToken } from '@/lib/api';

/** Lädt die Sitzung samt CSRF-Token; false ohne Anmeldung. Leitet anders als useMe nicht zur Anmeldung um. */
export async function loadSession(): Promise<boolean> {
  try {
    setCsrfToken((await api<MeDTO>('/me')).csrfToken);
    return true;
  } catch (e) {
    if (e instanceof ApiRequestError && e.status === 401) return false;
    throw e;
  }
}
