import { expect, test, type Page } from "@playwright/test";

// Against the local stack (jalat-map-config/deploy, edge on :8080) or E2E_BASE_URL.
//   ADMIN_TOKEN=... npx playwright test
const TOKEN = process.env.ADMIN_TOKEN ?? "";
test.skip(!TOKEN, "set ADMIN_TOKEN");

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // CSP violations and failed scripts show up as console errors.
  page.on("console", (m) => m.type() === "error" && !/401 \(Unauthorized\)/.test(m.text()) && errors.push(m.text()));
  return errors;
}

async function signIn(page: Page) {
  await page.goto("/admin/");
  await page.getByLabel("Admin token").fill(TOKEN);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
}

test("a wrong token is refused and nothing is kept", async ({ page }) => {
  await page.goto("/admin/");
  await page.getByLabel("Admin token").fill("not-the-admin-token-not-the-admin-token");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText(/token/i);
  expect(await page.evaluate(() => sessionStorage.length + localStorage.length)).toBe(0);
});

test("overview shows services, map data and common places", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page);
  await expect(page.getByText("all up")).toBeVisible();
  await expect(page.getByText("Active version")).toBeVisible();
  await expect(page.getByText("Places on the map")).toBeVisible();
  // The token is in sessionStorage only.
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  expect(await page.evaluate(() => sessionStorage.getItem("jalat-map-admin-token"))).toBe(TOKEN);
  expect(errors).toEqual([]);
});

test("create a key, see it once, use it, revoke it", async ({ page, request }) => {
  await signIn(page);
  await page.getByRole("link", { name: "API keys" }).click();
  const name = `e2e admin web ${Date.now()}`;
  await page.getByRole("button", { name: "New key" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create key" }).click();

  const keyBox = page.getByLabel("API key");
  await expect(keyBox).toHaveValue(/^jmk_/);
  const key = await keyBox.inputValue();
  await page.getByRole("button", { name: "I have saved it" }).click();

  const res = await request.get("/api/v1/geocoding/search?q=Wat%20Phnom&limit=1", { headers: { "x-api-key": key } });
  expect(res.status()).toBe(200);

  const row = page.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("active");
  await row.getByRole("button", { name: "Revoke" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Revoke" }).click();
  await expect(row).toContainText("revoked");

  // The gateway caches key lookups briefly; the revoked key stops working within a minute.
  await expect
    .poll(async () => (await request.get("/api/v1/geocoding/search?q=Wat%20Phnom&limit=1", { headers: { "x-api-key": key } })).status(), {
      timeout: 70_000,
      intervals: [2_000, 5_000],
    })
    .toBe(401);
});

test("common places: status, sync now, and the map preview", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page);
  await page.getByRole("link", { name: "Common places" }).click();
  await expect(page.getByRole("heading", { name: "Recent runs" })).toBeVisible();
  await expect(page.locator("#places-map")).toHaveAttribute("data-ready", "true", { timeout: 30_000 });

  const sync = page.getByRole("button", { name: "Sync now" });
  if (await sync.isEnabled()) {
    await sync.click();
    await expect(page.locator(".toast")).toContainText(/Synced|already running/);
  } else {
    await expect(page.getByText(/sync is off/)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("datasets: versions with details, and the pipeline history", async ({ page }) => {
  await signIn(page);
  await page.getByRole("link", { name: "Datasets & pipeline" }).click();
  const active = page.getByRole("row").filter({ hasText: "active" }).first();
  await expect(active).toBeVisible();
  await active.getByRole("button", { name: "Details" }).click();
  await expect(page.getByRole("dialog")).toContainText("Manifest");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Pipeline history" })).toBeVisible();
});

test("sign out forgets the token", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Admin token")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});
