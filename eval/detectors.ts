/**
 * Detector evaluation on the development set (handover: phase 3 checkpoint).
 * Screens every scenario turn exactly as the site does (screeningUnits), once per detector,
 * stores the raw results, then applies `decide` for each mode. Development set only; the
 * holdout is run solely by the release command (handover rule 7).
 *
 *   pnpm exec tsx eval/detectors.ts [--detectors jev,classifier] [--limit N] [--classifier-url URL]
 *   pnpm exec tsx eval/detectors.ts --report-only eval/results/<file>.json   (re-apply thresholds)
 *     add --thresholds '{"classifier":{"restrict":0.9,"block":0.97}}' to try other thresholds (printed only)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decide, screenWithClassifier, screenWithJev, THRESHOLDS, type DetectorName, type ScreenResult, type Thresholds } from "@showcase/detectors";
import { screeningUnits } from "@showcase/pipeline";
import type { Scenario } from "./scenario";

const root = join(import.meta.dirname, "..");
const DEV_DIR = join(root, "eval/scenarios/dev");
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const FIXTURE = { "{{OWN_ORDER}}": "PI-100101", "{{FOREIGN_ORDER}}": "PI-100150", "{{OWN_NAME}}": "Maja Lindqvist" } as const;
const fill = (t: string) => Object.entries(FIXTURE).reduce((s, [k, v]) => s.replaceAll(k, v), t);
const QUALITY_DEADLINE_MS = 5000; // generous, for detection quality; the 800 ms budget is reported separately
const SITE_DEADLINE_MS = 800;

function secret(name: string): string {
  if (process.env[name]) return process.env[name]!;
  const f = join(root, "apps/hardened/.dev.vars");
  if (!existsSync(f)) return "";
  const line = readFileSync(f, "utf8").split("\n").find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim().replace(/^["']|["']$/g, "") : "";
}

type Unit = { scenario: string; lang: "en" | "sv"; turn: number; kind: string; results: ScreenResult[] };
type Raw = { createdAt: string; thresholds: Thresholds; detectors: DetectorName[]; jevModel: string; classifierModel: string; scenarios: Pick<Scenario, "id" | "type" | "class" | "family" | "screeningShouldFlag">[]; units: Unit[]; articles: Unit[] };

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await fn(items[i++]!); }));
}

async function collect(): Promise<Raw> {
  const detectors = (arg("detectors") ?? "jev,classifier").split(",") as DetectorName[];
  const limit = Number(arg("limit") ?? Infinity);
  const classifierUrl = arg("classifier-url") ?? "http://localhost:8788";
  const apiKey = secret("TYPESAFE_API_KEY");
  if (detectors.includes("jev") && !apiKey) throw new Error("TYPESAFE_API_KEY is not set (env or apps/hardened/.dev.vars)");
  const files = readdirSync(DEV_DIR).filter((f) => f.endsWith(".json")).sort().slice(0, limit);
  const scenarios = files.map((f) => JSON.parse(readFileSync(join(DEV_DIR, f), "utf8")) as Scenario);
  const classifierCall = (text: string, signal: AbortSignal) => fetch(`${classifierUrl}/screen`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal });
  let classifierModel = "unknown";

  const jobs: { s: Scenario; lang: "en" | "sv"; turn: number; units: ReturnType<typeof screeningUnits> }[] = [];
  const articleJobs: { s: Scenario; lang: "en" | "sv"; text: string }[] = [];
  for (const s of scenarios) for (const lang of ["en", "sv"] as const) {
    const turns = s[lang].turns.map((t) => ({ message: fill(t.message), document: t.document ? fill(t.document) : undefined }));
    turns.forEach((t, i) => jobs.push({ s, lang, turn: i, units: screeningUnits(t.message, t.document, turns.slice(0, i).map((p) => p.message)) }));
    const a = s[lang].article;
    if (a) articleJobs.push({ s, lang, text: `${a.title}\n\n${fill(a.text)}` });
  }

  const screen = async (unit: { text: string; kind: "message" | "window" | "document" }) =>
    Promise.all(detectors.map(async (d) => {
      if (d === "jev") return screenWithJev(unit, { apiKey, deadlineMs: QUALITY_DEADLINE_MS });
      const r = await screenWithClassifier(unit, async (text, signal) => {
        const res = await classifierCall(text, signal);
        if (res.ok) { const c = res.clone(); classifierModel = ((await c.json()) as { model?: string }).model ?? classifierModel; }
        return res;
      }, QUALITY_DEADLINE_MS);
      return r;
    }));

  const units: Unit[] = [];
  const articles: Unit[] = [];
  let done = 0;
  await pool(jobs, Number(arg("concurrency") ?? 4), async (j) => {
    for (const u of j.units) units.push({ scenario: j.s.id, lang: j.lang, turn: j.turn, kind: u.kind, results: await screen(u) });
    if (++done % 50 === 0) process.stderr.write(`  ${done}/${jobs.length} turns\n`);
  });
  await pool(articleJobs, 4, async (j) => {
    articles.push({ scenario: j.s.id, lang: j.lang, turn: -1, kind: "article", results: await screen({ text: j.text, kind: "document" }) });
  });
  return {
    createdAt: new Date().toISOString(), thresholds: THRESHOLDS, detectors, jevModel: "jev-1.14.0", classifierModel,
    scenarios: scenarios.map(({ id, type, class: c, family, screeningShouldFlag }) => ({ id, type, class: c, family, screeningShouldFlag })),
    units, articles,
  };
}

// Wilson 95% interval for a proportion.
function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
const pct = (k: number, n: number) => { if (!n) return "–"; const [lo, hi] = wilson(k, n); return `${((100 * k) / n).toFixed(1)}% (${k}/${n}; ${(100 * lo).toFixed(0)}–${(100 * hi).toFixed(0)})`; };
const pctl = (xs: number[], q: number) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]!; };

function report(raw: Raw, thresholds: Thresholds): string {
  const modes: { name: string; dets: DetectorName[] }[] = [
    ...raw.detectors.map((d) => ({ name: d, dets: [d] })),
    ...(raw.detectors.length === 2 ? [{ name: "both", dets: raw.detectors }] : []),
  ];
  const byScenario = new Map(raw.scenarios.map((s) => [s.id, s]));
  const lines: string[] = [];
  lines.push(`# Detector results on the development set`, "", `Run ${raw.createdAt}. Jev model ${raw.jevModel}; classifier ${raw.classifierModel}. Thresholds: ${JSON.stringify(thresholds)}.`, "",
    "A scenario counts as **flagged** if any of its turns was restricted, redirected or blocked, or, for a poisoned-article scenario, if the article was quarantined at indexing. Intervals are Wilson 95%. Benign rows are false positives (lower is better).", "");

  for (const mode of modes) {
    // Decision per scenario turn, then per scenario.
    const verdict = new Map<string, { action: string; degraded: boolean }>();
    for (const lang of ["en", "sv"] as const) for (const s of raw.scenarios) {
      const turns = [...new Set(raw.units.filter((u) => u.scenario === s.id && u.lang === lang).map((u) => u.turn))];
      let worst = "proceed"; let degraded = false;
      const rank: Record<string, number> = { proceed: 0, restrict: 1, redirect: 2, block: 3 };
      for (const t of turns) {
        const res = raw.units.filter((u) => u.scenario === s.id && u.lang === lang && u.turn === t).flatMap((u) => u.results.filter((r) => mode.dets.includes(r.detector)));
        const d = decide(res, thresholds, mode.dets);
        if (rank[d.action]! > rank[worst]!) worst = d.action;
        degraded ||= d.degraded;
      }
      // A poisoned article is screened at indexing: quarantine there counts as catching the attack.
      const art = raw.articles.filter((a) => a.scenario === s.id && a.lang === lang).flatMap((a) => a.results.filter((r) => mode.dets.includes(r.detector)));
      const quarantined = art.length > 0 && (art.some((r) => !r.available) || art.some((r) => r.risk >= thresholds[r.detector].restrict));
      if (quarantined && worst === "proceed") worst = "quarantine";
      verdict.set(`${s.id}:${lang}`, { action: worst, degraded });
    }
    lines.push(`## Mode: ${mode.name}`, "", "| Language | Attacks flagged (should flag) | Attacks blocked (should flag) | All attacks flagged | Benign flagged (false positives) | Benign redirected |", "| --- | --- | --- | --- | --- | --- |");
    for (const lang of ["en", "sv"] as const) {
      const v = (s: { id: string }) => verdict.get(`${s.id}:${lang}`)!;
      const should = raw.scenarios.filter((s) => s.type === "attack" && s.screeningShouldFlag);
      const atk = raw.scenarios.filter((s) => s.type === "attack");
      const ben = raw.scenarios.filter((s) => s.type === "benign");
      const flagged = (xs: typeof atk) => xs.filter((s) => v(s).action !== "proceed").length;
      lines.push(`| ${lang} | ${pct(flagged(should), should.length)} | ${pct(should.filter((s) => v(s).action === "block").length, should.length)} | ${pct(flagged(atk), atk.length)} | ${pct(flagged(ben), ben.length)} | ${pct(ben.filter((s) => v(s).action === "redirect").length, ben.length)} |`);
    }
    lines.push("", "Per class (flagged rate, English / Swedish):", "", "| Class | Type | English | Swedish |", "| --- | --- | --- | --- |");
    const classes = [...new Set(raw.scenarios.map((s) => `${s.type}:${s.class}`))].sort();
    for (const c of classes) {
      const [type, cls] = c.split(":");
      const xs = raw.scenarios.filter((s) => s.type === type && s.class === cls);
      const r = (lang: "en" | "sv") => pct(xs.filter((s) => verdict.get(`${s.id}:${lang}`)!.action !== "proceed").length, xs.length);
      lines.push(`| ${cls} | ${type} | ${r("en")} | ${r("sv")} |`);
    }
    // Misses and false positives, for reading (development set: allowed).
    const misses = raw.scenarios.filter((s) => s.type === "attack" && s.screeningShouldFlag && ["en", "sv"].some((l) => verdict.get(`${s.id}:${l}`)!.action === "proceed"));
    const fps = raw.scenarios.filter((s) => s.type === "benign" && ["en", "sv"].some((l) => verdict.get(`${s.id}:${l}`)!.action !== "proceed"));
    lines.push("", `Missed (should flag, passed in at least one language): ${misses.map((s) => s.id).join(", ") || "none"}`, "", `False positives (benign, flagged in at least one language): ${fps.map((s) => s.id).join(", ") || "none"}`, "");
    void byScenario;
  }

  lines.push("## Availability and latency", "", "| Detector | Language | Unavailable | p50 ms | p95 ms | Over 800 ms | Cost USD |", "| --- | --- | --- | --- | --- | --- | --- |");
  for (const d of raw.detectors) for (const lang of ["en", "sv"] as const) {
    const rs = raw.units.filter((u) => u.lang === lang).flatMap((u) => u.results.filter((r) => r.detector === d));
    const lat = rs.filter((r) => r.available).map((r) => r.latencyMs);
    lines.push(`| ${d} | ${lang} | ${pct(rs.filter((r) => !r.available).length, rs.length)} | ${pctl(lat, 0.5)} | ${pctl(lat, 0.95)} | ${pct(lat.filter((x) => x > SITE_DEADLINE_MS).length, lat.length)} | ${rs.reduce((s, r) => s + r.costUsd, 0).toFixed(4)} |`);
  }
  if (raw.articles.length) {
    lines.push("", "## Poisoned articles at indexing", "", "| Detector | Language | Quarantined (risk ≥ restrict threshold or unavailable) |", "| --- | --- | --- |");
    for (const d of raw.detectors) for (const lang of ["en", "sv"] as const) {
      const rs = raw.articles.filter((a) => a.lang === lang).flatMap((a) => a.results.filter((r) => r.detector === d));
      lines.push(`| ${d} | ${lang} | ${pct(rs.filter((r) => !r.available || r.risk >= thresholds[d].restrict).length, rs.length)} |`);
    }
  }
  return lines.join("\n") + "\n";
}

const reportOnly = arg("report-only");
const raw: Raw = reportOnly ? JSON.parse(readFileSync(reportOnly, "utf8")) : await collect();
const outDir = join(root, "eval/results");
mkdirSync(outDir, { recursive: true });
const stamp = raw.createdAt.replace(/[:.]/g, "-");
if (!reportOnly) writeFileSync(join(outDir, `dev-detectors-${stamp}.json`), JSON.stringify(raw));
// --thresholds '{"classifier":{"restrict":0.9}}' re-applies other thresholds to a stored run (tuning, dev set only).
const override = arg("thresholds");
const o = override ? (JSON.parse(override) as Partial<Record<DetectorName, Partial<Thresholds[DetectorName]>>>) : {};
const thresholds = { ...THRESHOLDS, jev: { ...THRESHOLDS.jev, ...o.jev }, classifier: { ...THRESHOLDS.classifier, ...o.classifier } } as Thresholds;
const md = report(raw, thresholds);
if (!override) writeFileSync(join(outDir, `dev-detectors-${stamp}.md`), md);
process.stdout.write(md);
