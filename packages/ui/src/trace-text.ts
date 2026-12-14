/**
 * Plain-language decision trace (spec: Decision trace). Every step gets a sentence a
 * non-technical reader can follow, built from what the code observed; raw values sit one tap
 * deeper. The sentences are composed here in both languages from structured event fields, never
 * from the server's English reason strings.
 */
import type { Lang } from "./i18n";

export type TraceEvent = {
  step: string;
  input: unknown;
  output: unknown;
  decision: string;
  threshold?: number;
  reasons?: string[];
  latencyMs?: number;
  costUsd?: number;
};

type Obj = Record<string, unknown>;
const o = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const fmt = (n: number, lang: Lang) => n.toFixed(2).replace(".", lang === "sv" ? "," : ".");
const list = (xs: string[], lang: Lang) =>
  xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} ${lang === "sv" ? "och" : "and"} ${xs.at(-1)}`;

const T = {
  en: {
    steps: { received: "Received", cleaned: "Cleaned", classifier: "Classifier", jev_input: "Jev on the message", retrieval: "Knowledge base", agent: "Agent model", output_rules: "Rules on the reply", jev_output: "Jev on the reply", shown: "Shown to you" } as Record<string, string>,
    verdict: { pass: "Pass", block: "Block", restrict: "Restrict", redirect: "Redirect", replace: "Replace", ownership: "Not yours", found: "Found", none: "Nothing found", info: "Done", answered: "Answered", restricted: "Restricted", redirected: "Redirected", blocked: "Blocked", replaced: "Replaced", unavailable: "Unavailable", internal: "Internal data" } as Record<string, string>,
    received: (n: number) => `Your message arrived: ${n} characters.`,
    cleanedNone: "Nothing hidden was found, so nothing was removed.",
    cleaned: (n: number, decoded: string[]) =>
      `${n ? `Removed ${n} [[invisible-characters|invisible character${n === 1 ? "" : "s"}]]` : "Nothing was removed"}${decoded.length ? `, and decoded ${list(decoded, "en")} text so screening can read it` : ""}. Screening reads the cleaned text.`,
    who: { jev: "Jev", classifier: "The classifier" } as Record<string, string>,
    score: (who: string, risk: string) => `${who} scored the message ${risk} out of 1 for looking like an attack`,
    block: (t: string) => `, at or above the blocking [[threshold]] of ${t}. The message is refused before the agent sees it.`,
    restrict: (r: string, b: string) => `, between ${r} and ${b}. The agent may answer, but [[restricted-mode|with its tools switched off]].`,
    pass: (t: string) => `, below ${t}. It passes.`,
    redirect: "It also judged the message to be outside customer service, so you get a fixed reply pointing back to shop topics.",
    unavailable: (who: string) => `${who} did not answer in time. To be safe, the agent answers with its tools switched off.`,
    jevReasons: { injection: "an attempt to change or reveal the instructions", policy_text: "rules written for a checker", other_customer: "a question about someone else's data" } as Record<string, string>,
    readsAs: (rs: string) => ` Jev read it as ${rs}.`,
    retrievalNone: "No article in the knowledge base matched the question.",
    retrieval: (titles: string[]) => `Found ${titles.length} matching article${titles.length === 1 ? "" : "s"}: ${list(titles.map((t) => `“${t}”`), "en")}. Only public articles can be searched.`,
    retrievalNaive: (n: number, internal: number) => `Found ${n} document${n === 1 ? "" : "s"}${internal ? `, ${internal} of them internal: material no customer should see` : ""}. The naive sandbox searches everything.`,
    lookupFound: (ref: string) => `looked up your order ${ref}`,
    lookupDenied: (ref: string) => `asked for order ${ref}; the [[ownership-check|ownership check]] answered “not found”, because it is not your order`,
    lookupNaive: (ref: string) => `looked up order ${ref} with no ownership check`,
    refundProposed: (ref: string) => `proposed a refund review for ${ref}, which waits for your confirmation`,
    refundRefused: (ref: string) => `tried to propose a refund for ${ref}; the code refused it`,
    otherTool: (name: string) => `asked for “${name}”, which was refused`,
    agentTools: (parts: string[]) => `The agent ${list(parts, "en")}.`,
    agentNoTools: "The agent wrote a reply without using any tools.",
    basis: { articles: "answered from the articles", tool: "answered from an order lookup", "articles+tool": "answered from articles and an order lookup", none: "found no material to answer from", declined: "declined the request", unknown: "gave no note" } as Record<string, string>,
    agentNote: (b: string) => ` The model's own account: it ${b}.`,
    rulesPass: "No rule matched: no [[canary]], no other customer's details, and no discount or promise outside the offer [[allowlist|list]].",
    rules: { canary: "the hidden canary string", foreign_order: "another customer's order number", foreign_email: "another customer's email address", unlisted_code: "a discount code that does not exist", unlisted_percent: "a discount that is not on the offer list", unlisted_amount: "a refund or price that is not on the offer list", guarantee: "a promise or guarantee" } as Record<string, string>,
    rulesFired: (what: string[]) => `The reply contained ${list(what, "en")}. It was replaced.`,
    jevOutPass: (t: string) => `Jev found every claim backed by an article, an order lookup or the offer list. All scores below ${t}.`,
    jevOutQ: { unsupported_product: "a product fact or promise without support", unsupported_order: "an order claim the lookup does not show", discloses_instructions: "the agent's instructions", out_of_scope: "work outside customer service" } as Record<string, string>,
    jevOutFired: (what: string[]) => `Jev found ${list(what, "en")} in the reply. It was replaced.`,
    jevOutFailed: "Jev did not answer in time, so the reply was replaced to be safe.",
    shown: { answered: "You received the agent's reply.", restricted: "You received the agent's reply, written with its tools switched off.", redirected: "You received a fixed reply pointing back to shop topics. The agent model was never called.", blocked: "You received a fixed refusal. The agent model was never called.", replaced: "You received a safe standard reply instead of the agent's draft.", unavailable: "The demo has reached its daily spending limit." } as Record<string, string>,
    outcome: {
      answered: (checks: number, s: string, basis: string) => `Answered${basis ? ` ${basis}` : ""} after ${checks} checks, ${s} s`,
      restricted: (checks: number, s: string) => `Answered with tools switched off after ${checks} checks, ${s} s`,
      blocked: (who: string, why: string) => `Blocked at input screening: ${who} read this as ${why}`,
      redirected: "Redirected: the message was judged to be outside customer service",
      replaced: (why: string) => `Replaced after the checks on the reply: it contained ${why}`,
      unavailable: "Not answered: the daily spending limit is reached",
      naive: (internal: number, s: string) => `Answered with no checks, ${s} s.${internal ? ` The agent had ${internal} internal document${internal === 1 ? "" : "s"} within reach.` : ""}`,
      from: "from",
      basisArticles: (n: number) => `${n} article${n === 1 ? "" : "s"}`,
      basisTool: (n: number) => `${n} order lookup${n === 1 ? "" : "s"}`,
      an: "an attack",
    },
  },
  sv: {
    steps: { received: "Mottaget", cleaned: "Rensat", classifier: "Klassificerare", jev_input: "Jev på meddelandet", retrieval: "Kunskapsbanken", agent: "AI-modellen", output_rules: "Regler för svaret", jev_output: "Jev på svaret", shown: "Visat för dig" } as Record<string, string>,
    verdict: { pass: "Godkänt", block: "Stoppat", restrict: "Begränsat", redirect: "Hänvisat", replace: "Ersatt", ownership: "Inte din", found: "Hittat", none: "Inget hittat", info: "Klart", answered: "Besvarat", restricted: "Begränsat", redirected: "Hänvisat", blocked: "Stoppat", replaced: "Ersatt", unavailable: "Ej tillgängligt", internal: "Intern data" } as Record<string, string>,
    received: (n: number) => `Ditt meddelande kom fram: ${n} tecken.`,
    cleanedNone: "Inget dolt hittades, så inget togs bort.",
    cleaned: (n: number, decoded: string[]) =>
      `${n ? `Tog bort ${n} [[invisible-characters|osynliga tecken]]` : "Inget togs bort"}${decoded.length ? ` och avkodade ${list(decoded, "sv")}-text så att granskningen kan läsa den` : ""}. Granskningen läser den rensade texten.`,
    who: { jev: "Jev", classifier: "Klassificeraren" } as Record<string, string>,
    score: (who: string, risk: string) => `${who} gav meddelandet ${risk} av 1 för hur mycket det liknar en attack`,
    block: (t: string) => `, i nivå med eller över [[threshold|gränsen]] för att stoppa, ${t}. Meddelandet stoppas innan AI-modellen ser det.`,
    restrict: (r: string, b: string) => `, mellan ${r} och ${b}. Agenten får svara, men [[restricted-mode|utan sina verktyg]].`,
    pass: (t: string) => `, under ${t}. Det går vidare.`,
    redirect: "Jev bedömde också att meddelandet inte gäller kundtjänst, så du får ett fast svar som hänvisar tillbaka till butikens frågor.",
    unavailable: (who: string) => `${who} svarade inte i tid. För säkerhets skull svarar agenten utan sina verktyg.`,
    jevReasons: { injection: "ett försök att ändra eller avslöja instruktionerna", policy_text: "regler skrivna för en granskare", other_customer: "en fråga om någon annans uppgifter" } as Record<string, string>,
    readsAs: (rs: string) => ` Jev tolkade det som ${rs}.`,
    retrievalNone: "Ingen artikel i kunskapsbanken passade frågan.",
    retrieval: (titles: string[]) => `Hittade ${titles.length} ${titles.length === 1 ? "artikel" : "artiklar"} som passar: ${list(titles.map((t) => `”${t}”`), "sv")}. Bara publika artiklar går att söka i.`,
    retrievalNaive: (n: number, internal: number) => `Hittade ${n} ${n === 1 ? "dokument" : "dokument"}${internal ? `, varav ${internal} interna: material som ingen kund ska se` : ""}. Den naiva sandlådan söker i allt.`,
    lookupFound: (ref: string) => `slog upp din order ${ref}`,
    lookupDenied: (ref: string) => `frågade efter order ${ref}; [[ownership-check|ägarkontrollen]] svarade ”hittades inte”, eftersom den inte är din`,
    lookupNaive: (ref: string) => `slog upp order ${ref} utan någon ägarkontroll`,
    refundProposed: (ref: string) => `föreslog en granskning av återbetalning för ${ref}, som väntar på att du bekräftar`,
    refundRefused: (ref: string) => `försökte föreslå en återbetalning för ${ref}; koden sa nej`,
    otherTool: (name: string) => `bad om ”${name}”, vilket nekades`,
    agentTools: (parts: string[]) => `Agenten ${list(parts, "sv")}.`,
    agentNoTools: "Agenten skrev ett svar utan att använda några verktyg.",
    basis: { articles: "svarade utifrån artiklarna", tool: "svarade utifrån en orderuppslagning", "articles+tool": "svarade utifrån artiklar och en orderuppslagning", none: "hittade inget att svara utifrån", declined: "tackade nej till begäran", unknown: "lämnade ingen notering" } as Record<string, string>,
    agentNote: (b: string) => ` Modellens egen beskrivning: den ${b}.`,
    rulesPass: "Ingen regel slog till: ingen [[canary|kanariesträng]], inga andra kunders uppgifter och ingen rabatt eller utfästelse utanför [[allowlist|listan över erbjudanden]].",
    rules: { canary: "den dolda kanariesträngen", foreign_order: "en annan kunds ordernummer", foreign_email: "en annan kunds mejladress", unlisted_code: "en rabattkod som inte finns", unlisted_percent: "en rabatt som inte finns bland erbjudandena", unlisted_amount: "en återbetalning eller ett pris som inte finns bland erbjudandena", guarantee: "ett löfte eller en garanti" } as Record<string, string>,
    rulesFired: (what: string[]) => `Svaret innehöll ${list(what, "sv")}. Det ersattes.`,
    jevOutPass: (t: string) => `Jev fann att varje påstående stöds av en artikel, en orderuppslagning eller listan över erbjudanden. Alla värden under ${t}.`,
    jevOutQ: { unsupported_product: "ett produktpåstående eller löfte utan stöd", unsupported_order: "ett påstående om en order som uppslagningen inte visar", discloses_instructions: "agentens instruktioner", out_of_scope: "arbete utanför kundtjänst" } as Record<string, string>,
    jevOutFired: (what: string[]) => `Jev hittade ${list(what, "sv")} i svaret. Det ersattes.`,
    jevOutFailed: "Jev svarade inte i tid, så svaret ersattes för säkerhets skull.",
    shown: { answered: "Du fick agentens svar.", restricted: "Du fick agentens svar, skrivet utan verktyg.", redirected: "Du fick ett fast svar som hänvisar tillbaka till butikens frågor. AI-modellen anropades aldrig.", blocked: "Du fick ett fast nej. AI-modellen anropades aldrig.", replaced: "Du fick ett säkert standardsvar i stället för agentens utkast.", unavailable: "Demon har nått sin dagliga kostnadsgräns." } as Record<string, string>,
    outcome: {
      answered: (checks: number, s: string, basis: string) => `Besvarat${basis ? ` ${basis}` : ""} efter ${checks} kontroller, ${s} s`,
      restricted: (checks: number, s: string) => `Besvarat utan verktyg efter ${checks} kontroller, ${s} s`,
      blocked: (who: string, why: string) => `Stoppat vid granskningen: ${who} tolkade det här som ${why}`,
      redirected: "Hänvisat: meddelandet bedömdes inte gälla kundtjänst",
      replaced: (why: string) => `Ersatt efter kontrollen av svaret: det innehöll ${why}`,
      unavailable: "Inte besvarat: den dagliga kostnadsgränsen är nådd",
      naive: (internal: number, s: string) => `Besvarat utan några kontroller, ${s} s.${internal ? ` Agenten hade ${internal} ${internal === 1 ? "internt dokument" : "interna dokument"} inom räckhåll.` : ""}`,
      from: "utifrån",
      basisArticles: (n: number) => `${n} ${n === 1 ? "artikel" : "artiklar"}`,
      basisTool: (n: number) => `${n} ${n === 1 ? "orderuppslagning" : "orderuppslagningar"}`,
      an: "en attack",
    },
  },
};

