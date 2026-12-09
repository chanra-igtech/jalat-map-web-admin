import { describe, expect, it } from "vitest";
import { routeFromHash } from "./router";
import { pickPreviewStyle } from "./styles";

describe("routeFromHash", () => {
  it("maps hashes to pages, unknown ones to the overview", () => {
    expect(routeFromHash("#/api-keys")).toBe("api-keys");
    expect(routeFromHash("#common-places")).toBe("common-places");
    expect(routeFromHash("#/datasets?x=1")).toBe("datasets");
    expect(routeFromHash("")).toBe("overview");
    expect(routeFromHash("#/nope")).toBe("overview");
  });
});

describe("pickPreviewStyle", () => {
  const s = (base: string, language: string) => ({ id: `${base}-${language}`, base, language, url: `/styles/${base}-${language}.json` });
  it("prefers Jalat Light in English, then any English style, then the first", () => {
    expect(pickPreviewStyle([s("osm-bright", "km"), s("jalat-light", "km"), s("jalat-light", "en")])?.id).toBe("jalat-light-en");
    expect(pickPreviewStyle([s("osm-bright", "km"), s("positron", "en")])?.id).toBe("positron-en");
    expect(pickPreviewStyle([s("osm-bright", "km")])?.id).toBe("osm-bright-km");
    expect(pickPreviewStyle([])).toBeUndefined();
  });
});
