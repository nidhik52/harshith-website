#!/usr/bin/env node
// Runs a command inside `firebase emulators:exec` with a clean environment.
// Corporate/sandbox HTTP proxies and JAVA_TOOL_OPTIONS banners break the
// emulators' internal Storage -> Firestore rule lookups, so they are removed.
// Usage: node scripts/with-emulators.mjs [--project id] -- <command>
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const sep = args.indexOf("--");
const opts = sep === -1 ? [] : args.slice(0, sep);
const command = (sep === -1 ? args : args.slice(sep + 1)).join(" ");
const projectIdx = opts.indexOf("--project");
const project = projectIdx >= 0 ? opts[projectIdx + 1] : "demo-harshith-nidhi";

const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (/^(https?_proxy|all_proxy|global_agent_https?_proxy|npm_config_https?_proxy|yarn_https?_proxy|docker_https?_proxy|java_tool_options|_java_options)$/i.test(key)) {
    delete env[key];
  }
}

const child = spawn(
  "npx",
  ["firebase", "emulators:exec", "--only", "auth,firestore,storage,functions", "--project", project, command],
  { stdio: "inherit", env }
);
child.on("exit", (code) => process.exit(code ?? 1));
