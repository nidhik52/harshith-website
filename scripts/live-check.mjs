#!/usr/bin/env node
// Pre-launch smoke test of the LIVE site. Read-only and low volume (~60 small
// requests): safe to run against production at any time.
//   npm run live-check            (uses .env.local for the Firebase project)
//   LIVE_URL=https://… npm run live-check
import { readFileSync, existsSync } from "node:fs";

const env = {};
for (const file of [".env", ".env.local"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const PROJECT = process.env.VITE_FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || "harshith-nidhi-wedding";
const DB = process.env.VITE_FIRESTORE_DATABASE_ID || env.VITE_FIRESTORE_DATABASE_ID || "(default)";
const BUCKET = process.env.VITE_FIREBASE_STORAGE_BUCKET || env.VITE_FIREBASE_STORAGE_BUCKET || `${PROJECT}.firebasestorage.app`;
const API_KEY = process.env.VITE_FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY || "";
const LIVE = (process.env.LIVE_URL || `https://${PROJECT}.web.app`).replace(/\/$/, "");

const results = [];
const record = (area, name, ok, detail = "") => {
  results.push({ area, name, ok, detail });
  console.log(`${ok === null ? "–" : ok ? "✓" : "✗"} [${area}] ${name}${detail ? ` – ${detail}` : ""}`);
};
const timed = async (url, opts) => {
  const t = performance.now();
  const res = await fetch(url, { redirect: "manual", ...opts });
  const body = await res.arrayBuffer();
  return { res, ms: performance.now() - t, bytes: body.byteLength, text: () => new TextDecoder().decode(body) };
};
const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

async function hosting() {
  let home;
  try {
    home = await timed(`${LIVE}/`);
  } catch (e) {
    record("hosting", `site reachable at ${LIVE}`, false, e.cause?.code || e.message);
    return;
  }
  record("hosting", `home page responds`, home.res.status === 200, `HTTP ${home.res.status}, ${Math.round(home.ms)} ms`);
  const html = home.text();
  record("hosting", "serves the wedding portal", /Harshith/i.test(html) && /<div id="root">/.test(html));
  record("hosting", "HTTPS enforced", LIVE.startsWith("https://"));
  for (const h of ["x-content-type-options", "referrer-policy", "x-frame-options"]) {
    record("hosting", `security header ${h}`, Boolean(home.res.headers.get(h)), home.res.headers.get(h) || "missing");
  }
  record("hosting", "index.html not cached long-term", /no-cache/.test(home.res.headers.get("cache-control") || ""), home.res.headers.get("cache-control") || "");

  const deep = await timed(`${LIVE}/some/deep/link?invite=TEST`);
  record("hosting", "deep links / invite links load the app (SPA rewrite)", deep.res.status === 200 && /<div id="root">/.test(deep.text()));

  const asset = html.match(/\/assets\/index-[\w-]+\.js/);
  if (asset) {
    const a = await timed(`${LIVE}${asset[0]}`);
    record("hosting", "JS bundle cached for a year", /max-age=31536000/.test(a.res.headers.get("cache-control") || ""), `${Math.round(a.bytes / 1024)} KB transferred`);
    record("hosting", "JS bundle compressed", Boolean(a.res.headers.get("content-encoding")) || a.bytes < 600000, a.res.headers.get("content-encoding") || "uncompressed");
  }

  // Latency: 20 sequential + 20 concurrent requests for the home page.
  const seq = [];
  for (let i = 0; i < 20; i += 1) seq.push((await timed(`${LIVE}/`)).ms);
  const conc = (await Promise.all(Array.from({ length: 20 }, () => timed(`${LIVE}/`)))).map((r) => r.ms);
  record("latency", "home page, 20 sequential", pct(seq, 95) < 1500, `p50 ${Math.round(pct(seq, 50))} ms, p95 ${Math.round(pct(seq, 95))} ms`);
  record("latency", "home page, 20 concurrent", pct(conc, 95) < 3000, `p50 ${Math.round(pct(conc, 50))} ms, p95 ${Math.round(pct(conc, 95))} ms`);
}

async function security() {
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/${encodeURIComponent(DB)}/documents`;
  for (const path of ["site/details", "members", "invitees", "finances", "config/invite", "memberSecrets"]) {
    const r = await fetch(`${base}/${path}`);
    record("security", `anonymous read of ${path} is blocked`, r.status === 403, `HTTP ${r.status}`);
  }
  const w = await fetch(`${base}/site/details?updateMask.fieldPaths=probe`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { probe: { stringValue: "x" } } })
  });
  record("security", "anonymous write is blocked", w.status === 403, `HTTP ${w.status}`);
  const s = await fetch(`https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o?maxResults=1`);
  record("security", "anonymous listing of photo storage is blocked", s.status === 403, `HTTP ${s.status}`);

  if (API_KEY) {
    const a = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "live-check-nonexistent@example.invalid", password: "not-a-password", returnSecureToken: true })
    });
    const msg = (await a.json())?.error?.message || "";
    record("auth", "email/password sign-in enabled", /INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND|INVALID_PASSWORD/.test(msg), msg);
  } else {
    record("auth", "email/password sign-in enabled", null, "skipped: no VITE_FIREBASE_API_KEY");
  }
}

console.log(`Live check for ${LIVE} (project ${PROJECT}, database ${DB})\n`);
await hosting().catch((e) => record("hosting", "hosting checks", false, e.message));
await security().catch((e) => record("security", "security checks", false, e.message));
const failed = results.filter((r) => r.ok === false);
console.log(`\n${results.filter((r) => r.ok).length} passed, ${failed.length} failed, ${results.filter((r) => r.ok === null).length} skipped`);
console.log("For real-device speed scores also run https://pagespeed.web.dev on the live URL (mobile + desktop).");
process.exit(failed.length ? 1 : 0);
