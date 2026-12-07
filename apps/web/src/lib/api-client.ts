import type { ErrorCode } from '@krokos/shared';
import {
  API_BASE_PATH,
  HttpHeader,
  apiErrorSchema,
  paginationMetaSchema,
  type ApiIssue,
  type PaginationMeta,
} from '@krokos/shared';
import * as z from 'zod';

const ENVELOPE = z.object({ data: z.unknown() });
const PAGE_ENVELOPE = z.object({ data: z.array(z.unknown()), meta: paginationMetaSchema });

/**
 * Thin, typed fetch wrapper.
 *
 * - Every successful body is validated against the shared Zod schema, so a
 *   contract mismatch surfaces as one clear error instead of `undefined` deep
 *   inside a component.
 * - The staff access token lives only in this module's memory (never in
 *   localStorage, where any injected script could read it). On a 401 the
 *   refresh handler — which uses the httpOnly cookie — runs once, shared by
 *   all concurrent requests, and the request is retried.
 */

export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? API_BASE_PATH;

export type ClientErrorCode = ErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ClientErrorCode,
    message: string,
    readonly issues: readonly ApiIssue[] = [],
    readonly details: Readonly<Record<string, unknown>> = {},
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

let accessToken: string | null = null;
let refreshHandler: (() => Promise<string | null>) | null = null;
let refreshInFlight: Promise<string | null> | null = null;
let languageProvider: () => string = () => 'tr';

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function hasAccessToken(): boolean {
  return accessToken !== null;
}

/** Registered by the auth module; returns a fresh access token or null. */
export function setRefreshHandler(handler: (() => Promise<string | null>) | null): void {
  refreshHandler = handler;
}

export function setLanguageProvider(provider: () => string): void {
  languageProvider = provider;
}

/** Single-flight: concurrent callers share one refresh request (the cookie rotates on use). */
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshHandler) {
    return Promise.resolve(null);
  }
  refreshInFlight ??= refreshHandler().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly body?: unknown;
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly headers?: Readonly<Record<string, string>>;
  /** Attach the staff access token and refresh it on 401. */
  readonly auth?: boolean;
  readonly signal?: AbortSignal;
}

function buildUrl(path: string, query: RequestOptions['query']): string {
  const url = `${API_BASE_URL}${path}`;
  if (!query) {
    return url;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  const search = params.toString();
  return search ? `${url}?${search}` : url;
}

async function send(path: string, options: RequestOptions, retried: boolean): Promise<Response> {
  const headers = new Headers({
    Accept: 'application/json',
    'Accept-Language': languageProvider(),
  });
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    headers.set(name, value);
  }
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.auth && accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? null : JSON.stringify(options.body),
      credentials: 'same-origin',
      signal: options.signal ?? null,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiRequestError(0, 'NETWORK_ERROR', 'Network request failed');
  }

  if (response.status === 401 && options.auth && !retried) {
    const token = await refreshAccessToken();
    if (token) {
      return send(path, options, true);
    }
  }
  return response;
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return undefined;
  }
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

function toError(response: Response, body: unknown): ApiRequestError {
  const parsed = apiErrorSchema.safeParse(body);
  if (parsed.success) {
    const { code, message, issues, details, requestId } = parsed.data.error;
    return new ApiRequestError(
      response.status,
      code,
      message,
      issues ?? [],
      details ?? {},
      requestId,
    );
  }
  return new ApiRequestError(
    response.status,
    'INVALID_RESPONSE',
    `HTTP ${String(response.status)}`,
  );
}

/** Request whose success body is `{ data }`; resolves to the validated `data`. */
export async function apiRequest<S extends z.ZodType>(
  path: string,
  schema: S,
  options: RequestOptions = {},
): Promise<z.output<S>> {
  const response = await send(path, options, false);
  const body = await readJson(response);
  if (!response.ok) {
    throw toError(response, body);
  }
  // Validate the envelope first, then the payload with the caller's schema, so the
  // result type comes straight from `schema` (a generic envelope cannot be inferred).
  const envelope = ENVELOPE.safeParse(body);
  const parsed = envelope.success ? schema.safeParse(envelope.data.data) : null;
  if (!parsed?.success) {
    throw new ApiRequestError(response.status, 'INVALID_RESPONSE', 'Unexpected response shape');
  }
  return parsed.data;
}

/** Paginated request: `{ data: [...], meta }`. */
export async function apiPage<S extends z.ZodType>(
  path: string,
  item: S,
  options: RequestOptions = {},
): Promise<{ items: z.output<S>[]; meta: PaginationMeta }> {
  const response = await send(path, options, false);
  const body = await readJson(response);
  if (!response.ok) {
    throw toError(response, body);
  }
  const page = PAGE_ENVELOPE.safeParse(body);
  const items = page.success ? z.array(item).safeParse(page.data.data) : null;
  if (!page.success || !items?.success) {
    throw new ApiRequestError(response.status, 'INVALID_RESPONSE', 'Unexpected response shape');
  }
  return { items: items.data, meta: page.data.meta };
}

/** Request without a response body (204). */
export async function apiCommand(path: string, options: RequestOptions = {}): Promise<void> {
  const response = await send(path, options, false);
  if (!response.ok) {
    throw toError(response, await readJson(response));
  }
}

export function isApiError(error: unknown, code?: ClientErrorCode): error is ApiRequestError {
  return error instanceof ApiRequestError && (code === undefined || error.code === code);
}

export { HttpHeader };
