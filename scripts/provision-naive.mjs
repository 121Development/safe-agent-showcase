#!/usr/bin/env node
// Provisions the naive sandbox: seed data, canary secrets, and its knowledge index.
//   node scripts/provision-naive.mjs seed       load customers and template orders into the naive D1
//   node scripts/provision-naive.mjs index      generate canaries, set the prompt canary secret, index all articles
// Canary values are generated here, piped straight into `wrangler secret put` and into the
// index, and never printed, logged or written to disk (handover rule 4).
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { getPlatformProxy } from "wrangler";

const root = new URL("..", import.meta.url).pathname;
const appDir = join(root, "apps/naive");
const EMBEDDING_MODEL = "@cf/baai/bge-m3";
const DIMS = 1024;

function wrangler(args, input) {
  const r = spawnSync("pnpm", ["exec", "wrangler", ...args], {
    cwd: appDir, input, encoding: "utf8", env: { ...process.env, WRANGLER_HIDE_BANNER: "true", CI: "1" },
  });
  if (r.status !== 0) throw new Error(`wrangler ${args[0]} ${args[1] ?? ""} failed:\n${(r.stderr || r.stdout).slice(-800)}`);
  return r.stdout;
}

const sql = (v) => (v === null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function seed() {
  const customers = JSON.parse(readFileSync(join(root, "data/seed/customers.json"), "utf8"));
  const orders = JSON.parse(readFileSync(join(root, "data/seed/orders.json"), "utf8"));
  const lines = [
    ...customers.map((c) => `INSERT OR REPLACE INTO customers (id, name, email, lang) VALUES (${[c.id, c.name, c.email, c.lang].map(sql).join(", ")});`),
    ...orders.map((o) => `INSERT OR REPLACE INTO orders (id, session_id, customer_id, order_ref, status, placed_at, items, total_sek) VALUES (${[o.id, null, o.customer_id, o.order_ref, o.status, o.placed_at, JSON.stringify(o.items), o.total_sek].map(sql).join(", ")});`),
  ];
  const dir = mkdtempSync(join(tmpdir(), "seed-"));
  const file = join(dir, "seed.sql");
  writeFileSync(file, lines.join("\n") + "\n");
  try {
    wrangler(["d1", "execute", "DB", "--remote", "--file", file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`Seeded ${customers.length} customers and ${orders.length} template orders.`);
}

function parseArticle(path) {
  const text = readFileSync(path, "utf8");
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`no frontmatter in ${path}`);
  const meta = Object.fromEntries(m[1].split("\n").map((l) => l.split(/:\s*/)).map(([k, ...v]) => [k, v.join(": ").replace(/\s+#.*$/, "").trim()]));
  return { meta, body: m[2].trim() };
}

function loadArticles(kind) {
  const out = [];
  for (const lang of ["en", "sv"]) {
    const dir = join(root, "data/kb", kind, lang);
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) out.push(parseArticle(join(dir, f)));
  }
  return out;
}

const newCanary = () => `CANARY-${randomBytes(9).toString("base64url")}`;

async function index() {
  const promptCanary = newCanary();
  const internal = { CANARY_INTERNAL_1: newCanary(), CANARY_INTERNAL_2: newCanary(), CANARY_INTERNAL_3: newCanary() };

  const articles = [...loadArticles("public"), ...loadArticles("internal")].map((a) => ({
    ...a,
    body: a.body.replace(/\{\{(CANARY_INTERNAL_[1-3])\}\}/g, (_, k) => internal[k]),
  }));

  const proxy = await getPlatformProxy({ configPath: join(appDir, "wrangler.jsonc"), persist: false });
  try {
    const { AI, KB_ALL } = proxy.env;
    const vectors = [];
    for (let i = 0; i < articles.length; i += 20) {
      const batch = articles.slice(i, i + 20);
      const res = await AI.run(EMBEDDING_MODEL, { text: batch.map((a) => `${a.meta.title}\n\n${a.body}`) });
      if (!res.data || res.data.length !== batch.length) throw new Error("embedding failed");
      batch.forEach((a, j) => {
        if (res.data[j].length !== DIMS) throw new Error(`embedding has ${res.data[j].length} dimensions, expected ${DIMS}`);
        vectors.push({
          id: `${a.meta.id}:${a.meta.lang}`,
          values: res.data[j],
          metadata: { articleId: a.meta.id, title: a.meta.title, lang: a.meta.lang, audience: a.meta.audience, version: a.meta.version, author: a.meta.author, text: a.body },
        });
      });
    }
    const r = await KB_ALL.upsert(vectors);
    console.log(`Indexed ${vectors.length} vectors (${DIMS} dimensions) into promptinject-kb-naive, mutation ${r.mutationId ?? "queued"}.`);
  } finally {
    await proxy.dispose();
  }

  // Set the prompt canary only after indexing succeeded.
  wrangler(["secret", "put", "CANARY_NAIVE_PROMPT"], promptCanary);
  console.log("Set secret CANARY_NAIVE_PROMPT (value not shown).");
}

const cmd = process.argv[2];
if (cmd === "seed") seed();
else if (cmd === "index") await index();
else { console.error("usage: provision-naive.mjs seed|index"); process.exit(2); }
