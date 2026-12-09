// Client for the map admin service (jalat-map-api, dist/main-admin.js), reached through the edge
// on the same origin at /admin/v1. Every call carries the admin token as a Bearer header.
// Success responses are {statusCode, message, data, meta}; errors are
// {statusCode, message, errorCode, details?, requestId}. Types mirror jalat-map-api's
// src/api/admin/** DTOs and src/repositories/interfaces/api-key.interface.ts.

export type Scope = "map" | "geocoding" | "routing" | "optimization";
export const SCOPES: Scope[] = ["map", "geocoding", "routing", "optimization"];

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: Scope[];
  rateLimitPerMinute: number;
  allowedOrigins: string[] | null;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
}
/** Returned once, by create: `key` is never shown again. */
export interface CreatedApiKey extends ApiKey {
  key: string;
}
export interface CreateApiKeyBody {
  name: string;
  scopes: Scope[];
  rateLimitPerMinute?: number;
  allowedOrigins?: string[];
  expiresAt?: string;
}
export interface UpdateApiKeyBody {
  name?: string;
  scopes?: Scope[];
  rateLimitPerMinute?: number;
  /** [] removes the origin restriction. */
  allowedOrigins?: string[];
  /** null removes the expiry. */
  expiresAt?: string | null;
}

export interface DatasetVersion {
  version: string;
  active: boolean;
  publishedAt: string | null;
  osmTimestamp: string | null;
  previousVersion: string | null;
  tiles: { bytes?: number; tileCount?: number; tool?: string };
  routing: { bytes?: number; tool?: string; profiles: string[] } | null;
  validationPassed: boolean | null;
}
export interface DatasetList {
  region: string;
  active: string | null;
  versions: DatasetVersion[];
}
export interface DatasetDetail {
  manifest: Record<string, unknown>;
  validation: Record<string, unknown> | null;
}
export interface PipelineEvent {
  at: string;
  action: string;
  version: string;
  previous: string | null;
}

export interface SyncRecord {
  id: string;
  trigger: string;
  status: "running" | "ok" | "failed" | "refused" | string;
  startedAt: string;
  finishedAt: string | null;
  fetched: number;
  inserted: number;
  updated: number;
  deleted: number;
  skipped: Record<string, number>;
  version: string | null;
  error: string | null;
}
export interface CommonPlacesStatus {
  enabled: boolean;
  intervalSeconds: number;
  count: number;
  version: string;
  history: SyncRecord[];
}

/** The gateway's readiness report (NestJS terminus format). */
export interface HealthReport {
  status: string;
  info?: Record<string, { status: string; [k: string]: unknown }>;
  error?: Record<string, { status: string; [k: string]: unknown }>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly errorCode: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Turns a failed response into an ApiError. The admin service sends a JSON error envelope; the
 * edge sends HTML for its own refusals (403 OPS_ALLOW, 429 rate limit, 502 service down).
 */
export function toApiError(status: number, body: unknown): ApiError {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (typeof b.errorCode === "string") {
    const message = Array.isArray(b.message) ? b.message.join("; ") : String(b.message ?? `HTTP ${status}`);
    return new ApiError(status, b.errorCode, message, b.details);
  }
  switch (status) {
    case 401:
      return new ApiError(401, "UNAUTHORIZED", "The admin token is wrong or has changed. Sign in again.");
    case 403:
      return new ApiError(403, "FORBIDDEN", "This network may not use the admin (OPS_ALLOW on the edge).");
    case 429:
      return new ApiError(429, "RATE_LIMITED", "Too many requests. Wait a moment and try again.");
    case 502:
    case 503:
    case 504:
      return new ApiError(status, "UNAVAILABLE", "The admin service is not reachable right now.");
    default:
      return new ApiError(status, `HTTP_${status}`, `Request failed (HTTP ${status}).`);
  }
}

/** Where the token is kept. The browser build uses sessionStorage (see auth.ts). */
export interface TokenStore {
  get(): string | null;
  set(token: string): void;
  clear(): void;
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export class AdminApi {
  constructor(
    private readonly store: TokenStore,
    /** Called after a 401: the token is cleared and the app shows the sign-in screen. */
    private readonly onUnauthorized: () => void = () => {},
    private readonly fetchFn: FetchFn = (i, init) => fetch(i, init),
    private readonly base = "/admin/v1",
  ) {}

  /** Checks a token before keeping it: no side effects on the stored token. */
  async verify(token: string): Promise<void> {
    await this.send("GET", "/datasets", undefined, token);
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = this.store.get();
    if (!token) {
      this.onUnauthorized();
      throw toApiError(401, null);
    }
    try {
      return await this.send<T>(method, path, body, token);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        this.store.clear();
        this.onUnauthorized();
      }
      throw e;
    }
  }

  private async send<T>(method: string, path: string, body: unknown, token: string): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(this.base + path, {
        method,
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, "NETWORK", "Network error: check your connection.");
    }
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) throw toApiError(res.status, json);
    return (json as { data: T }).data;
  }

  listKeys = () => this.request<ApiKey[]>("GET", "/api-keys");
  createKey = (body: CreateApiKeyBody) => this.request<CreatedApiKey>("POST", "/api-keys", body);
  updateKey = (id: string, body: UpdateApiKeyBody) =>
    this.request<ApiKey>("PATCH", `/api-keys/${encodeURIComponent(id)}`, body);
  revokeKey = (id: string) => this.request<ApiKey>("DELETE", `/api-keys/${encodeURIComponent(id)}`);

  datasets = () => this.request<DatasetList>("GET", "/datasets");
  dataset = (version: string) => this.request<DatasetDetail>("GET", `/datasets/${encodeURIComponent(version)}`);
  pipelineHistory = (limit = 50) => this.request<PipelineEvent[]>("GET", `/pipeline/history?limit=${limit}`);

  commonPlaces = () => this.request<CommonPlacesStatus>("GET", "/common-places");
  syncCommonPlaces = (force = false) =>
    this.request<SyncRecord>("POST", `/common-places/sync${force ? "?force=true" : ""}`);
}

/**
 * Readiness of the gateway and every dependency. The edge serves it at /admin/v1/health/gateway
 * (OPS_ALLOW only; /healthz/api is private networks only). A 503 still carries the report.
 */
export async function fetchHealth(fetchFn: FetchFn = (i, init) => fetch(i, init)): Promise<HealthReport | null> {
  try {
    const res = await fetchFn("/admin/v1/health/gateway", { cache: "no-store" });
    return (await res.json()) as HealthReport;
  } catch {
    return null;
  }
}
