#!/usr/bin/env node
// Writes dist/version.json after a build: which commit the live site was built
// from. The fork's auto-deploy workflow compares it with the latest commit on
// main to decide whether a deploy is needed.
import { writeFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";

let commit = process.env.DEPLOY_COMMIT || process.env.GITHUB_SHA || "";
if (!commit) {
  try {
    commit = execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    commit = "unknown";
  }
}
if (!existsSync("dist")) {
  console.error("dist/ not found – run the build first.");
  process.exit(1);
}
writeFileSync("dist/version.json", JSON.stringify({ commit, builtAt: new Date().toISOString() }) + "\n");
console.log(`dist/version.json: ${commit}`);
