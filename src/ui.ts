// Tiny DOM helpers. Text always goes in through textContent (never innerHTML), so names and
// errors that come from the database or the network can't inject markup.

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | EventListener>;

/** h("button", { class: "primary", onclick: fn }, "Save") */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "value" && "value" in el) (el as HTMLInputElement).value = String(v);
    else if (k === "checked" && "checked" in el) (el as HTMLInputElement).checked = Boolean(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  append(el, children.flat());
  return el;
}

export function append(el: Element, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el: Element): void {
  el.replaceChildren();
}

export interface Column<T> {
  title: string;
  cell: (row: T) => Child | Child[];
  class?: string;
}

export function table<T>(columns: Column<T>[], rows: T[], empty = "Nothing here yet."): HTMLElement {
  if (!rows.length) return h("p", { class: "empty" }, empty);
  return h(
    "div",
    { class: "table-wrap" },
    h(
      "table",
      {},
      h("thead", {}, h("tr", {}, columns.map((c) => h("th", { class: c.class }, c.title)))),
      h(
        "tbody",
        {},
        rows.map((r) => h("tr", {}, columns.map((c) => h("td", { class: c.class }, [c.cell(r)].flat())))),
      ),
    ),
  );
}

export function badge(text: string, tone: "ok" | "warn" | "bad" | "muted" = "muted"): HTMLElement {
  return h("span", { class: `badge ${tone}` }, text);
}

export function card(title: string, ...body: Child[]): HTMLElement {
  return h("section", { class: "card" }, h("h2", {}, title), ...body);
}

/** A short message at the bottom of the screen. */
export function toast(message: string, tone: "ok" | "bad" = "ok"): void {
  let box = document.querySelector<HTMLElement>(".toasts");
  if (!box) {
    box = h("div", { class: "toasts", role: "status", "aria-live": "polite" });
    document.body.append(box);
  }
  const t = h("div", { class: `toast ${tone}` }, message);
  box.append(t);
  setTimeout(() => t.remove(), tone === "bad" ? 8000 : 4000);
}

export function errorBox(message: string): HTMLElement {
  return h("div", { class: "error", role: "alert" }, message);
}

/** A modal <dialog>. Resolves when it closes; `onClose` gets the dialog's returnValue. */
export function modal(title: string, body: Node, actions: Node[] = []): HTMLDialogElement {
  const dlg = h(
    "dialog",
    { class: "modal" },
    h("header", {}, h("h2", {}, title), h("button", { class: "icon", "aria-label": "Close", onclick: () => dlg.close() }, "×")),
    h("div", { class: "modal-body" }, body),
    actions.length ? h("footer", {}, actions) : null,
  );
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

/** Asks a yes/no question. */
export function confirmDialog(title: string, message: string, confirmLabel = "Confirm", danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const ok = h("button", { class: danger ? "danger" : "primary", onclick: () => ((answer = true), dlg.close()) }, confirmLabel);
    const cancel = h("button", { onclick: () => dlg.close() }, "Cancel");
    const dlg = modal(title, h("p", {}, message), [cancel, ok]);
    dlg.addEventListener("close", () => resolve(answer));
    ok.focus();
  });
}

/** A button that disables itself while `action` runs. */
export function actionButton(label: string, action: () => Promise<unknown>, cls = ""): HTMLButtonElement {
  const b = h("button", { class: cls }, label);
  b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      await action();
    } finally {
      b.disabled = false;
    }
  });
  return b;
}

/** Copies text; falls back to selecting it when the clipboard API is unavailable (plain HTTP). */
export async function copyText(text: string, fallbackTarget?: HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    fallbackTarget?.select();
    return false;
  }
}
