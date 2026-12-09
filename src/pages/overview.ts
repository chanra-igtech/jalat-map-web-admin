import { fetchHealth } from "../api";
import { errorMessage, formatDate, formatSkipped, relativeTime } from "../format";
import { badge, card, errorBox, h, table } from "../ui";
import type { Page } from "./page";

/** Health of every dependency, the active map data, the common places sync, the last pipeline run. */
export const overviewPage: Page = async ({ api, root }) => {
  root.append(h("h1", {}, "Overview"), h("p", { class: "muted" }, "Loading…"));
  const [health, datasets, places, history] = await Promise.allSettled([
    fetchHealth(),
    api.datasets(),
    api.commonPlaces(),
    api.pipelineHistory(1),
  ]);
  root.lastElementChild?.remove();

  const grid = h("div", { class: "grid" });
  root.append(grid);

  // --- services
  if (health.status === "fulfilled" && health.value) {
    const r = health.value;
    const rows = [
      ...Object.entries(r.info ?? {}).map(([name, v]) => ({ name, status: v.status, detail: "" })),
      ...Object.entries(r.error ?? {}).map(([name, v]) => ({
        name,
        status: v.status,
        detail: String(v.message ?? v.error ?? ""),
      })),
    ].sort((a, b) => a.name.localeCompare(b.name));
    grid.append(
      card(
        "Services",
        h("p", {}, r.status === "ok" ? badge("all up", "ok") : badge("degraded", "bad")),
        table(
          [
            { title: "Dependency", cell: (x) => x.name },
            { title: "Status", cell: (x) => badge(x.status, x.status === "up" ? "ok" : "bad") },
            { title: "", cell: (x) => x.detail, class: "muted" },
          ],
          rows,
        ),
      ),
    );
  } else {
    grid.append(card("Services", errorBox("The gateway's health report is not reachable.")));
  }

  // --- map data
  if (datasets.status === "fulfilled") {
    const d = datasets.value;
    const active = d.versions.find((v) => v.active);
    const last = history.status === "fulfilled" ? history.value[0] : undefined;
    grid.append(
      card(
        "Map data",
        active
          ? h(
              "dl",
              {},
              h("dt", {}, "Region"), h("dd", {}, d.region),
              h("dt", {}, "Active version"), h("dd", {}, active.version),
              h("dt", {}, "OSM data from"), h("dd", {}, `${formatDate(active.osmTimestamp)} (${relativeTime(active.osmTimestamp)})`),
              h("dt", {}, "Validation"),
              h("dd", {}, active.validationPassed ? badge("passed", "ok") : badge(active.validationPassed === false ? "failed" : "unknown", "bad")),
              h("dt", {}, "Last pipeline action"),
              h("dd", {}, last ? `${last.action} ${last.version} (${relativeTime(last.at)})` : "–"),
            )
          : errorBox("No active dataset."),
        h("a", { href: "#/datasets" }, "Datasets and pipeline →"),
      ),
    );
  } else {
    grid.append(card("Map data", errorBox(errorMessage(datasets.reason))));
  }

  // --- common places
  if (places.status === "fulfilled") {
    const p = places.value;
    const last = p.history[0];
    grid.append(
      card(
        "Common places",
        h(
          "dl",
          {},
          h("dt", {}, "Sync"), h("dd", {}, p.enabled ? badge(`on, every ${Math.round(p.intervalSeconds / 60)} min`, "ok") : badge("off", "warn")),
          h("dt", {}, "Places on the map"), h("dd", {}, String(p.count)),
          h("dt", {}, "Last run"),
          h("dd", {}, last ? [badge(last.status, last.status === "ok" ? "ok" : "bad"), ` ${relativeTime(last.finishedAt ?? last.startedAt)}`] : "never"),
          h("dt", {}, "Rows left out"), h("dd", {}, last ? formatSkipped(last.skipped) : "–"),
        ),
        h("a", { href: "#/common-places" }, "Common places →"),
      ),
    );
  } else {
    grid.append(card("Common places", errorBox(errorMessage(places.reason))));
  }
};
