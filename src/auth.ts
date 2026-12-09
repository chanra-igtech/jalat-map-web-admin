// The admin token is kept in sessionStorage only: it is gone when the tab closes, is never
// written to localStorage, cookies, the URL or logs, and other tabs must sign in themselves.
import type { TokenStore } from "./api";

export const TOKEN_KEY = "jalat-map-admin-token";

/** Minimal Storage subset, so tests can pass a fake. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function sessionTokenStore(storage: KeyValueStorage = sessionStorage): TokenStore {
  return {
    get: () => storage.getItem(TOKEN_KEY),
    set: (token) => storage.setItem(TOKEN_KEY, token.trim()),
    clear: () => storage.removeItem(TOKEN_KEY),
  };
}

/** The admin service requires at least 24 characters (ADMIN_TOKEN in jalat-map-api's config). */
export function tokenProblem(token: string): string | null {
  const t = token.trim();
  if (!t) return "Paste the admin token.";
  if (t.length < 24) return "That is too short to be the admin token.";
  if (/\s/.test(t)) return "The token has spaces in it: copy it again.";
  return null;
}