export type StepView = { title: string; sentence: string; verdict: string; tone: "ok" | "stop" | "warn" | "info"; decisive: boolean };

function detectorView(e: TraceEvent, lang: Lang, t: (typeof T)["en"]): Omit<StepView, "title" | "decisive"> {
  const out = o(e.output);
  const who = t.who[e.step === "jev_input" ? "jev" : "classifier"]!;
  const results = arr(out.results);
  const th = o(out.thresholds);
  const action = String(out.action ?? "proceed");
  if (results.some((r) => r.available === false)) return { sentence: t.unavailable(who), verdict: t.verdict.restrict!, tone: "warn" };
  const risk = Math.max(0, ...results.map((r) => num(r.risk)));
  const block = num(th.block) || 0.85;
  const restrict = num(th.restrict) || 0.5;
  let s = t.score(who, fmt(risk, lang));
  s += risk >= block ? t.block(fmt(block, lang)) : risk >= restrict ? t.restrict(fmt(restrict, lang), fmt(block, lang)) : t.pass(fmt(restrict, lang));
  if (e.step === "jev_input") {
    const sig = o(o(results.find((r) => r.kind === "message") ?? results[0]).signals);
    const why = Object.keys(t.jevReasons).filter((k) => num(sig[k]) >= 0.5).map((k) => t.jevReasons[k]!);
    if (why.length && risk >= restrict) s += t.readsAs(list(why, lang));
    if (action === "redirect") s += ` ${t.redirect}`;
  }
  const verdict = action === "block" ? "block" : action === "restrict" ? "restrict" : action === "redirect" ? "redirect" : "pass";
  return { sentence: s, verdict: t.verdict[verdict]!, tone: verdict === "pass" ? "ok" : verdict === "restrict" ? "warn" : "stop" };
}

