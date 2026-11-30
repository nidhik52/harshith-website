#!/usr/bin/env node
// Builds deployable Security Rules from the templates in firebase/.
// Bootstrap admin e-mails come from ADMIN_EMAILS (comma separated), read from
// the environment or from .env.local / .env (never committed).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const readEnvFile = (file) => {
  const path = join(root, file);
  if (!existsSync(path)) return {};
  const out = {};
  readFileSync(path, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, "");
    });
  return out;
};

const fileEnv = { ...readEnvFile(".env"), ...readEnvFile(".env.local") };
const raw = process.env.ADMIN_EMAILS ?? fileEnv.ADMIN_EMAILS ?? "";
const emails = raw
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const invalid = emails.filter((e) => !/^[^\s@'"\\]+@[^\s@'"\\]+\.[^\s@'"\\]+$/.test(e));
if (invalid.length) {
  console.error(`Invalid ADMIN_EMAILS entries: ${invalid.join(", ")}`);
  process.exit(1);
}

const list = `[${emails.map((e) => `'${e}'`).join(", ")}]`;
const databaseId =
  process.env.FIRESTORE_DATABASE_ID ??
  process.env.VITE_FIRESTORE_DATABASE_ID ??
  fileEnv.VITE_FIRESTORE_DATABASE_ID ??
  "(default)";
if (!/^(\(default\)|[a-z][a-z0-9-]{2,62})$/.test(databaseId)) {
  console.error(`Invalid Firestore database ID: ${databaseId}`);
  process.exit(1);
}
const outDir = join(root, "firebase", "generated");
mkdirSync(outDir, { recursive: true });

for (const name of ["firestore.rules", "storage.rules"]) {
  const template = readFileSync(join(root, "firebase", `${name}.template`), "utf8");
  writeFileSync(
    join(outDir, name),
    template.replaceAll("__ADMIN_EMAILS__", list).replaceAll("__FIRESTORE_DATABASE__", databaseId)
  );
}

if (!emails.length && process.argv.includes("--require-admin")) {
  console.error("ADMIN_EMAILS is empty: no bootstrap administrator could sign in. Set it in .env.local.");
  process.exit(1);
}
console.log(`Security rules generated for Firestore database "${databaseId}" with ${emails.length} bootstrap admin e-mail(s).`);
