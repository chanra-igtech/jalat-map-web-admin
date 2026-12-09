import { SCOPES, type ApiKey, type CreatedApiKey } from "../api";
import { errorMessage, formatDate, keyState, relativeTime } from "../format";
import { createBody, updateBody, type KeyFormValues } from "../key-form";
import { actionButton, badge, clear, confirmDialog, copyText, errorBox, h, modal, table, toast } from "../ui";
import type { Page, PageContext } from "./page";

const SCOPE_HELP: Record<string, string> = {
  map: "styles and map metadata",
  geocoding: "search, reverse, autocomplete (includes common places)",
  routing: "route and matrix",
  optimization: "multi-stop optimisation",
};

export const apiKeysPage: Page = async (ctx) => {
  const { root } = ctx;
  const list = h("div");
  root.append(
    h(
      "div",
      { class: "page-head" },
      h("h1", {}, "API keys"),
      h("button", { class: "primary", onclick: () => openForm(ctx, null, reload) }, "New key"),
    ),
    h(
      "p",
      { class: "muted" },
      "Keys let apps call /api/v1. Server keys (Order Service, Location Service) have no origins; browser keys must list the sites that may use them. Revoked keys stay listed for the record.",
    ),
    list,
  );

  async function reload() {
    clear(list);
    try {
      const keys = await ctx.api.listKeys();
      keys.sort((a, b) => order(a) - order(b) || b.createdAt.localeCompare(a.createdAt));
      list.append(
        table<ApiKey>(
          [
            { title: "Name", cell: (k) => [h("strong", {}, k.name), h("div", { class: "mono muted" }, `${k.prefix}…`)] },
            { title: "Scopes", cell: (k) => k.scopes.map((s) => badge(s)) },
            { title: "Limit", cell: (k) => `${k.rateLimitPerMinute}/min`, class: "num" },
            { title: "Origins", cell: (k) => (k.allowedOrigins?.length ? k.allowedOrigins.join(", ") : h("span", { class: "muted" }, "any (server key)")) },
            { title: "Expires", cell: (k) => (k.expiresAt ? formatDate(k.expiresAt).slice(0, 10) : "–") },
            { title: "Last used", cell: (k) => relativeTime(k.lastUsedAt) },
            {
              title: "State",
              cell: (k) => {
                const s = keyState(k);
                return badge(s, s === "active" ? "ok" : s === "expired" ? "warn" : "muted");
              },
            },
            {
              title: "",
              class: "actions",
              cell: (k) =>
                k.revokedAt
                  ? null
                  : [
                      h("button", { onclick: () => openForm(ctx, k, reload) }, "Edit"),
                      actionButton("Revoke", () => revoke(ctx, k, reload), "danger"),
                    ],
            },
          ],
          keys,
          "No keys yet.",
        ),
      );
    } catch (e) {
      list.append(errorBox(errorMessage(e)));
    }
  }
  await reload();
};

const order = (k: ApiKey) => ({ active: 0, expired: 1, revoked: 2 })[keyState(k)];

async function revoke(ctx: PageContext, k: ApiKey, reload: () => Promise<void>) {
  const ok = await confirmDialog(
    "Revoke this key?",
    `"${k.name}" (${k.prefix}…) stops working within a minute, everywhere it is used. This can't be undone: a new key would have to be created and deployed.`,
    "Revoke",
    true,
  );
  if (!ok) return;
  try {
    await ctx.api.revokeKey(k.id);
    toast(`Revoked "${k.name}".`);
    await reload();
  } catch (e) {
    toast(errorMessage(e), "bad");
  }
}

