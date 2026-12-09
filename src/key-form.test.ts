import { describe, expect, it } from "vitest";
import { createBody, parseOrigins, updateBody, type KeyFormValues } from "./key-form";

const base: KeyFormValues = { name: "order-service", scopes: ["geocoding", "routing"], rateLimitPerMinute: "600", allowedOrigins: "", expiresOn: "" };

describe("parseOrigins", () => {
  it("splits on lines and commas, drops trailing slashes and duplicates, flags paths", () => {
    expect(parseOrigins("https://a.com/\nhttps://a.com, http://localhost:5173\n\nhttps://b.com/path")).toEqual({
      origins: ["https://a.com", "http://localhost:5173"],
      invalid: ["https://b.com/path"],
    });
  });
});

describe("createBody", () => {
  it("builds a server key with only the fields given", () => {
    expect(createBody(base)).toEqual({ body: { name: "order-service", scopes: ["geocoding", "routing"], rateLimitPerMinute: 600 }, errors: {} });
  });
  it("browser key with origins and an expiry date", () => {
    const r = createBody({ ...base, allowedOrigins: "https://jalat.com", expiresOn: "2099-12-31" });
    expect(r.body.allowedOrigins).toEqual(["https://jalat.com"]);
    expect(r.body.expiresAt).toBe("2099-12-31T00:00:00.000Z");
  });
  it("reports every problem with the API's rules", () => {
    const r = createBody({ name: " ", scopes: ["admin"], rateLimitPerMinute: "1.5", allowedOrigins: "jalat.com", expiresOn: "2000-01-01" });
    expect(Object.keys(r.errors).sort()).toEqual(["allowedOrigins", "expiresOn", "name", "rateLimitPerMinute", "scopes"]);
  });
  it("limits: 100 characters, 1–100000 per minute, 20 origins", () => {
    expect(createBody({ ...base, name: "x".repeat(101) }).errors.name).toBeDefined();
    expect(createBody({ ...base, rateLimitPerMinute: "100001" }).errors.rateLimitPerMinute).toBeDefined();
    const many = Array.from({ length: 21 }, (_, i) => `https://s${i}.example.com`).join("\n");
    expect(createBody({ ...base, allowedOrigins: many }).errors.allowedOrigins).toMatch(/20/);
  });
});

describe("updateBody", () => {
  it("sends empty origins and a null expiry, which remove them", () => {
    expect(updateBody(base).body).toEqual({ name: "order-service", scopes: ["geocoding", "routing"], rateLimitPerMinute: 600, allowedOrigins: [], expiresAt: null });
  });
});
