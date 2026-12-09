import { describe, expect, it, vi } from "vitest";
import { AdminApi, ApiError, toApiError, type TokenStore } from "./api";

function memoryStore(token: string | null = "t".repeat(32)): TokenStore & { value: string | null } {
  const s = {
    value: token,
    get: () => s.value,
    set: (t: string) => void (s.value = t),
    clear: () => void (s.value = null),
  };
  return s;
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("AdminApi", () => {
  it("sends the token as a Bearer header and unwraps the envelope", async () => {
    const fetchFn = vi.fn(async () => json(200, { statusCode: 200, message: "OK", data: [{ id: "1" }], meta: {} }));
    const api = new AdminApi(memoryStore("secret-token-secret-token-1"), () => {}, fetchFn);
    expect(await api.listKeys()).toEqual([{ id: "1" }]);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/admin/v1/api-keys");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret-token-secret-token-1");
    expect(init.cache).toBe("no-store");
    expect(init.body).toBeUndefined();
  });

  it("sends JSON bodies and encodes ids", async () => {
    const fetchFn = vi.fn(async () => json(200, { data: {} }));
    const api = new AdminApi(memoryStore(), () => {}, fetchFn);
    await api.updateKey("a/b", { rateLimitPerMinute: 5 });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/admin/v1/api-keys/a%2Fb");
    expect(init.method).toBe("PATCH");
    expect(init.body).toBe('{"rateLimitPerMinute":5}');
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("force sync adds ?force=true", async () => {
    const fetchFn = vi.fn(async () => json(200, { data: {} }));
    const api = new AdminApi(memoryStore(), () => {}, fetchFn);
    await api.syncCommonPlaces(true);
    await api.syncCommonPlaces();
    expect(fetchFn.mock.calls.map((c) => (c as unknown as [string])[0])).toEqual([
      "/admin/v1/common-places/sync?force=true",
      "/admin/v1/common-places/sync",
    ]);
  });

  it("a 401 clears the token and signs out", async () => {
    const store = memoryStore();
    const onUnauthorized = vi.fn();
    const api = new AdminApi(store, onUnauthorized, async () => json(401, { statusCode: 401, message: "Invalid admin token", errorCode: "UNAUTHORIZED" }));
    await expect(api.datasets()).rejects.toMatchObject({ status: 401, errorCode: "UNAUTHORIZED" });
    expect(store.value).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("without a token it does not call the server", async () => {
    const fetchFn = vi.fn();
    const onUnauthorized = vi.fn();
    const api = new AdminApi(memoryStore(null), onUnauthorized, fetchFn);
    await expect(api.datasets()).rejects.toBeInstanceOf(ApiError);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("verify() checks a token without touching the stored one", async () => {
    const store = memoryStore("kept-kept-kept-kept-kept-kept");
    const onUnauthorized = vi.fn();
    const fetchFn = vi.fn(async () => json(401, { errorCode: "UNAUTHORIZED", message: "no" }));
    const api = new AdminApi(store, onUnauthorized, fetchFn);
    await expect(api.verify("wrong-wrong-wrong-wrong-wrong")).rejects.toMatchObject({ status: 401 });
    expect(store.value).toBe("kept-kept-kept-kept-kept-kept");
    expect(onUnauthorized).not.toHaveBeenCalled();
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer wrong-wrong-wrong-wrong-wrong");
  });

  it("network failures become ApiError NETWORK", async () => {
    const api = new AdminApi(memoryStore(), () => {}, async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(api.datasets()).rejects.toMatchObject({ status: 0, errorCode: "NETWORK" });
  });
});

describe("toApiError", () => {
  it("keeps the admin service's error envelope", () => {
    const e = toApiError(409, { statusCode: 409, message: "A sync is already running", errorCode: "SYNC_IN_PROGRESS" });
    expect(e).toMatchObject({ status: 409, errorCode: "SYNC_IN_PROGRESS", message: "A sync is already running" });
  });
  it("keeps validation details", () => {
    const details = [{ field: "scopes", errors: ["scopes must contain at least 1 elements"] }];
    expect(toApiError(422, { message: "x", errorCode: "VALIDATION_FAILED", details }).details).toEqual(details);
  });
  it("explains the edge's own refusals (HTML bodies)", () => {
    expect(toApiError(403, null).message).toMatch(/OPS_ALLOW/);
    expect(toApiError(429, null).errorCode).toBe("RATE_LIMITED");
    expect(toApiError(502, null).errorCode).toBe("UNAVAILABLE");
    expect(toApiError(418, null).errorCode).toBe("HTTP_418");
  });
});
