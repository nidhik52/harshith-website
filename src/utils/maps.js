// Google Maps link handling.
// * Official "Maps URLs" (https://www.google.com/maps/search/?api=1&query=…)
//   open the Maps app on phones and the website on desktops.
// * Legacy maps.google.com/?q= links are rewritten to that form.
// * Tracking parameters (e.g. WhatsApp's ?g_st=aw) are stripped from share links.
// * Retired goo.gl/maps short links fall back to a place search.
export const mapsSearchUrl = (query) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(query || "").trim())}`;

const TRACKING_PARAMS = ["g_st", "g_ep", "utm_source", "utm_medium", "utm_campaign", "entry", "shorturl"];

export const normalizeMapUrl = (raw, fallbackQuery = "") => {
  const text = String(raw || "").trim();
  const fallback = fallbackQuery ? mapsSearchUrl(fallbackQuery) : "";
  if (!text) return fallback;
  let url;
  try {
    url = new URL(text);
  } catch {
    // Not a URL: treat it as an address to search for.
    return mapsSearchUrl(text);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
  url.protocol = "https:";
  const host = url.hostname.toLowerCase();

  if (host === "maps.app.goo.gl") {
    TRACKING_PARAMS.forEach((p) => url.searchParams.delete(p));
    return url.toString().replace(/\?$/, "");
  }
  // The old goo.gl shortener (goo.gl/maps/…) no longer resolves.
  if (host === "goo.gl") return fallback || text;
  if (host === "maps.google.com" || ((host === "www.google.com" || host === "google.com") && url.pathname === "/maps")) {
    const q = url.searchParams.get("q") || url.searchParams.get("query");
    if (q) return mapsSearchUrl(q);
  }
  if (host.endsWith("google.com") && url.pathname.startsWith("/maps")) {
    TRACKING_PARAMS.forEach((p) => url.searchParams.delete(p));
    return url.toString();
  }
  return url.toString();
};

export const isMapUrl = (raw) => {
  try {
    const host = new URL(String(raw)).hostname.toLowerCase();
    return host === "maps.app.goo.gl" || host === "maps.google.com" || /(^|\.)google\.[a-z.]+$/.test(host);
  } catch {
    return false;
  }
};