function openForm(ctx: PageContext, existing: ApiKey | null, reload: () => Promise<void>) {
  const errors = new Map<string, HTMLElement>();
  const field = (name: string, label: string, input: HTMLElement, help?: string) => {
    const err = h("div", { class: "field-error" });
    errors.set(name, err);
    return h("label", { class: "field" }, h("span", {}, label), input, help ? h("small", { class: "muted" }, help) : null, err);
  };

  const name = h("input", { type: "text", maxlength: 100, required: true, value: existing?.name ?? "", placeholder: "order-service (production)" });
  const scopeBoxes = SCOPES.map((s) =>
    h("input", { type: "checkbox", value: s, checked: existing ? existing.scopes.includes(s) : s !== "optimization" }),
  );
  const scopes = h(
    "div",
    { class: "checks" },
    scopeBoxes.map((b) => h("label", {}, b, ` ${b.value}`, h("small", { class: "muted" }, ` – ${SCOPE_HELP[b.value]}`))),
  );
  const rate = h("input", { type: "number", min: 1, max: 100000, step: 1, value: existing?.rateLimitPerMinute ?? 600 });
  const origins = h("textarea", { rows: 3, placeholder: "https://jalat.com\nhttps://partner.jalat.com" });
  origins.value = existing?.allowedOrigins?.join("\n") ?? "";
  const expires = h("input", { type: "date", value: existing?.expiresAt?.slice(0, 10) ?? "" });

  const form = h(
    "form",
    { class: "form", novalidate: true },
    field("name", "Name", name, "Who uses it and where, e.g. \"order-service (production)\"."),
    field("scopes", "Scopes", scopes),
    field("rateLimitPerMinute", "Requests per minute", rate),
    field("allowedOrigins", "Allowed origins", origins, "Browser keys only: one per line. Leave empty for a server key."),
    field("expiresOn", "Expires on", expires, "Optional."),
  );

  const submit = h("button", { class: "primary", type: "submit" }, existing ? "Save" : "Create key");
  const cancel = h("button", { type: "button", onclick: () => dlg.close() }, "Cancel");
  const dlg = modal(existing ? `Edit "${existing.name}"` : "New API key", form, [cancel, submit]);
  submit.setAttribute("form", (form.id = "key-form"));

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const values: KeyFormValues = {
      name: name.value,
      scopes: scopeBoxes.filter((b) => b.checked).map((b) => b.value),
      rateLimitPerMinute: rate.value,
      allowedOrigins: origins.value,
      expiresOn: expires.value,
    };
    // An unchanged expiry is left alone (it may already be in the past); empty removes it.
    const unchangedExpiry = !!existing?.expiresAt && expires.value === existing.expiresAt.slice(0, 10);
    if (unchangedExpiry) values.expiresOn = "";
    const update = existing ? updateBody(values) : null;
    const create = existing ? null : createBody(values);
    if (update && unchangedExpiry) delete update.body.expiresAt;
    const formErrors = (update ?? create)!.errors;
    for (const [k, el] of errors) el.textContent = formErrors[k] ?? "";
    if (Object.keys(formErrors).length) return;

    submit.disabled = true;
    try {
      if (existing && update) {
        await ctx.api.updateKey(existing.id, update.body);
        dlg.close();
        toast(`Saved "${values.name.trim()}".`);
      } else {
        const created = await ctx.api.createKey(create!.body);
        dlg.close();
        showCreated(created);
      }
      await reload();
    } catch (e) {
      toast(errorMessage(e), "bad");
    } finally {
      submit.disabled = false;
    }
  });
  name.focus();
}

/** The full key, shown once. */
function showCreated(k: CreatedApiKey) {
  const keyInput = h("input", { type: "text", readonly: true, class: "mono key", value: k.key, "aria-label": "API key" });
  const copy = h("button", { class: "primary" }, "Copy");
  copy.addEventListener("click", async () => {
    const ok = await copyText(k.key, keyInput);
    copy.textContent = ok ? "Copied" : "Selected: press Ctrl/Cmd+C";
  });
  const done = h("button", { onclick: () => dlg.close() }, "I have saved it");
  const dlg = modal(
    `Key "${k.name}" created`,
    h(
      "div",
      {},
      h("p", { class: "warn-text" }, "Copy the key now. It is shown only this once: only its hash is stored, so it can't be shown again."),
      h("div", { class: "copy-row" }, keyInput, copy),
      h("p", { class: "muted" }, "Send it to the app's owner through a secret store or a private channel, never in a ticket or a group chat."),
    ),
    [done],
  );
  keyInput.select();
}
