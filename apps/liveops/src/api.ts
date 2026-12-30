export class LiveOpsApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

const TOKEN_STORAGE_KEY = 'mm_liveops_jwt_session';

export function getStoredAdminToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    else sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export async function adminFetch<T>(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const token = getStoredAdminToken();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';

  const fetchInit: RequestInit = {
    method: init.method ?? 'GET',
    headers,
  };
  if (init.body !== undefined) {
    fetchInit.body = JSON.stringify(init.body);
  }
  const res = await fetch(`/api${path}`, fetchInit);

  const data = (await res.json().catch(() => ({}))) as { message?: string } & T;
  if (!res.ok) {
    if (res.status === 401) setStoredAdminToken(null);
    throw new LiveOpsApiError(res.status, data.message ?? `Request failed (${res.status})`);
  }
  return data;
}
