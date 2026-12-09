// Pure formatting helpers (unit-tested).
import type { ApiError, ApiKey, SyncRecord } from "./api";

export function formatBytes(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${i === 0 ? v : v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "–";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

/** "3 min ago", "in 2 days", "just now". */
export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const s = Math.round((t - now) / 1000);
  const abs = Math.abs(s);
  if (abs < 45) return "just now";
  let text: string;
  if (abs < 3600) text = `${Math.round(abs / 60)} min`;
  else if (abs < 86400) text = `${Math.round(abs / 3600)} h`;
  else {
    const days = Math.round(abs / 86400);
    text = `${days} ${days === 1 ? "day" : "days"}`;
  }
  return s < 0 ? `${text} ago` : `in ${text}`;
}

export const SKIP_LABELS: Record<string, string> = {
  no_coordinates: "no coordinates",
  invalid_coordinates: "invalid coordinates",
  lat_lon_swapped: "latitude and longitude swapped",
  outside_map: "outside the map",
  no_name: "no name",
  duplicate: "duplicate",
};

/** "2 no coordinates, 1 outside the map" (largest first), or "none". */
export function formatSkipped(skipped: Record<string, number> | null | undefined): string {
  const parts = Object.entries(skipped ?? {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([reason, n]) => `${n} ${SKIP_LABELS[reason] ?? reason.replace(/_/g, " ")}`);
  return parts.length ? parts.join(", ") : "none";
}

/** "+6 ~0 −2" for a sync run. */
export function formatChanges(r: Pick<SyncRecord, "inserted" | "updated" | "deleted">): string {
  return `+${r.inserted} ~${r.updated} −${r.deleted}`;
}

export type KeyState = "active" | "revoked" | "expired";
export function keyState(k: Pick<ApiKey, "revokedAt" | "expiresAt">, now = Date.now()): KeyState {
  if (k.revokedAt) return "revoked";
  if (k.expiresAt && new Date(k.expiresAt).getTime() <= now) return "expired";
  return "active";
}

/** A readable message for an admin API error, with the cases the UI expects spelled out. */
export function errorMessage(e: unknown): string {
  const err = e as Partial<ApiError> & { message?: string };
  switch (err?.errorCode) {
    case "SYNC_IN_PROGRESS":
      return "A sync is already running. Wait for it to finish, then refresh.";
    case "SYNC_DISABLED":
      return "The sync is off: the User Service database URL (secret user_db_url) is not set. See docs/operations/api.md, \"Common places\".";
    case "VALIDATION_FAILED": {
      const details = err.details as { field: string; errors: string[] }[] | undefined;
      if (Array.isArray(details) && details.length) return details.map((d) => `${d.field}: ${d.errors.join(", ")}`).join("; ");
      return err.message ?? "Invalid input.";
    }
    default:
      return err?.message || "Something went wrong.";
  }
}
