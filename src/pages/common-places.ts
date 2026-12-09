import type { SyncRecord } from "../api";
import { errorMessage, formatChanges, formatDate, formatSkipped, relativeTime } from "../format";
import { badge, card, clear, confirmDialog, errorBox, h, table, toast } from "../ui";
import type { Page } from "./page";

const STATUS_TONE: Record<string, "ok" | "warn" | "bad" | "muted"> = { ok: "ok", running: "muted", refused: "warn", failed: "bad" };

/** Sync status and history, "Sync now", and a map preview of the common places layer. */
export const commonPlacesPage: Page = async ({ api, root }) => {
  const status = h("div");
  const mapBox = h("div", { class: "map", id: "places-map" });
  const force = h("input", { type: "checkbox" });
  const syncBtn = h("button", { class: "primary" }, "Sync now");

  root.append(
    h("div", { class: "page-head" }, h("h1", {}, "Common places"), h("div", { class: "row" }, h("label", { class: "inline" }, force, " force"), syncBtn)),
    h(
      "p",
      { class: "muted" },
      'The map copies "ZoneCommonPlaces" from the User Service database on a schedule. Rows without usable coordinates are left out and counted: fix them in the User Service. "Force" allows a sync that would delete more than half of the places.',
    ),
    status,
    card("On the map", h("p", { class: "muted" }, "Dots from zoom 12, names from zoom 14. Click a dot for its name and id."), mapBox),
  );

  async function reload() {
    clear(status);
    try {
      const s = await api.commonPlaces();
      syncBtn.disabled = !s.enabled;
      syncBtn.title = s.enabled ? "" : "The sync is off (secret user_db_url is not set).";
      status.append(
        h(
          "div",
          { class: "grid" },
          card(
            "Status",
            h(
              "dl",
              {},
              h("dt", {}, "Sync"), h("dd", {}, s.enabled ? badge(`on, every ${Math.round(s.intervalSeconds / 60)} min`, "ok") : badge("off", "warn")),
              h("dt", {}, "Places on the map"), h("dd", {}, String(s.count)),
              h("dt", {}, "Data version"), h("dd", { class: "mono" }, s.version),
            ),
            s.enabled ? null : errorBox(errorMessage({ errorCode: "SYNC_DISABLED" })),
          ),
        ),
        card(
          "Recent runs",
          table<SyncRecord>(
            [
              { title: "Finished", cell: (r) => h("span", { title: formatDate(r.finishedAt ?? r.startedAt) }, relativeTime(r.finishedAt ?? r.startedAt)) },
              { title: "Trigger", cell: (r) => r.trigger },
              { title: "Status", cell: (r) => badge(r.status, STATUS_TONE[r.status] ?? "muted") },
              { title: "Rows read", cell: (r) => String(r.fetched), class: "num" },
              { title: "Changes", cell: (r) => formatChanges(r), class: "mono" },
              { title: "Left out", cell: (r) => formatSkipped(r.skipped) },
              { title: "Error", cell: (r) => r.error ?? "", class: "muted" },
            ],
            s.history,
            "No runs yet.",
          ),
        ),
      );
    } catch (e) {
      status.append(errorBox(errorMessage(e)));
    }
  }

  syncBtn.addEventListener("click", async () => {
    if (force.checked) {
      const ok = await confirmDialog(
        "Force the sync?",
        "This also applies a sync that deletes more than half of the places on the map. Use it only when the User Service really removed them.",
        "Force sync",
        true,
      );
      if (!ok) return;
    }
    syncBtn.disabled = true;
    syncBtn.textContent = "Syncing…";
    try {
      const r = await api.syncCommonPlaces(force.checked);
      toast(
        r.status === "ok" ? `Synced: ${formatChanges(r)}, left out ${formatSkipped(r.skipped)}.` : `Sync ${r.status}: ${r.error ?? ""}`,
        r.status === "ok" ? "ok" : "bad",
      );
      force.checked = false;
      map?.refresh();
    } catch (e) {
      toast(errorMessage(e), "bad");
    } finally {
      syncBtn.textContent = "Sync now";
      await reload();
    }
  });

  await reload();
  // The map is optional: the page still works if MapLibre or the styles fail to load.
  let map: { refresh(): void; remove(): void } | null = null;
  try {
    const { showPlacesMap } = await import("../places-map");
    map = await showPlacesMap(mapBox);
  } catch (e) {
    mapBox.replaceWith(errorBox(`The map preview could not load: ${(e as Error).message}`));
  }
  return () => map?.remove();
};
