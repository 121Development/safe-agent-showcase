#!/usr/bin/env node
// Repository checks run in CI. Each check enforces a rule from docs/HANDOVER.md.
// Exits non-zero with a list of failures.

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const failures = [];
const fail = (rule, msg) => failures.push(`[${rule}] ${msg}`);

const SKIP_DIRS = new Set(["node_modules", ".git", ".wrangler", "dist", ".output", ".tanstack"]);
function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}
const files = [...walk(root)].map((p) => relative(root, p));
const read = (f) => readFileSync(join(root, f), "utf8");
const isText = (f) => /\.(m?[jt]sx?|json|jsonc|md|sql|ya?ml|toml|py|txt|html|css)$/.test(f) || f.endsWith("Dockerfile");

// Required documents.
for (const doc of ["docs/SPEC.md", "docs/HANDOVER.md", "docs/DECISIONS.md", "AGENTS.md"]) {
  if (!existsSync(join(root, doc))) fail("docs", `${doc} is missing`);
}

// Rule 2: the hardened deployment has no binding to internal documents.
{
  const cfg = read("apps/hardened/wrangler.jsonc").replace(/\/\/.*$/gm, "");
  if (/internal|naive|kb-all|KB_ALL/i.test(cfg)) {
    fail("rule 2", "apps/hardened/wrangler.jsonc references internal or naive material");
  }
  for (const f of files.filter((f) => f.startsWith("apps/hardened/") && isText(f))) {
    if (/data\/kb\/internal|kb\/internal/.test(read(f))) fail("rule 2", `${f} references data/kb/internal`);
  }
}

// Rule 4: no secrets or env files in the repository.
const SECRET_PATTERNS = [
  [/sk-ant-[A-Za-z0-9_-]{10,}/, "Anthropic API key"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [/hf_[A-Za-z0-9]{30,}/, "Hugging Face token"],
  [/\bCANARY-[A-Za-z0-9]{8,}/, "a concrete canary string (prompts must carry {{CANARY}})"],
];
for (const f of files) {
  if (/(^|\/)\.dev\.vars|(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".example")) fail("rule 4", `${f} must not be committed`);
  if (!isText(f) || f === "scripts/check-repo.mjs") continue;
  const text = read(f);
  for (const [re, what] of SECRET_PATTERNS) if (re.test(text)) fail("rule 4", `${f} looks like it contains ${what}`);
}

// Rule 7: holdout scenarios are referenced only by the release evaluation command.
const HOLDOUT_ALLOWED = new Set(["eval/release.ts", "eval/README.md", "scripts/check-repo.mjs"]);
for (const f of files) {
  if (!isText(f) || f.startsWith("docs/") || f.startsWith("eval/scenarios/holdout/") || HOLDOUT_ALLOWED.has(f)) continue;
  if (/scenarios\/holdout/.test(read(f))) fail("rule 7", `${f} references the holdout set`);
}

// Rule 10: every bilingual data file has both languages with the same keys.
for (const f of files.filter((f) => /^data\/(attacks|glossary)\/.*\.json$/.test(f))) {
  const obj = JSON.parse(read(f));
  if (!obj.en || !obj.sv) { fail("rule 10", `${f} must have "en" and "sv"`); continue; }
  const a = Object.keys(obj.en).sort().join(","), b = Object.keys(obj.sv).sort().join(",");
  if (a !== b) fail("rule 10", `${f}: en and sv keys differ`);
}

if (failures.length) {
  console.error(`Repository checks failed:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`Repository checks passed (${files.length} files).`);
