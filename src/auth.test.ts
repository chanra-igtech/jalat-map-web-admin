import { describe, expect, it } from "vitest";
import { TOKEN_KEY, sessionTokenStore, tokenProblem } from "./auth";

function fakeStorage() {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe("session token store", () => {
  it("keeps the trimmed token under one key and clears it", () => {
    const s = fakeStorage();
    const store = sessionTokenStore(s);
    store.set("  abcdefghijklmnopqrstuvwxyz \n");
    expect(s.m.get(TOKEN_KEY)).toBe("abcdefghijklmnopqrstuvwxyz");
    expect(store.get()).toBe("abcdefghijklmnopqrstuvwxyz");
    store.clear();
    expect(store.get()).toBeNull();
    expect(s.m.size).toBe(0);
  });
  it("never touches localStorage", () => {
    expect(sessionTokenStore.toString()).not.toMatch(/localStorage/);
  });
});

describe("tokenProblem", () => {
  it("accepts a long token and rejects empty, short or split ones", () => {
    expect(tokenProblem("a".repeat(48))).toBeNull();
    expect(tokenProblem("   ")).toMatch(/Paste/);
    expect(tokenProblem("short")).toMatch(/too short/);
    expect(tokenProblem("a".repeat(20) + " " + "b".repeat(20))).toMatch(/spaces/);
  });
});
