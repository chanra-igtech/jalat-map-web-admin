import type { AdminApi } from "../api";

export interface PageContext {
  api: AdminApi;
  /** The page's area; the page owns its children. */
  root: HTMLElement;
}
/** Renders a page; may return a cleanup function (run when leaving the page). */
export type Page = (ctx: PageContext) => Promise<void | (() => void)>;
