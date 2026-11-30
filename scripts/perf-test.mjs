#!/usr/bin/env node
// Page-speed / latency test of the PRODUCTION build against the local Firebase
// emulators, in Chromium with network + CPU throttling (like a mid-range phone).
// Measures first paint, largest paint, layout shift, bytes transferred, and
// how long sign-in takes to reach the portal.   npm run perf
import { execSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";

const PROJECT = "demo-harshith-perf";
const PORT = 4310;
const require = createRequire(import.meta.url);

async function seedGuest() {
  const AUTH = "http://127.0.0.1:9099";
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "perf_guest@guests.harshith-nidhi-wedding.web.app", password: "perf-pass-1", returnSecureToken: true })
  });
  const { localId } = await res.json();
  await fetch(`http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/members/${localId}`, {
    method: "PATCH",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { name: { stringValue: "Perf Guest" }, role: { stringValue: "guest" }, side: { stringValue: "groom" }, username: { stringValue: "perf_guest" } } })
  });
}

const PROFILES = {
  "Slow 4G phone": { latency: 150, download: (1.6 * 1024 * 1024) / 8, upload: (750 * 1024) / 8, cpu: 4 },
  "Fast 4G phone": { latency: 60, download: (9 * 1024 * 1024) / 8, upload: (1.5 * 1024 * 1024) / 8, cpu: 2 },
  "Desktop broadband": { latency: 15, download: (40 * 1024 * 1024) / 8, upload: (10 * 1024 * 1024) / 8, cpu: 1 }
};

async function measure(browser, name, profile) {
  const context = await browser.newContext({ viewport: profile.cpu > 1 ? { width: 412, height: 860 } : { width: 1366, height: 900 } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: profile.latency, downloadThroughput: profile.download, uploadThroughput: profile.upload });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  let bytes = 0;
  cdp.on("Network.loadingFinished", (e) => (bytes += e.encodedDataLength || 0));
  await page.addInitScript(() => {
    window.__vitals = { lcp: 0, cls: 0 };
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__vitals.lcp = e.startTime))).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__vitals.cls += e.value; })).observe({ type: "layout-shift", buffered: true });
  });

  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "load" });
  await page.getByRole("button", { name: /enter wedding portal/i }).waitFor({ timeout: 60000 });
  const loginReady = Date.now() - t0;
  const paint = await page.evaluate(() => {
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime || 0;
    return { fcp, ...window.__vitals };
  });
  const loginBytes = bytes;

  await page.getByLabel(/username/i).fill("perf_guest");
  await page.getByLabel(/password/i).fill("perf-pass-1");
  const t1 = Date.now();
  await page.getByRole("button", { name: /enter wedding portal/i }).click();
  await page.locator("#gallery").waitFor({ timeout: 90000 });
  const signInToPortal = Date.now() - t1;
  const finalCls = await page.evaluate(() => window.__vitals.cls);
  await context.close();
  return {
    profile: name,
    loginScreenReadyMs: loginReady,
    firstContentfulPaintMs: Math.round(paint.fcp),
    largestContentfulPaintMs: Math.round(paint.lcp),
    cumulativeLayoutShift: +finalCls.toFixed(3),
    loginPageKB: Math.round(loginBytes / 1024),
    signInToPortalMs: signInToPortal,
    totalKB: Math.round(bytes / 1024)
  };
}

function bundleReport() {
  const dir = "dist/assets";
  return readdirSync(dir)
    .filter((f) => /\.(js|css)$/.test(f))
    .map((f) => {
      const buf = readFileSync(`${dir}/${f}`);
      return { file: f, KB: Math.round(statSync(`${dir}/${f}`).size / 1024), gzipKB: Math.round(gzipSync(buf).length / 1024) };
    })
    .sort((a, b) => b.KB - a.KB);
}

async function run() {
  await seedGuest();
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const rows = [];
  for (const [name, profile] of Object.entries(PROFILES)) {
    const r = await measure(browser, name, profile);
    rows.push(r);
    console.log(`\n== ${name} ==`);
    console.log(`  login screen ready ${r.loginScreenReadyMs} ms | FCP ${r.firstContentfulPaintMs} ms | LCP ${r.largestContentfulPaintMs} ms | CLS ${r.cumulativeLayoutShift}`);
    console.log(`  login page ${r.loginPageKB} KB | sign-in → portal ${r.signInToPortalMs} ms | total ${r.totalKB} KB`);
  }
  await browser.close();
  const bundles = bundleReport();
  console.log("\n== Bundles ==");
  bundles.forEach((b) => console.log(`  ${b.file.padEnd(40)} ${String(b.KB).padStart(5)} KB (gzip ${b.gzipKB} KB)`));
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/perf.json", JSON.stringify({ generatedAt: new Date().toISOString(), rows, bundles }, null, 2));
  // Budgets for a wedding site opened on phones.
  const slow = rows[0];
  const failures = [];
  if (slow.largestContentfulPaintMs > 4000) failures.push(`LCP on slow 4G ${slow.largestContentfulPaintMs} ms > 4000 ms`);
  if (rows.some((r) => r.cumulativeLayoutShift > 0.1)) failures.push("layout shift above 0.1");
  console.log(failures.length ? `\nBudget failures: ${failures.join("; ")}` : "\nAll performance budgets met.");
  process.exit(failures.length ? 1 : 0);
}

// Entry point (kept last so every constant above is initialised).
if (!process.env.PERF_INNER) {
  execSync("node scripts/build-rules.mjs", { stdio: "inherit", env: { ...process.env, ADMIN_EMAILS: "perf-admin@example.com", FIRESTORE_DATABASE_ID: "(default)" } });
  execSync("npx vite build", {
    stdio: "inherit",
    env: {
      ...process.env,
      VITE_FIREBASE_API_KEY: "demo-api-key",
      VITE_FIREBASE_AUTH_DOMAIN: `${PROJECT}.firebaseapp.com`,
      VITE_FIREBASE_PROJECT_ID: PROJECT,
      VITE_FIREBASE_STORAGE_BUCKET: `${PROJECT}.appspot.com`,
      VITE_FIREBASE_APP_ID: "1:0:web:0",
      VITE_FIRESTORE_DATABASE_ID: "(default)",
      VITE_USE_FIREBASE_EMULATORS: "true"
    }
  });
  const inner = `sh -c 'npx vite preview --port ${PORT} --strictPort --host 127.0.0.1 > /dev/null 2>&1 & P=$!; sleep 2; PERF_INNER=1 node scripts/perf-test.mjs; C=$?; kill $P 2>/dev/null; exit $C'`;
  const child = spawn("node", ["scripts/with-emulators.mjs", "--project", PROJECT, "--", inner], { stdio: "inherit" });
  child.on("exit", (code) => process.exit(code ?? 1));
} else {
  await run();
}

