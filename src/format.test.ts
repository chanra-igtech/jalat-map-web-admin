import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { errorMessage, formatBytes, formatChanges, formatDate, formatSkipped, keyState, relativeTime } from "./format";

const NOW = Date.parse("2026-12-09T12:00:00Z");

describe("format", () => {
  it("bytes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(312 * 1024 * 1024)).toBe("312 MB");
    expect(formatBytes(undefined)).toBe("–");
  });
  it("dates", () => {
    expect(formatDate("2026-12-08T02:05:09Z")).toBe("2026-12-08 02:05 UTC");
    expect(formatDate(null)).toBe("–");
  });
  it("relative time", () => {
    expect(relativeTime("2026-12-09T11:59:40Z", NOW)).toBe("just now");
    expect(relativeTime("2026-12-09T11:57:00Z", NOW)).toBe("3 min ago");
    expect(relativeTime("2026-12-09T09:00:00Z", NOW)).toBe("3 h ago");
    expect(relativeTime("2026-12-08T12:00:00Z", NOW)).toBe("1 day ago");
    expect(relativeTime("2026-12-12T12:00:00Z", NOW)).toBe("in 3 days");
    expect(relativeTime(null, NOW)).toBe("never");
  });
  it("skipped rows, largest first, readable reasons", () => {
    expect(formatSkipped({ outside_map: 1, no_coordinates: 3, lat_lon_swapped: 1, invalid_coordinates: 0 })).toBe(
      "3 no coordinates, 1 latitude and longitude swapped, 1 outside the map",
    );
    expect(formatSkipped({})).toBe("none");
    expect(formatSkipped({ some_new_reason: 2 })).toBe("2 some new reason");
  });
  it("changes", () => {
    expect(formatChanges({ inserted: 6, updated: 0, deleted: 2 })).toBe("+6 ~0 −2");
  });
  it("key state", () => {
    expect(keyState({ revokedAt: null, expiresAt: null }, NOW)).toBe("active");
    expect(keyState({ revokedAt: "2026-01-01T00:00:00Z", expiresAt: null }, NOW)).toBe("revoked");
    expect(keyState({ revokedAt: null, expiresAt: "2026-12-01T00:00:00Z" }, NOW)).toBe("expired");
    expect(keyState({ revokedAt: null, expiresAt: "2027-01-01T00:00:00Z" }, NOW)).toBe("active");
  });
  it("error messages for the cases the UI expects", () => {
    expect(errorMessage(new ApiError(409, "SYNC_IN_PROGRESS", "x"))).toMatch(/already running/);
    expect(errorMessage(new ApiError(503, "SYNC_DISABLED", "x"))).toMatch(/user_db_url/);
    expect(errorMessage(new ApiError(422, "VALIDATION_FAILED", "x", [{ field: "name", errors: ["too long"] }]))).toBe("name: too long");
    expect(errorMessage(new ApiError(500, "INTERNAL_ERROR", "Boom"))).toBe("Boom");
    expect(errorMessage(undefined)).toBe("Something went wrong.");
  });
});
