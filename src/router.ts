// Hash routes (#/api-keys): the edge serves one index.html, and nothing about the page is sent
// to the server in the URL.
export const ROUTES = ["overview", "api-keys", "common-places", "datasets"] as const;
export type Route = (typeof ROUTES)[number];

export function routeFromHash(hash: string): Route {
  const r = hash.replace(/^#\/?/, "").split(/[/?]/)[0];
  return (ROUTES as readonly string[]).includes(r) ? (r as Route) : "overview";
}
