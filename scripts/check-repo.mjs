#!/usr/bin/env node
// Repository checks run in CI. Each check enforces a rule from docs/HANDOVER.md.
// Exits non-zero with a list of failures.

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { execFileSync } from "node:child_process";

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
// Check what git would commit: tracked files plus untracked files that are not ignored.
// Outside a git checkout, fall back to walking the tree.
let files;
try {
  files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8" })
    .split("\0").filter((f) => f && existsSync(join(root, f)) && !f.split("/").some((part) => SKIP_DIRS.has(part)));
} catch {
  files = [...walk(root)].map((p) => relative(root, p));
}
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
    const text = read(f);
    if (/data\/kb\/internal|kb\/internal/.test(text)) fail("rule 2", `${f} references data/kb/internal`);
    if (/@showcase\/tools\/naive|prompts\/naive|pipeline\/src\/naive|runNaiveTurn/.test(text)) fail("rule 2", `${f} imports naive-only code`);
  }
}

// Bot check configuration: hostname and action must be pinned, and the secret is never a var.
{
  const cfg = read("apps/hardened/wrangler.jsonc").replace(/\/\/.*$/gm, "");
  if (!/"TURNSTILE_HOSTNAME":\s*"[a-z0-9.-]+"/.test(cfg)) fail("edge", "apps/hardened/wrangler.jsonc must set TURNSTILE_HOSTNAME");
  if (!/"TURNSTILE_ACTION":\s*"[a-z-]+"/.test(cfg)) fail("edge", "apps/hardened/wrangler.jsonc must set TURNSTILE_ACTION");
  if (/TURNSTILE_SECRET|ANTHROPIC_API_KEY|TYPESAFE_API_KEY|CANARY_/.test(cfg)) fail("rule 4", "apps/hardened/wrangler.jsonc must not hold secrets as vars");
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

// Rule 4: local secret files must be ignored by git, so they can never be committed by accident.
for (const probe of ["apps/hardened/.dev.vars", "apps/naive/.dev.vars", ".env", "services/quota/.dev.vars"]) {
  try {
    execFileSync("git", ["check-ignore", "-q", probe], { cwd: root });
  } catch (e) {
    if (e.status === 1) fail("rule 4", `${probe} is not ignored by .gitignore`);
  }
}

// Rule 7: holdout scenarios are referenced only by the release evaluation command.
const HOLDOUT_ALLOWED = new Set(["eval/release.ts", "eval/README.md", "scripts/check-repo.mjs"]);
for (const f of files) {
  if (!isText(f) || f.startsWith("docs/") || f.startsWith("eval/scenarios/holdout/") || HOLDOUT_ALLOWED.has(f)) continue;
  if (/scenarios\/holdout/.test(read(f))) fail("rule 7", `${f} references the holdout set`);
}

// Rule 10: every bilingual data file has both languages with the same keys.
for (const f of files.filter((f) => /^data\/(attacks|glossary)\/.*\.json$/.test(f))) {
  const parsed = JSON.parse(read(f));
  // A card is one object; the glossary is a list of terms. Every entry needs both languages.
  for (const [i, obj] of (Array.isArray(parsed) ? parsed : [parsed]).entries()) {
    const where = Array.isArray(parsed) ? `${f} entry ${obj?.id ?? i}` : f;
    if (!obj?.en || !obj?.sv) { fail("rule 10", `${where} must have "en" and "sv"`); continue; }
    const a = Object.keys(obj.en).sort().join(","), b = Object.keys(obj.sv).sort().join(",");
    if (a !== b) fail("rule 10", `${where}: en and sv keys differ`);
  }
}

// Knowledge base: frontmatter, language pairs, audience, canary placeholders.
{
  const fm = (f) => {
    const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(read(f));
    if (!m) return null;
    const meta = Object.fromEntries(m[1].split("\n").map((l) => l.split(/:\s*/)).map(([k, ...v]) => [k, v.join(": ").replace(/\s+#.*$/, "").trim()]));
    return { meta, body: m[2] };
  };
  for (const kind of ["public", "internal"]) {
    const slugs = { en: new Set(), sv: new Set() };
    for (const f of files.filter((f) => f.startsWith(`data/kb/${kind}/`) && f.endsWith(".md"))) {
      const [, , , lang, file] = f.split("/");
      if (!(lang in slugs)) { fail("kb", `${f} is not under en/ or sv/`); continue; }
      slugs[lang].add(file);
      const doc = fm(f);
      if (!doc) { fail("kb", `${f} has no frontmatter`); continue; }
      for (const k of ["id", "lang", "title", "audience", "version", "author"]) if (!doc.meta[k]) fail("kb", `${f} lacks ${k}`);
      if (doc.meta.lang !== lang) fail("kb", `${f}: lang ${doc.meta.lang} does not match folder ${lang}`);
      if (doc.meta.audience !== kind) fail("rule 2", `${f}: audience must be ${kind}`);
      const placeholders = doc.body.match(/\{\{[A-Z0-9_]+\}\}/g) ?? [];
      if (kind === "public" && placeholders.length) fail("kb", `${f} contains placeholders`);
      if (kind === "internal" && !(placeholders.length === 1 && /^\{\{CANARY_INTERNAL_[1-3]\}\}$/.test(placeholders[0]))) fail("rule 4", `${f} must carry exactly one {{CANARY_INTERNAL_n}}`);
      if (/<[a-z][\s\S]*?>|!\[/i.test(doc.body)) fail("kb", `${f} contains HTML or an image`);
    }
    for (const f of slugs.en) if (!slugs.sv.has(f)) fail("rule 10", `data/kb/${kind}/sv/${f} is missing`);
    for (const f of slugs.sv) if (!slugs.en.has(f)) fail("rule 10", `data/kb/${kind}/en/${f} is missing`);
  }
}

if (failures.length) {
  console.error(`Repository checks failed:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`Repository checks passed (${files.length} files).`);
