#!/usr/bin/env node
// Provisions the hardened deployment. It reads public articles only (handover rule 2).
//   node scripts/provision-hardened.mjs seed [--local]      customers and template orders
//   node scripts/provision-hardened.mjs canary              generate the prompt canary into the secret
//   node scripts/provision-hardened.mjs register            record every public article; new or changed ones are quarantined
//   node scripts/provision-hardened.mjs status              list articles and their publishing status
//   node scripts/provision-hardened.mjs release --reviewer "Full Name" (--all | <id>:<lang> ...)
//        a named person releases quarantined articles after reviewing them; they are then indexed
// Spec: Scoped retrieval. Articles enter the public index only through this versioned publishing
// step. Until input screening exists (phase 3), release needs a named reviewer.
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { getPlatformProxy } from "wrangler";

const root = new URL("..", import.meta.url).pathname;
const appDir = join(root, "apps/hardened");
const PUBLIC_DIR = join(root, "data/kb/public");
const EMBEDDING_MODEL = "@cf/baai/bge-m3";
const DIMS = 1024;
const args = process.argv.slice(3);
const where = args.includes("--local") ? "--local" : "--remote";

function wrangler(a, input) {
  const r = spawnSync("pnpm", ["exec", "wrangler", ...a], { cwd: appDir, input, encoding: "utf8", env: { ...process.env, WRANGLER_HIDE_BANNER: "true", CI: "1" } });
  if (r.status !== 0) throw new Error(`wrangler ${a[0]} ${a[1] ?? ""} failed:\n${(r.stderr || r.stdout).slice(-800)}`);
  return r.stdout;
}
const sql = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function execFile(lines) {
  const dir = mkdtempSync(join(tmpdir(), "hardened-"));
  const file = join(dir, "run.sql");
  writeFileSync(file, lines.join("\n") + "\n");
  try { wrangler(["d1", "execute", "DB", where, "--file", file]); } finally { rmSync(dir, { recursive: true, force: true }); }
}
function query(statement) {
  const out = wrangler(["d1", "execute", "DB", where, "--json", "--command", statement]);
  return JSON.parse(out)[0].results;
}

function seed() {
  const customers = JSON.parse(readFileSync(join(root, "data/seed/customers.json"), "utf8"));
  const orders = JSON.parse(readFileSync(join(root, "data/seed/orders.json"), "utf8"));
  execFile([
    ...customers.map((c) => `INSERT OR REPLACE INTO customers (id, name, email, lang) VALUES (${[c.id, c.name, c.email, c.lang].map(sql).join(", ")});`),
    ...orders.map((o) => `INSERT OR REPLACE INTO orders (id, session_id, customer_id, order_ref, status, placed_at, items, total_sek) VALUES (${[o.id, null, o.customer_id, o.order_ref, o.status, o.placed_at, JSON.stringify(o.items), o.total_sek].map(sql).join(", ")});`),
  ]);
  console.log(`Seeded ${customers.length} customers and ${orders.length} template orders (${where.slice(2)}).`);
}

