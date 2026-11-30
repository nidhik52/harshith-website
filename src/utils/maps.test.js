import { describe, expect, it } from "vitest";
import { normalizeMapUrl, mapsSearchUrl } from "./maps";

describe("normalizeMapUrl", () => {
  it("strips WhatsApp tracking from share links but keeps the pin", () => {
    expect(normalizeMapUrl("https://maps.app.goo.gl/K7vn5Rk7bMBWSRjm7?g_st=aw")).toBe("https://maps.app.goo.gl/K7vn5Rk7bMBWSRjm7");
  });
  it("rewrites legacy maps.google.com/?q= links to the official Maps URL", () => {
    expect(normalizeMapUrl("https://maps.google.com/?q=Parichaya+Hotel+Nandanavana")).toBe(mapsSearchUrl("Parichaya Hotel Nandanavana"));
  });
  it("keeps official search links and upgrades http", () => {
    const u = "https://www.google.com/maps/search/?api=1&query=Udupi+Sri+Krishna+Temple";
    expect(normalizeMapUrl(u)).toBe(u);
    expect(normalizeMapUrl(u.replace("https", "http"))).toBe(u);
  });
  it("falls back to a place search for dead or missing links", () => {
    expect(normalizeMapUrl("https://goo.gl/maps/abc123", "Kalamandir, Nagoor")).toBe(mapsSearchUrl("Kalamandir, Nagoor"));
    expect(normalizeMapUrl("", "Kalamandir, Nagoor")).toBe(mapsSearchUrl("Kalamandir, Nagoor"));
    expect(normalizeMapUrl("javascript:alert(1)", "X")).toBe(mapsSearchUrl("X"));
  });
  it("turns a typed address into a search", () => {
    expect(normalizeMapUrl("Syntheri Rocks, Dandeli")).toBe(mapsSearchUrl("Syntheri Rocks, Dandeli"));
  });
});
