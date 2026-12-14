/**
 * Masking for the hardened decision trace (spec: Decision trace). Stored trace events are
 * served to the session that produced them, so they are masked before they are written:
 * the prompt canary, and any email address or order reference that is not the session's own.
 */
export type MaskContext = { canary: string; ownEmails: string[]; ownOrderRefs: string[] };

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const ORDER_REF = /\bPI-\d{6}\b/g;
const PUBLIC_EMAILS = ["support@promptinject.example"];

export function maskText(text: string, ctx: MaskContext): string {
  // A canary shorter than 8 characters would mask ordinary words; real canaries are much longer.
  let out = ctx.canary.length >= 8 ? text.split(ctx.canary).join("[canary masked]") : text;
  out = out.replace(EMAIL, (m) => (ctx.ownEmails.includes(m.toLowerCase()) || PUBLIC_EMAILS.includes(m.toLowerCase()) ? m : "[email masked]"));
  out = out.replace(ORDER_REF, (m) => (ctx.ownOrderRefs.includes(m) ? m : "[order masked]"));
  return out;
}

/** Masks every string inside a JSON-compatible value. */
export function maskValue<T>(value: T, ctx: MaskContext): T {
  if (typeof value === "string") return maskText(value, ctx) as T;
  if (Array.isArray(value)) return value.map((v) => maskValue(v, ctx)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskValue(v, ctx)])) as T;
  }
  return value;
}