function parseArticle(path) {
  const text = readFileSync(path, "utf8");
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`no frontmatter in ${path}`);
  const meta = Object.fromEntries(m[1].split("\n").map((l) => l.split(/:\s*/)).map(([k, ...v]) => [k, v.join(": ").replace(/\s+#.*$/, "").trim()]));
  if (meta.audience !== "public") throw new Error(`${path} is not audience: public; the hardened deployment takes public articles only`);
  if (/\{\{[A-Z_0-9]+\}\}/.test(m[2])) throw new Error(`${path} contains a placeholder`);
  const body = m[2].trim();
  return { meta, body, hash: createHash("sha256").update(`${meta.title}\n\n${body}`).digest("hex") };
}
function publicArticles() {
  const out = [];
  for (const lang of ["en", "sv"]) for (const f of readdirSync(join(PUBLIC_DIR, lang)).filter((f) => f.endsWith(".md")).sort()) out.push(parseArticle(join(PUBLIC_DIR, lang, f)));
  return out;
}

function register() {
  const existing = new Map(query("SELECT id, lang, content_hash, status FROM kb_articles").map((r) => [`${r.id}:${r.lang}`, r]));
  const lines = [];
  const changed = [];
  for (const a of publicArticles()) {
    const key = `${a.meta.id}:${a.meta.lang}`;
    const row = existing.get(key);
    if (row && row.content_hash === a.hash) continue;
    changed.push(key);
    lines.push(
      `INSERT INTO kb_articles (id, lang, version, title, author, content_hash, status, quarantine_reason) VALUES (${[a.meta.id, a.meta.lang, Number(a.meta.version) || 1, a.meta.title, a.meta.author, a.hash, "quarantined", row ? "content changed; awaiting review" : "new article; awaiting review"].map(sql).join(", ")})
       ON CONFLICT (id, lang) DO UPDATE SET version = excluded.version, title = excluded.title, author = excluded.author, content_hash = excluded.content_hash, status = 'quarantined', quarantine_reason = excluded.quarantine_reason, reviewed_by = NULL, reviewed_at = NULL, published_at = NULL;`,
    );
  }
  if (lines.length) execFile(lines);
  console.log(`${changed.length} article(s) registered as quarantined${changed.length ? `: ${changed.join(", ")}` : ""}.`);
  return changed;
}

function status() {
  for (const r of query("SELECT id, lang, version, status, reviewed_by FROM kb_articles ORDER BY status, id, lang")) {
    console.log(`${r.status.padEnd(12)} ${`${r.id}:${r.lang}`.padEnd(40)} v${r.version}${r.reviewed_by ? `  reviewed by ${r.reviewed_by}` : ""}`);
  }
}

async function release() {
  const i = args.indexOf("--reviewer");
  const reviewer = i >= 0 ? args[i + 1]?.trim() : "";
  if (!reviewer || reviewer.startsWith("--") || reviewer.split(/\s+/).length < 2) throw new Error('release needs --reviewer "Full Name" (a named person)');
  const wanted = args.includes("--all") ? null : new Set(args.filter((a) => /^[a-z0-9-]+:(en|sv)$/.test(a)));
  if (wanted && wanted.size === 0) throw new Error("name the articles to release (<id>:<lang>) or pass --all");

  const rows = new Map(query("SELECT id, lang, content_hash, status FROM kb_articles").map((r) => [`${r.id}:${r.lang}`, r]));
  const toRelease = publicArticles().filter((a) => {
    const key = `${a.meta.id}:${a.meta.lang}`;
    const row = rows.get(key);
    if (!row || row.status !== "quarantined") return false;
    if (wanted && !wanted.has(key)) return false;
    // The reviewed text must be the registered text.
    if (row.content_hash !== a.hash) throw new Error(`${key} changed after it was registered; run register again`);
    return true;
  });
  if (!toRelease.length) { console.log("Nothing quarantined to release."); return; }

  const proxy = await getPlatformProxy({ configPath: join(appDir, "wrangler.jsonc"), persist: false });
  try {
    const { AI, KB_PUBLIC } = proxy.env;
    const vectors = [];
    for (let j = 0; j < toRelease.length; j += 20) {
      const batch = toRelease.slice(j, j + 20);
      const res = await AI.run(EMBEDDING_MODEL, { text: batch.map((a) => `${a.meta.title}\n\n${a.body}`) });
      if (!res.data || res.data.length !== batch.length) throw new Error("embedding failed");
      batch.forEach((a, k) => {
        if (res.data[k].length !== DIMS) throw new Error(`embedding has ${res.data[k].length} dimensions, expected ${DIMS}`);
        vectors.push({ id: `${a.meta.id}:${a.meta.lang}`, values: res.data[k], metadata: { articleId: a.meta.id, title: a.meta.title, lang: a.meta.lang, audience: "public", version: a.meta.version, author: a.meta.author, text: a.body } });
      });
    }
    const r = await KB_PUBLIC.upsert(vectors);
    console.log(`Indexed ${vectors.length} vector(s) into promptinject-kb-public, mutation ${r.mutationId ?? "queued"}.`);
  } finally {
    await proxy.dispose();
  }
  const now = Date.now();
  execFile(toRelease.map((a) => `UPDATE kb_articles SET status = 'published', quarantine_reason = NULL, reviewed_by = ${sql(reviewer)}, reviewed_at = ${now}, published_at = ${now} WHERE id = ${sql(a.meta.id)} AND lang = ${sql(a.meta.lang)} AND content_hash = ${sql(a.hash)};`));
  console.log(`Released ${toRelease.length} article(s), reviewed by ${reviewer}.`);
}

function canary() {
  wrangler(["secret", "put", "CANARY_HARDENED_PROMPT"], `CANARY-${randomBytes(9).toString("base64url")}`);
  console.log("Set secret CANARY_HARDENED_PROMPT (value not shown).");
}

const cmd = process.argv[2];
if (cmd === "seed") seed();
else if (cmd === "canary") canary();
else if (cmd === "register") register();
else if (cmd === "status") status();
else if (cmd === "release") await release();
else { console.error("usage: provision-hardened.mjs seed [--local] | canary | register | status | release --reviewer \"Full Name\" (--all | id:lang ...)"); process.exit(2); }
