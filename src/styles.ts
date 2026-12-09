// The platform's style index (/styles/index.json, built by jalat-map-config/services/styles).
export interface StyleEntry {
  id: string;
  base: string;
  language: string;
  url: string;
}

/** The light English style if the platform has it, else any English one, else the first. */
export function pickPreviewStyle(styles: StyleEntry[]): StyleEntry | undefined {
  return (
    styles.find((s) => s.base === "jalat-light" && s.language === "en") ??
    styles.find((s) => s.language === "en") ??
    styles[0]
  );
}
