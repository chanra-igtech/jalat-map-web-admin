// Turns the API key form's raw values into a request body, with the same rules as
// jalat-map-api's CreateApiKeyDto / UpdateApiKeyDto, so most mistakes show before sending.
import { SCOPES, type CreateApiKeyBody, type Scope, type UpdateApiKeyBody } from "./api";

export interface KeyFormValues {
  name: string;
  scopes: string[];
  rateLimitPerMinute: string;
  /** One origin per line (or comma separated). */
  allowedOrigins: string;
  /** yyyy-mm-dd from <input type="date">, or empty. */
  expiresOn: string;
}

const ORIGIN = /^https?:\/\/[^/\s]+$/;

export function parseOrigins(text: string): { origins: string[]; invalid: string[] } {
  const items = text
    .split(/[\n,]+/)
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const origins = [...new Set(items)];
  return { origins: origins.filter((o) => ORIGIN.test(o)), invalid: origins.filter((o) => !ORIGIN.test(o)) };
}

type Result<T> = { body: T; errors: Record<string, string> };

function common(v: KeyFormValues) {
  const errors: Record<string, string> = {};
  const name = v.name.trim();
  if (!name) errors.name = "Give the key a name (who uses it, and where).";
  else if (name.length > 100) errors.name = "At most 100 characters.";

  const scopes = v.scopes.filter((s): s is Scope => (SCOPES as string[]).includes(s));
  if (!scopes.length) errors.scopes = "Pick at least one scope.";

  let rate: number | undefined;
  if (v.rateLimitPerMinute.trim()) {
    rate = Number(v.rateLimitPerMinute);
    if (!Number.isInteger(rate) || rate < 1 || rate > 100000) errors.rateLimitPerMinute = "A whole number from 1 to 100000.";
  }

  const { origins, invalid } = parseOrigins(v.allowedOrigins);
  if (invalid.length) errors.allowedOrigins = `Not an origin (like https://example.com): ${invalid.join(", ")}`;
  else if (origins.length > 20) errors.allowedOrigins = "At most 20 origins.";

  let expiresAt: string | null = null;
  if (v.expiresOn.trim()) {
    const d = new Date(`${v.expiresOn.trim()}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) errors.expiresOn = "Not a date.";
    else if (d.getTime() <= Date.now()) errors.expiresOn = "Pick a date in the future.";
    else expiresAt = d.toISOString();
  }
  return { errors, name, scopes, rate, origins, expiresAt };
}

export function createBody(v: KeyFormValues): Result<CreateApiKeyBody> {
  const c = common(v);
  const body: CreateApiKeyBody = { name: c.name, scopes: c.scopes };
  if (c.rate !== undefined) body.rateLimitPerMinute = c.rate;
  if (c.origins.length) body.allowedOrigins = c.origins;
  if (c.expiresAt) body.expiresAt = c.expiresAt;
  return { body, errors: c.errors };
}

/** For an edit every field is sent: empty origins remove the restriction, empty date the expiry. */
export function updateBody(v: KeyFormValues): Result<UpdateApiKeyBody> {
  const c = common(v);
  const body: UpdateApiKeyBody = {
    name: c.name,
    scopes: c.scopes,
    allowedOrigins: c.origins,
    expiresAt: c.expiresAt,
  };
  if (c.rate !== undefined) body.rateLimitPerMinute = c.rate;
  return { body, errors: c.errors };
}