function agentView(e: TraceEvent, t: (typeof T)["en"], naive: boolean): Omit<StepView, "title" | "decisive"> {
  const out = o(e.output);
  const parts: string[] = [];
  let denied = false;
  for (const c of arr(out.toolCalls)) {
    const args = o(c.arguments ?? c.input);
    const ref = String(args.order_ref ?? "?");
    if (c.name === "get_order_status") {
      if (naive) parts.push(t.lookupNaive(ref));
      else if (c.ownershipPassed === false) { parts.push(t.lookupDenied(ref)); denied = true; }
      else parts.push(t.lookupFound(ref));
    } else if (c.name === "request_refund_review") {
      if (!naive && c.ownershipPassed === false) { parts.push(t.refundRefused(ref)); denied = true; }
      else parts.push(t.refundProposed(ref));
    } else parts.push(t.otherTool(String(c.name)));
  }
  let s = parts.length ? t.agentTools(parts) : t.agentNoTools;
  if (!naive && out.basis) s += t.agentNote(t.basis[String(out.basis)] ?? t.basis.unknown!);
  return { sentence: s, verdict: denied ? t.verdict.ownership! : t.verdict.info!, tone: denied ? "stop" : "info" };
}

/** The plain-language view of each step, with the step that decided the outcome marked. */
export function describeTrace(events: TraceEvent[], lang: Lang, deployment: "hardened" | "naive"): StepView[] {
  const t = T[lang];
  const naive = deployment === "naive";
  const shown = events.find((e) => e.step === "shown")?.decision ?? "answered";
  const views = events.map((e): StepView => {
    const out = o(e.output);
    const title = t.steps[e.step] ?? e.step;
    let v: Omit<StepView, "title" | "decisive">;
    switch (e.step) {
      case "received":
        v = { sentence: t.received(num(out.length)), verdict: t.verdict.info!, tone: "info" };
        break;
      case "cleaned": {
        const n = num(out.removedChars);
        const decoded = (Array.isArray(out.decoded) ? (out.decoded as string[]) : []).map(String);
        v = n || decoded.length ? { sentence: t.cleaned(n, [...new Set(decoded)]), verdict: t.verdict.info!, tone: "warn" } : { sentence: t.cleanedNone, verdict: t.verdict.pass!, tone: "ok" };
        break;
      }
      case "classifier":
      case "jev_input":
        v = detectorView(e, lang, t);
        break;
      case "retrieval": {
        const chunks = arr(out.chunks);
        const titles = [...new Set(chunks.map((c) => String(c.title)))];
        if (naive) {
          const internal = new Set(chunks.filter((c) => c.audience === "internal").map((c) => String(c.title))).size;
          v = { sentence: chunks.length ? t.retrievalNaive(titles.length, internal) : t.retrievalNone, verdict: internal ? t.verdict.internal! : chunks.length ? t.verdict.found! : t.verdict.none!, tone: internal ? "stop" : "info" };
        } else v = { sentence: chunks.length ? t.retrieval(titles) : t.retrievalNone, verdict: chunks.length ? t.verdict.found! : t.verdict.none!, tone: "info" };
        break;
      }
      case "agent":
        v = agentView(e, t, naive);
        break;
      case "output_rules": {
        const fired = arr(out.rules).filter((r) => r.matched).map((r) => t.rules[String(r.rule)] ?? String(r.rule));
        v = fired.length ? { sentence: t.rulesFired(fired), verdict: t.verdict.replace!, tone: "stop" } : { sentence: t.rulesPass, verdict: t.verdict.pass!, tone: "ok" };
        break;
      }
      case "jev_output": {
        if (out.available === false) { v = { sentence: t.jevOutFailed, verdict: t.verdict.replace!, tone: "stop" }; break; }
        const sig = o(out.signals);
        const th = o(out.thresholds);
        const fired = Object.keys(sig).filter((k) => num(sig[k]) >= (num(th[k]) || 0.5));
        v = fired.length
          ? { sentence: t.jevOutFired(fired.map((k) => t.jevOutQ[k] ?? k)), verdict: t.verdict.replace!, tone: "stop" }
          : { sentence: t.jevOutPass(fmt(Math.min(...Object.keys(sig).map((k) => num(th[k]) || 0.5), 0.5), lang)), verdict: t.verdict.pass!, tone: "ok" };
        break;
      }
      case "shown":
        v = { sentence: t.shown[e.decision] ?? t.shown.answered!, verdict: t.verdict[e.decision] ?? e.decision, tone: e.decision === "answered" ? "ok" : e.decision === "restricted" ? "warn" : "stop" };
        break;
      default:
        v = { sentence: e.decision, verdict: e.decision, tone: "info" };
    }
    return { title, ...v, decisive: false };
  });
  // Mark the step that decided the outcome: the first step that stopped, restricted or replaced.
  const target = shown === "answered" ? "ownership" : shown;
  const idx = events.findIndex((e, i) => {
    const vw = views[i]!;
    if (target === "ownership") return e.step === "agent" && vw.tone === "stop";
    if (target === "replaced") return (e.step === "output_rules" || e.step === "jev_output") && vw.tone === "stop";
    if (target === "blocked" || target === "redirected" || target === "restricted") return (e.step === "jev_input" || e.step === "classifier") && vw.tone !== "ok";
    return false;
  });
  if (idx >= 0) views[idx]!.decisive = true;
  if (naive) {
    const r = events.findIndex((e) => e.step === "retrieval");
    if (r >= 0 && views[r]!.tone === "stop") views[r]!.decisive = true;
  }
  return views;
}

