import { ApiErrorSchema, type ApiError } from '@minimyths/contracts';
import { z } from 'zod';

export class CommunityApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly correlationId: string;
  public readonly retryable: boolean;

  constructor(status: number, apiError: ApiError) {
    super(apiError.message);
    this.name = 'CommunityApiError';
    this.status = status;
    this.code = apiError.code;
    this.correlationId = apiError.correlationId;
    this.retryable = apiError.retryable;
  }
}

export class OfflineError extends Error {
  constructor(message = 'Network unavailable') {
    super(message);
    this.name = 'OfflineError';
  }
}

const OFFLINE_CACHE_PREFIX = 'mm_ro_cache_v1:';

function writeReadCache(cacheKey: string, payload: unknown): void {
  try {
    localStorage.setItem(
      OFFLINE_CACHE_PREFIX + cacheKey,
      JSON.stringify({ savedAt: Date.now(), payload })
    );
  } catch {
    // Ignore quota errors in restricted WebViews
  }
}

export function readOfflineCache<T>(cacheKey: string, schema: z.ZodType<T>): T | null {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_PREFIX + cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; payload: unknown };
    return schema.parse(parsed.payload);
  } catch {
    return null;
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  onUnauthorized?: () => void;
}

export class CommunityApiClient {
  private baseUrl: string;
  private csrfToken: string | null = null;
  private onUnauthorized: (() => void) | undefined;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '/api').replace(/\/$/, '');
    this.onUnauthorized = options.onUnauthorized;
  }

  public setCsrfToken(token: string | null): void {
    this.csrfToken = token;
  }

  public getCsrfToken(): string | null {
    return this.csrfToken;
  }

  public async request<T>(
    path: string,
    schema: z.ZodType<T>,
    init: {
      method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      body?: unknown;
      headers?: Record<string, string>;
      cacheKey?: string;
      allowOfflineFallback?: boolean;
    } = {}
  ): Promise<T> {
    const method = init.method ?? 'GET';
    const isMutation = method !== 'GET';

    if (isMutation && typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new OfflineError('Cannot submit actions while offline.');
    }

    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(init.headers ?? {}),
    };

    if (init.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (isMutation && this.csrfToken) {
      headers['x-csrf-token'] = this.csrfToken;
    }

    const url = `${this.baseUrl}${path}`;
    let res: Response;
    try {
      const fetchInit: RequestInit = {
        method,
        credentials: 'include',
        headers,
      };
      if (init.body !== undefined) {
        fetchInit.body = JSON.stringify(init.body);
      }
      res = await fetch(url, fetchInit);
    } catch {
      if (!isMutation && init.allowOfflineFallback && init.cacheKey) {
        const cached = readOfflineCache(init.cacheKey, schema);
        if (cached !== null) {
          return cached;
        }
      }
      throw new OfflineError('Unable to reach Mini Myths Community servers.');
    }

    const text = await res.text();
    let json: unknown = {};
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        throw new CommunityApiError(res.status, {
          code: 'INVALID_JSON',
          message: 'Received unexpected server response.',
          correlationId: res.headers.get('x-correlation-id') ?? 'unknown',
          retryable: res.status >= 500,
        });
      }
    }

    if (!res.ok) {
      if (res.status === 401 && this.onUnauthorized) {
        this.onUnauthorized();
      }
      const parsedErr = ApiErrorSchema.safeParse(json);
      if (parsedErr.success) {
        throw new CommunityApiError(res.status, parsedErr.data);
      }
      throw new CommunityApiError(res.status, {
        code: 'HTTP_' + res.status,
        message: 'Request failed',
        correlationId: res.headers.get('x-correlation-id') ?? 'unknown',
        retryable: res.status >= 500,
      });
    }

    const validated = schema.parse(json);
    if (!isMutation && init.cacheKey) {
      writeReadCache(init.cacheKey, validated);
    }
    return validated;
  }
}
