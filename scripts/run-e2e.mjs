#!/usr/bin/env node
// Starts the Firebase emulators + Vite (emulator mode) and runs the E2E suite.
import { spawn, execSync } from "node:child_process";

const PROJECT = "demo-harshith-nidhi";
const PORT = 5199;

const DATABASE = process.env.E2E_DATABASE || "database";
execSync("node scripts/build-rules.mjs", {
  stdio: "inherit",
  env: { ...process.env, ADMIN_EMAILS: "e2e-admin@example.com", FIRESTORE_DATABASE_ID: DATABASE }
});

const viteEnv = {
  VITE_FIREBASE_API_KEY: "demo-api-key",
  VITE_FIREBASE_AUTH_DOMAIN: `${PROJECT}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: PROJECT,
  VITE_FIREBASE_STORAGE_BUCKET: `${PROJECT}.appspot.com`,
  VITE_FIREBASE_APP_ID: "1:000000000000:web:demo",
  VITE_USE_FIREBASE_EMULATORS: "true",
  VITE_FIRESTORE_DATABASE_ID: DATABASE
};
const envPrefix = Object.entries(viteEnv).map(([k, v]) => `${k}=${v}`).join(" ");
const inner = `${envPrefix} sh -c 'npx vite --port ${PORT} --strictPort --host 127.0.0.1 > test-results/vite.log 2>&1 & VITE=$!; ` +
  `for i in $(seq 1 60); do curl -s -o /dev/null http://127.0.0.1:${PORT} && break; sleep 0.5; done; ` +
  `E2E_PROJECT=${PROJECT} E2E_DATABASE=${DATABASE} node tests/e2e/portal.e2e.mjs; CODE=$?; kill $VITE; exit $CODE'`;

execSync("mkdir -p test-results");
const child = spawn("node", ["scripts/with-emulators.mjs", "--project", PROJECT, "--", inner], { stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 1));
