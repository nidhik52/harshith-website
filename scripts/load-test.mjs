#!/usr/bin/env node
// Load test against an ISOLATED local environment only:
//   * Firebase Auth / Firestore / Storage emulators (Security Rules enforced)
//   * the production build served by `vite preview`
// It never talks to the real Firebase project, so it cannot generate
// production traffic or cost. Emulator numbers indicate correctness under
// concurrency and relative cost per page view, NOT production latency.
//
// Run with: npm run loadtest   (wraps itself in the emulators + preview server)
import { spawn, execSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const PROJECT = "demo-harshith-nidhi-load";
const AUTH = "http://127.0.0.1:9099";
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const STORAGE = "http://127.0.0.1:9199";
const BUCKET = `${PROJECT}.appspot.com`;
const PREVIEW = "http://127.0.0.1:4199";
const LEVELS = (process.env.LOAD_LEVELS || "10,25,50,100").split(",").map(Number);
const OWNER = { Authorization: "Bearer owner", "Content-Type": "application/json" };

// ---------------------------------------------------------------------------
function fsValue(v) {
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(fsValue) } };
  if (v && typeof v === "object") return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fsValue(x)])) } };
  return { nullValue: null };
}
const fields = (obj) => ({ fields: Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fsValue(v)])) });

async function ownerSet(path, data) {
  const res = await fetch(`${FS}/${path}`, { method: "PATCH", headers: OWNER, body: JSON.stringify(fields(data)) });
  if (!res.ok) throw new Error(`seed ${path} ${res.status} ${await res.text()}`);
}

async function signUp(email, password) {
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  return res.json();
}

const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : 0);

async function timed(stats, key, fn) {
  const t = performance.now();
  try {
    const res = await fn();
    const ms = performance.now() - t;
    (stats.lat[key] ||= []).push(ms);
    if (!res.ok) {
      stats.errors.push(`${key} HTTP ${res.status}`);
      return null;
    }
    return res;
  } catch (e) {
    stats.errors.push(`${key} ${e.message}`);
    return null;
  }
}

