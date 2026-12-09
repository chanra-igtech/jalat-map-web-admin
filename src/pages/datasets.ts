import type { DatasetVersion, PipelineEvent } from "../api";
import { errorMessage, formatBytes, formatDate, relativeTime } from "../format";
import { badge, card, errorBox, h, modal, table } from "../ui";
import type { Page, PageContext } from "./page";

/** Published map data versions and the pipeline's history. Rollbacks are done on the server. */
export const datasetsPage: Page = async (ctx) => {
  const { api, root } = ctx;
  root.append(
    h("h1", {}, "Datasets and pipeline"),
    h(
      "p",
      { class: "muted" },
      "Each weekly pipeline run publishes a new version of the map data (tiles and routing graph). To roll back, run pipeline/bin/map-pipeline-run.sh rollback on the server (docs/operations/dataset-versioning.md).",
    ),
  );
  const [datasets, history] = await Promise.allSettled([api.datasets(), api.pipelineHistory(50)]);

  if (datasets.status === "fulfilled") {
    const d = datasets.value;
    root.append(
      card(
        `Versions (${d.region})`,
        table<DatasetVersion>(
          [
            { title: "Version", cell: (v) => [h("strong", { class: "mono" }, v.version), v.active ? " " : null, v.active ? badge("active", "ok") : null] },
            { title: "Published", cell: (v) => h("span", { title: formatDate(v.publishedAt) }, relativeTime(v.publishedAt)) },
            { title: "OSM data from", cell: (v) => formatDate(v.osmTimestamp) },
            {
              title: "Validation",
              cell: (v) => (v.validationPassed === null ? badge("no report") : badge(v.validationPassed ? "passed" : "failed", v.validationPassed ? "ok" : "bad")),
            },
            { title: "Tiles", cell: (v) => `${formatBytes(v.tiles.bytes)}${v.tiles.tileCount ? `, ${v.tiles.tileCount.toLocaleString()} tiles` : ""}` },
            { title: "Routing", cell: (v) => (v.routing ? `${formatBytes(v.routing.bytes)} (${v.routing.profiles.join(", ")})` : "–") },
            { title: "", class: "actions", cell: (v) => h("button", { onclick: () => showDetail(ctx, v.version) }, "Details") },
          ],
          d.versions,
          "No versions published yet.",
        ),
      ),
    );
  } else {
    root.append(errorBox(errorMessage(datasets.reason)));
  }

  root.append(
    card(
      "Pipeline history",
      history.status === "fulfilled"
        ? table<PipelineEvent>(
            [
              { title: "When", cell: (e) => h("span", { title: formatDate(e.at) }, relativeTime(e.at)) },
              { title: "Action", cell: (e) => badge(e.action, e.action === "rollback" ? "warn" : "muted") },
              { title: "Version", cell: (e) => e.version, class: "mono" },
              { title: "Previous", cell: (e) => e.previous ?? "–", class: "mono" },
            ],
            history.value,
            "No pipeline runs recorded.",
          )
        : errorBox(errorMessage(history.reason)),
    ),
  );
};

async function showDetail({ api }: PageContext, version: string) {
  const body = h("div", {}, h("p", { class: "muted" }, "Loading…"));
  modal(`Version ${version}`, body);
  try {
    const d = await api.dataset(version);
    body.replaceChildren(
      h("h3", {}, "Validation"),
      d.validation ? h("pre", {}, JSON.stringify(d.validation, null, 2)) : h("p", { class: "muted" }, "No validation report."),
      h("h3", {}, "Manifest"),
      h("pre", {}, JSON.stringify(d.manifest, null, 2)),
    );
  } catch (e) {
    body.replaceChildren(errorBox(errorMessage(e)));
  }
}