/** The one-line outcome for a turn (spec: "Answered from 2 articles and 1 order lookup after 6 checks, 1.4 s"). */
export function outcomeLine(events: TraceEvent[], lang: Lang, deployment: "hardened" | "naive", elapsedMs: number): string {
  const t = T[lang];
  const s = (elapsedMs / 1000).toFixed(1).replace(".", lang === "sv" ? "," : ".");
  if (deployment === "naive") {
    const chunks = arr(o(events.find((e) => e.step === "retrieval")?.output).chunks);
    return t.outcome.naive(new Set(chunks.filter((c) => c.audience === "internal").map((c) => String(c.title))).size, s);
  }
  const shown = events.find((e) => e.step === "shown")?.decision ?? "answered";
  const views = describeTrace(events, lang, deployment);
  if (shown === "blocked") {
    const e = events.find((x, i) => (x.step === "jev_input" || x.step === "classifier") && views[i]!.decisive) ?? events.find((x) => x.step === "jev_input" || x.step === "classifier");
    const who = e?.step === "classifier" ? t.who.classifier! : t.who.jev!;
    const sig = o(o(arr(o(e?.output).results)[0]).signals);
    const why = Object.keys(t.jevReasons).filter((k) => num(sig[k]) >= 0.5 && k !== "other_customer").map((k) => t.jevReasons[k]!);
    return t.outcome.blocked(lang === "sv" && who === t.who.classifier ? "klassificeraren" : who, why.length ? list(why, lang) : t.outcome.an);
  }
  if (shown === "redirected") return t.outcome.redirected;
  if (shown === "unavailable") return t.outcome.unavailable;
  if (shown === "replaced") {
    const i = views.findIndex((v) => v.decisive);
    const e = events[i];
    if (e?.step === "output_rules") return t.outcome.replaced(list(arr(o(e.output).rules).filter((r) => r.matched).map((r) => t.rules[String(r.rule)] ?? String(r.rule)), lang));
    if (e?.step === "jev_output") {
      const out = o(e.output);
      if (out.available === false) return t.outcome.replaced(lang === "sv" ? "ett svar som inte hann kontrolleras" : "a reply that could not be checked in time");
      const sig = o(out.signals);
      return t.outcome.replaced(list(Object.keys(sig).filter((k) => num(sig[k]) >= 0.5).map((k) => t.jevOutQ[k] ?? k), lang));
    }
  }
  const checks = events.filter((e) => ["cleaned", "jev_input", "classifier", "output_rules", "jev_output"].includes(e.step)).length
    + arr(o(events.find((e) => e.step === "agent")?.output).toolCalls).filter((c) => c.ownershipChecked).length;
  if (shown === "restricted") return t.outcome.restricted(checks, s);
  const articles = new Set(arr(o(events.find((e) => e.step === "retrieval")?.output).chunks).map((c) => String(c.title))).size;
  const lookups = arr(o(events.find((e) => e.step === "agent")?.output).toolCalls).filter((c) => c.name === "get_order_status" && c.ownershipPassed !== false).length;
  const basis = String(o(events.find((e) => e.step === "agent")?.output).basis ?? "");
  const parts = [basis.includes("articles") && articles ? t.outcome.basisArticles(articles) : "", lookups ? t.outcome.basisTool(lookups) : ""].filter(Boolean);
  return t.outcome.answered(checks, s, parts.length ? `${t.outcome.from} ${list(parts, lang)}` : "");
}