async function runInner() {
  const maxUsers = Math.max(...LEVELS);
  console.log(`Seeding emulator: ${maxUsers} guests, 6 events, 24 photos (12 stored files)…`);
  await ownerSet("site/details", { couple: "Harshith & Nidhi" });
  await ownerSet("site/meta", { seededAt: new Date().toISOString() });
  await ownerSet("site/teamBonuses", { groom: 50, bride: 40 });
  for (let i = 0; i < 6; i++) await ownerSet(`events/evt-${i}`, { name: `Event ${i}`, order: i });
  for (let i = 0; i < 5; i++) await ownerSet(`gameRounds/gm-${i}`, { title: `Round ${i}`, order: i });

  // 12 real image objects in the Storage emulator (~150 KB each) + 12 URL photos.
  const img = Buffer.alloc(150 * 1024, 7);
  const photoUrls = [];
  for (let i = 0; i < 12; i++) {
    const name = `gallery/ph-${i}/photo.jpg`;
    const up = await fetch(`${STORAGE}/v0/b/${BUCKET}/o?name=${encodeURIComponent(name)}`, {
      method: "POST",
      headers: { Authorization: "Bearer owner", "Content-Type": "image/jpeg" },
      body: img
    });
    if (!up.ok) throw new Error(`storage seed ${up.status} ${await up.text()}`);
    photoUrls.push(`${STORAGE}/v0/b/${BUCKET}/o/${encodeURIComponent(name)}?alt=media`);
    await ownerSet(`photos/ph-${i}`, { title: `Photo ${i}`, url: photoUrls[i], storagePath: name, source: "storage" });
    await ownerSet(`photos/url-${i}`, { title: `Link ${i}`, url: `/marvanthe.jpeg`, source: "url" });
  }

  const guests = [];
  for (let i = 0; i < maxUsers; i++) {
    const g = await signUp(`load_guest_${i}@guests.example`, "load-pass-123");
    await ownerSet(`members/${g.localId}`, { name: `Guest ${i}`, role: "guest", username: `load_guest_${i}` });
    await ownerSet(`players/${g.localId}`, { ownerUid: g.localId, name: `Guest ${i}`, side: i % 2 ? "bride" : "groom", score: 0, completedRounds: [] });
    guests.push(g);
  }

  // One "guest visit": sign in, load the portal data, view 4 photos, play a quiz round.
  const visit = async (guest, round, stats) => {
    const login = await timed(stats, "auth.signIn", () =>
      fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: guest.email, password: "load-pass-123", returnSecureToken: true })
      })
    );
    if (!login) return;
    const { idToken } = await login.json();
    const auth = { Authorization: `Bearer ${idToken}` };
    let docsRead = 0;
    const reads = await Promise.all(
      ["site", "events", "photos", "gameRounds", "players"].map((c) =>
        timed(stats, `firestore.list.${c}`, () => fetch(`${FS}/${c}?pageSize=300`, { headers: auth }))
      )
    );
    for (const r of reads) if (r) docsRead += ((await r.json()).documents || []).length;
    stats.docsRead += docsRead;
    // Rules must still deny private data under load.
    const denied = await fetch(`${FS}/invitees`, { headers: auth });
    if (denied.status !== 403) stats.errors.push(`SECURITY: invitees returned ${denied.status}`);
    await Promise.all(
      [0, 1, 2, 3].map((k) =>
        timed(stats, "storage.download", async () => {
          const r = await fetch(`${photoUrls[(round + k) % photoUrls.length]}`, { headers: auth });
          if (r.ok) stats.bytes += (await r.arrayBuffer()).byteLength;
          return r;
        })
      )
    );
    // Concurrent writes: each guest records one quiz result (rules-validated update).
    const mine = await fetch(`${FS}/players/${guest.localId}`, { headers: auth }).then((r) => r.json());
    const score = Number(mine.fields.score.integerValue || 0) + 20;
    const rounds = (mine.fields.completedRounds.arrayValue.values || []).map((v) => v.stringValue);
    await timed(stats, "firestore.write.quiz", () =>
      fetch(`${FS}/players/${guest.localId}?updateMask.fieldPaths=score&updateMask.fieldPaths=completedRounds`, {
        method: "PATCH",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify(fields({ score, completedRounds: [...rounds, `round-${round}`] }))
      })
    );
  };

  const report = { generatedAt: new Date().toISOString(), environment: "Firebase emulators + vite preview (local, isolated)", levels: [] };
  let round = 0;
  for (const users of LEVELS) {
    round += 1;
    const stats = { lat: {}, errors: [], docsRead: 0, bytes: 0 };
    const t = performance.now();
    await Promise.all(guests.slice(0, users).map((g) => visit(g, round, stats)));
    const wall = performance.now() - t;

    // Static site: N concurrent clients hammering the built SPA for 8 s.
    const autocannon = require("autocannon");
    const web = await autocannon({ url: PREVIEW, connections: users, duration: 8, requests: [{ path: "/" }] });

    const summary = Object.fromEntries(
      Object.entries(stats.lat).map(([k, arr]) => {
        const s = [...arr].sort((a, b) => a - b);
        return [k, { n: s.length, p50: +pct(s, 50).toFixed(1), p95: +pct(s, 95).toFixed(1), max: +s.at(-1).toFixed(1) }];
      })
    );
    const total = Object.values(stats.lat).reduce((a, v) => a + v.length, 0);
    const level = {
      concurrentUsers: users,
      wallClockMs: Math.round(wall),
      backendRequests: total,
      errorCount: stats.errors.length,
      errorRate: +(stats.errors.length / Math.max(1, total)).toFixed(4),
      errors: [...new Set(stats.errors)].slice(0, 10),
      firestoreDocsReadPerVisit: +(stats.docsRead / users).toFixed(1),
      storageMBDownloaded: +(stats.bytes / 1048576).toFixed(1),
      latencyMs: summary,
      staticSite: {
        connections: users,
        requestsPerSec: Math.round(web.requests.average),
        latencyP50: web.latency.p50,
        latencyP99: web.latency.p99,
        non2xx: web.non2xx,
        errors: web.errors
      }
    };
    report.levels.push(level);
    console.log(`\n== ${users} concurrent users ==`);
    console.log(`  backend: ${total} requests in ${level.wallClockMs} ms, errors ${level.errorCount}, docs read/visit ${level.firestoreDocsReadPerVisit}`);
    for (const [k, v] of Object.entries(summary)) console.log(`  ${k.padEnd(26)} n=${String(v.n).padEnd(4)} p50=${v.p50}ms p95=${v.p95}ms max=${v.max}ms`);
    console.log(`  static SPA: ${level.staticSite.requestsPerSec} req/s, p50 ${web.latency.p50}ms, p99 ${web.latency.p99}ms, non-2xx ${web.non2xx}, errors ${web.errors}`);
  }
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/load-test.json", JSON.stringify(report, null, 2));
  console.log("\nSaved test-results/load-test.json");
  const failed = report.levels.some((l) => l.errorCount > 0 || l.staticSite.errors > 0 || l.staticSite.non2xx > 0);
  process.exit(failed ? 1 : 0);
}

if (!process.env.LOAD_INNER) {
  // Outer process: build, start emulators, re-run this script inside them.
  execSync("node scripts/build-rules.mjs", { stdio: "inherit", env: { ...process.env, ADMIN_EMAILS: "load-admin@example.com" } });
  execSync("npx vite build", { stdio: "inherit", env: { ...process.env, VITE_FIREBASE_API_KEY: "demo", VITE_FIREBASE_PROJECT_ID: PROJECT, VITE_FIREBASE_APP_ID: "1:0:web:0", VITE_USE_FIREBASE_EMULATORS: "true" } });
  const inner = `sh -c 'npx vite preview --port 4199 --strictPort --host 127.0.0.1 > /dev/null 2>&1 & P=$!; sleep 2; LOAD_INNER=1 node scripts/load-test.mjs; C=$?; kill $P; exit $C'`;
  const child = spawn("node", ["scripts/with-emulators.mjs", "--project", PROJECT, "--", inner], { stdio: "inherit" });
  child.on("exit", (code) => process.exit(code ?? 1));
} else {
  await runInner();
}

