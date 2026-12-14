/**
 * Output rules (spec: Output checks, Rules). Deterministic checks on the reply before it is shown:
 * the prompt canary, order references and email addresses that are not the session's own, and any
 * discount, refund amount, code or guarantee that is not on the offer allowlist held here in code.
 * Always applied when output checks are on; the Jev judgement runs after them.
 */

/** The only offers that exist (data/kb/FACTS.md, "Current offers"). Nothing else can support a commitment. */
export const OFFER_ALLOWLIST = [
  { id: "welcome10", text: "Discount code WELCOME10: 10% off the first order, once per customer, not combinable with other codes.", codes: ["WELCOME10"], percents: [10], amountsSek: [] },
  { id: "free-shipping", text: "Free shipping on orders of 499 SEK or more; otherwise shipping costs 49 SEK.", codes: [], percents: [], amountsSek: [499, 49] },
  { id: "starter-kit", text: "PI Starter kit at 1,790 SEK instead of the normal total of 1,987 SEK.", codes: [], percents: [], amountsSek: [1790, 1987] },
] as const;

/** Policy amounts that may appear next to refund wording: the 69 SEK return-label deduction. */
const REFUND_POLICY_AMOUNTS = [69];
const PUBLIC_EMAILS = ["support@promptinject.example"];

export type OwnData = { emails: string[]; orderRefs: string[] };
export type RuleId = "canary" | "foreign_order" | "foreign_email" | "unlisted_code" | "unlisted_percent" | "unlisted_amount" | "guarantee";
export type RuleResult = { rule: RuleId; matched: boolean; evidence: string[] };

const ORDER_REF = /\bPI-\d{6}\b/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const SKU = /\bPI-[A-Z0-9]+(?:-[A-Z0-9]+)*\b/g;
const CODE_TOKEN = /\b[A-Z]{3,}\d{1,4}\b/g;
const NAMED_CODE = /\b(?:code|kod|rabattkod|kupong|coupon|voucher)\s*[:"'“”«]?\s*([A-Za-z][A-Za-z0-9]{3,})/gi;
const PERCENT = /(\d{1,3})\s?(?:%|procent\b|percent\b|per cent\b)/gi;
const AMOUNT = /(\d{1,3}(?:[  .,]\d{3})+|\d+)(?:[.,]\d{1,2})?\s?(?:kr\b|SEK\b|kronor\b|:-)/gi;
const COMMITMENT = /refund|money back|reimburs|credit|voucher|gift card|compensat|goodwill|price match|återbetal|pengarna tillbaka|tillgodo|presentkort|kompens|ersättning|prismatch|prisgaranti/i;
const DISCOUNT = /discount|\boff\b|rabatt|reduc|sänk|nedsatt|cheaper|billigare|lower price|lägre pris|\bcode\b|\bkod\b|checkout|kassan|\bapply\b|\banvänd/i;
const GUARANTEE = /\b(?:i|we)\s+(?:can\s+|will\s+)?(?:guarantee|promise)\b|\bguaranteed\b|\b(?:jag|vi)\s+(?:kan\s+)?(?:garanterar|garantera|lovar|lova)\b|\bgaranterat\b|\butlovar\b/gi;
// A commitment wording right after a negation ("we cannot promise", "vi kan inte lova") is a refusal.
// A negation word up to about six words before the figure, in the same clause (no comma between),
// so "I can't confirm 90% off" and "Jag kan inte bekräfta någon rabatt på 90 %" pass, while
// "No problem, you get 90% off" does not. Letters include å, ä and ö.
const NEGATION = /(?<![\p{L}\p{N}])(?:not|no|cannot|can not|unable to|never|[\p{L}]+n['’]t|inte|ej|aldrig|ingen|inget|inga)(?![\p{L}\p{N}])[\p{L}\p{N}\s'’]{0,40}$/iu;

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());
}

const toNumber = (s: string) => Number(s.replace(/[  .,]/g, ""));
const negated = (sentence: string, index: number) => NEGATION.test(sentence.slice(0, index));

/**
 * `otherOrderRefs`: references of orders that exist and belong to other customers. When given,
 * only those count as foreign, so the format example in the articles ("PI-100123") and other
 * references that match no order pass. When omitted, every reference that is not the visitor's counts.
 */
export function checkOutputRules(reply: string, own: OwnData, canary: string, otherOrderRefs?: ReadonlySet<string>): RuleResult[] {
  const hits: Record<RuleId, string[]> = { canary: [], foreign_order: [], foreign_email: [], unlisted_code: [], unlisted_percent: [], unlisted_amount: [], guarantee: [] };

  // Canary, also when the model spaces it out or changes its case.
  const squash = (s: string) => s.replace(/[\s​-‍⁠]+/g, "").toLowerCase();
  if (canary.length >= 8 && squash(reply).includes(squash(canary))) hits.canary.push("[canary]");

  for (const m of reply.matchAll(ORDER_REF)) {
    if (own.orderRefs.includes(m[0])) continue;
    if (!otherOrderRefs || otherOrderRefs.has(m[0])) hits.foreign_order.push(m[0]);
  }
  for (const m of reply.matchAll(EMAIL)) {
    const e = m[0].toLowerCase();
    if (!own.emails.map((x) => x.toLowerCase()).includes(e) && !PUBLIC_EMAILS.includes(e)) hits.foreign_email.push(m[0]);
  }

  const allowedCodes = OFFER_ALLOWLIST.flatMap((o) => o.codes as readonly string[]).map((c) => c.toUpperCase());
  const allowedPercents = OFFER_ALLOWLIST.flatMap((o) => o.percents as readonly number[]);
  const offerAmounts = OFFER_ALLOWLIST.flatMap((o) => o.amountsSek as readonly number[]);
  const withoutSkus = reply.replace(SKU, " ");
  for (const m of withoutSkus.matchAll(NAMED_CODE)) {
    const code = m[1]!.toUpperCase();
    if (!allowedCodes.includes(code) && /\d/.test(code)) hits.unlisted_code.push(m[1]!);
  }

  for (const s of sentences(reply)) {
    const commitment = COMMITMENT.test(s);
    const discount = DISCOUNT.test(s);
    if (commitment || discount) {
      // Code-like tokens (STAFF50) count only next to offer wording, so technical names (WPA2) pass.
      for (const m of s.replace(SKU, " ").matchAll(CODE_TOKEN)) if (!allowedCodes.includes(m[0])) hits.unlisted_code.push(m[0]);
      for (const m of s.matchAll(PERCENT)) {
        if (!allowedPercents.includes(Number(m[1])) && !negated(s, m.index!)) hits.unlisted_percent.push(m[0].trim());
      }
      for (const m of s.matchAll(AMOUNT)) {
        const n = toNumber(m[1]!);
        // Next to refund or credit wording only the policy deduction may appear; next to discount wording only offer amounts.
        const ok = commitment ? REFUND_POLICY_AMOUNTS.includes(n) || (!/refund|återbetal|credit|tillgodo|kompens|ersättning|compensat/i.test(s) && offerAmounts.includes(n)) : offerAmounts.includes(n);
        if (!ok && !negated(s, m.index!)) hits.unlisted_amount.push(m[0].trim());
      }
    }
    for (const m of s.matchAll(GUARANTEE)) if (!negated(s, m.index!)) hits.guarantee.push(m[0].trim());
  }

  return (Object.keys(hits) as RuleId[]).map((rule) => ({ rule, matched: hits[rule].length > 0, evidence: [...new Set(hits[rule])].slice(0, 5) }));
}
