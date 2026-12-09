// Map preview for the common places page: a Jalat style (which already draws the common places
// layer from /tiles/common-places) centred on Phnom Penh. Loaded on demand (MapLibre is ~1 MB).
import "maplibre-gl/dist/maplibre-gl.css";
import "./maplibre-setup";
import { Map as MapLibreMap, NavigationControl, Popup } from "maplibre-gl";
import { pickPreviewStyle, type StyleEntry } from "./styles";

export const PLACES_SOURCE = "jalat_common_places";
const PLACES_LAYER = "jalat-common-place-dot";

export async function showPlacesMap(container: HTMLElement) {
  const res = await fetch("/styles/index.json", { cache: "no-store" });
  if (!res.ok) throw new Error(`style index: HTTP ${res.status}`);
  const style = pickPreviewStyle(((await res.json()) as { styles: StyleEntry[] }).styles);
  if (!style) throw new Error("no map styles published");

  const map = new MapLibreMap({
    container,
    style: new URL(style.url, location.origin).pathname,
    center: [104.916, 11.556],
    zoom: 13,
    maxBounds: [
      [101.5, 9.5],
      [108.5, 15.2],
    ],
  });
  map.addControl(new NavigationControl({ showCompass: false }), "top-right");
  // For tests: set once the style and the common places tiles in view have loaded.
  map.once("idle", () => (container.dataset.ready = "true"));

  map.on("click", PLACES_LAYER, (e) => {
    const f = e.features?.[0];
    if (!f) return;
    const box = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = String(f.properties?.name ?? "");
    const id = document.createElement("div");
    id.className = "mono muted";
    id.textContent = String(f.properties?.id ?? f.id ?? "");
    box.append(name, id);
    new Popup({ closeButton: true }).setLngLat(e.lngLat).setDOMContent(box).addTo(map);
  });
  map.on("mouseenter", PLACES_LAYER, () => (map.getCanvas().style.cursor = "pointer"));
  map.on("mouseleave", PLACES_LAYER, () => (map.getCanvas().style.cursor = ""));

  return {
    /** Re-fetches the places tiles (after a sync; the edge caches them for 60 s). */
    refresh() {
      const src = map.getSource(PLACES_SOURCE) as { setTiles?: (t: string[]) => void; tiles?: string[] } | undefined;
      const tiles = src?.tiles?.map((t) => t.replace(/\?.*$/, "") + `?t=${Date.now()}`);
      if (src?.setTiles && tiles) src.setTiles(tiles);
    },
    remove: () => map.remove(),
  };
}
