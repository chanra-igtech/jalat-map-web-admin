import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/600.css";
import "@fontsource/noto-sans-khmer/400.css";
import "./style.css";

import { AdminApi, type TokenStore } from "./api";
import { sessionTokenStore, tokenProblem } from "./auth";
import { errorMessage } from "./format";
import { apiKeysPage } from "./pages/api-keys";
import { commonPlacesPage } from "./pages/common-places";
import { datasetsPage } from "./pages/datasets";
import { overviewPage } from "./pages/overview";
import type { Page } from "./pages/page";
import { routeFromHash, type Route } from "./router";
import { errorBox, h } from "./ui";

const PAGES: Record<Route, { title: string; page: Page }> = {
  overview: { title: "Overview", page: overviewPage },
  "api-keys": { title: "API keys", page: apiKeysPage },
  "common-places": { title: "Common places", page: commonPlacesPage },
  datasets: { title: "Datasets & pipeline", page: datasetsPage },
};

const app = document.getElementById("app")!;
const store: TokenStore = sessionTokenStore();
const api = new AdminApi(store, () => showLogin("You were signed out: the admin token was not accepted."));
let cleanup: (() => void) | void;

function showLogin(notice?: string) {
  cleanup?.();
  cleanup = undefined;
  window.removeEventListener("hashchange", renderRoute);
  const input = h("input", {
    type: "password",
    autocomplete: "off",
    spellcheck: "false",
    placeholder: "ADMIN_TOKEN",
    "aria-label": "Admin token",
  });
  const message = h("div", { class: "field-error", role: "alert" });
  const submit = h("button", { class: "primary", type: "submit" }, "Sign in");
  const form = h(
    "form",
    { class: "login card" },
    h("h1", {}, "Jalat Map Admin"),
    notice ? errorBox(notice) : null,
    h("label", { class: "field" }, h("span", {}, "Admin token"), input,
      h("small", { class: "muted" }, "The ADMIN_TOKEN of this environment (secret admin_token on the server). It stays in this tab only and is forgotten when the tab closes.")),
    message,
    submit,
  );
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const problem = tokenProblem(input.value);
    if (problem) return void (message.textContent = problem);
    submit.disabled = true;
    message.textContent = "";
    try {
      await api.verify(input.value.trim());
      store.set(input.value);
      input.value = "";
      showApp();
    } catch (e) {
      message.textContent = errorMessage(e);
    } finally {
      submit.disabled = false;
    }
  });
  app.replaceChildren(h("main", { class: "login-wrap" }, form));
  input.focus();
}

let content: HTMLElement;
let nav: HTMLElement;

function showApp() {
  nav = h(
    "nav",
    {},
    (Object.keys(PAGES) as Route[]).map((r) => h("a", { href: `#/${r}`, "data-route": r }, PAGES[r].title)),
  );
  content = h("main", { class: "content" });
  const signOut = h("button", { class: "link" }, "Sign out");
  signOut.addEventListener("click", () => {
    store.clear();
    showLogin();
  });
  app.replaceChildren(
    h(
      "div",
      { class: "layout" },
      h("aside", {}, h("div", { class: "brand" }, h("span", { class: "dot" }), "Jalat Map ", h("small", {}, "admin")), nav, h("div", { class: "spacer" }), signOut),
      content,
    ),
  );
  window.addEventListener("hashchange", renderRoute);
  void renderRoute();
}

let renderSeq = 0;
async function renderRoute() {
  const route = routeFromHash(location.hash);
  const seq = ++renderSeq;
  cleanup?.();
  cleanup = undefined;
  for (const a of nav.querySelectorAll("a")) a.classList.toggle("active", a.dataset.route === route);
  document.title = `${PAGES[route].title} · Jalat Map Admin`;
  const root = h("div", { class: "page" });
  content.replaceChildren(root);
  try {
    const c = await PAGES[route].page({ api, root });
    if (seq === renderSeq) cleanup = c;
    else c?.();
  } catch (e) {
    root.append(errorBox(errorMessage(e)));
  }
}

if (store.get()) showApp();
else showLogin();
