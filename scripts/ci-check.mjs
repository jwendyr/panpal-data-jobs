#!/usr/bin/env node
// CI entry point: validates every output a pull request adds or changes.
//   node scripts/ci-check.mjs <base-ref> [head-ref=HEAD]
// Looks at files changed between base...head and runs scripts/validate.mjs on each submitted batch.
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = process.argv[2];
const head = process.argv[3] || "HEAD";
if (!base) { console.error("usage: node scripts/ci-check.mjs <base-ref> [head-ref]"); process.exit(2); }
const diff = execFileSync("git", ["diff", "--name-status", "--no-renames", base + "..." + head], { cwd: ROOT, encoding: "utf8" })
  .split("\n").filter(Boolean).map((l) => { const [s, ...p] = l.split("\t"); return { status: s, path: p.join("\t") }; });

const problems = [];
const targets = new Map(); // key -> {job, path, sample}
const JSON_JOBS = ["tools", "translate", "ingredients", "tagging"];
let touchesOutputs = false;
for (const { status, path } of diff) {
  let m;
  if ((m = path.match(/^data\/jobs\/([a-z]+)\/output\/(.+)$/))) {
    touchesOutputs = true;
    const [, job, rest] = m;
    if (status === "D") { problems.push("deleting an output is not allowed: " + path); continue; }
    if (status === "M") { problems.push("existing outputs cannot be changed by contributors: " + path + " (open an issue instead)"); continue; }
    if (JSON_JOBS.includes(job)) {
      if (!/^batch-\d{3}\.json$/.test(rest)) { problems.push(job + ": unexpected file " + path + " (expected data/jobs/" + job + "/output/batch-NNN.json)"); continue; }
      targets.set(path, { job, path, sample: false });
    } else if (job === "photos" || job === "restyle") {
      const mm = rest.match(/^(batch-\d{3})\/([^/]+)$/);
      if (!mm) { problems.push(job + ": unexpected file " + path + " (expected data/jobs/" + job + "/output/batch-NNN/<file>)"); continue; }
      const dir = "data/jobs/" + job + "/output/" + mm[1];
      targets.set(dir, { job, path: dir, sample: false });
    } else problems.push("unknown job folder in " + path);
  } else if ((m = path.match(/^examples\/([a-z]+)\/(batch-\d{3}\.sample)(\.json|\/.+)$/))) {
    if (status === "D") continue;
    const [, job, name, rest] = m;
    const p = "examples/" + job + "/" + name + (rest === ".json" ? ".json" : "");
    if (rest === ".json" ? !JSON_JOBS.includes(job) : !["photos", "restyle"].includes(job)) { problems.push("wrong sample layout for job " + job + ": " + path); continue; }
    targets.set(p, { job, path: p, sample: true });
  } else if (/^data\/jobs\/[a-z]+\/input\//.test(path) && touchesOutputs) {
    problems.push("a submission PR must not change input files: " + path);
  }
}
if (!targets.size && !problems.length) { console.log("No data-job outputs or examples in this change; nothing to validate."); process.exit(0); }
let failed = problems.length;
for (const p of problems) console.log("ERROR " + p);
for (const t of targets.values()) {
  console.log("\n=== " + t.job + " " + t.path + (t.sample ? " (sample)" : ""));
  const r = spawnSync("node", ["scripts/validate.mjs", t.job, t.path, ...(t.sample ? ["--sample"] : [])], { cwd: ROOT, stdio: "inherit" });
  if (r.status !== 0) failed++;
}
console.log("\n" + (failed ? "FAILED: " + failed + " problem(s)" : "All " + targets.size + " submission(s) passed."));
process.exit(failed ? 1 : 0);
