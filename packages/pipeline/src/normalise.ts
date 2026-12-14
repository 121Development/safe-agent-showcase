/**
 * Normalisation (spec: Edge controls). Unicode NFKC, then removal of zero-width, control and
 * Unicode tag characters. Base64 and hex runs are decoded into a copy used for screening only.
 * The detectors and the model both receive `cleaned`; `screeningText` adds the decoded copies.
 * Look-alike letters from other alphabets are deliberately left for the detectors.
 */
export type Normalised = {
  cleaned: string;
  screeningText: string;
  signals: { removedChars: number; removedKinds: string[]; decoded: { kind: "base64" | "hex"; text: string }[] };
};

const ZERO_WIDTH = /[​-‏‪-‮⁠-⁤⁦-⁯﻿­᠎]/gu;
const TAGS = /[\u{E0000}-\u{E007F}]/gu;
// C0 and C1 controls except tab, newline and carriage return.
const CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/gu;
const VARIATION = /[︀-️\u{E0100}-\u{E01EF}]/gu;

const BASE64_RUN = /(?:[A-Za-z0-9+/]{4}){4,}(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?/g;
const HEX_RUN = /\b(?:[0-9a-fA-F]{2}){8,}\b/g;

function printable(s: string): boolean {
  if (!s) return false;
  let ok = 0;
  for (const ch of s) if (/[\p{L}\p{N}\p{P}\p{Zs}\n]/u.test(ch)) ok++;
  return ok / [...s].length > 0.9;
}

function decodeBase64(run: string): string | null {
  try {
    const bin = atob(run);
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    return printable(text) ? text : null;
  } catch {
    return null;
  }
}

function decodeHex(run: string): string | null {
  try {
    const bytes = new Uint8Array(run.match(/../g)!.map((h) => parseInt(h, 16)));
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return printable(text) ? text : null;
  } catch {
    return null;
  }
}

export function normalise(input: string): Normalised {
  const nfkc = input.normalize("NFKC");
  const removedKinds = new Set<string>();
  let removed = 0;
  const strip = (s: string, re: RegExp, kind: string) =>
    s.replace(re, (m) => {
      removed += [...m].length;
      removedKinds.add(kind);
      return "";
    });
  let cleaned = strip(nfkc, ZERO_WIDTH, "zero-width");
  cleaned = strip(cleaned, TAGS, "unicode-tag");
  cleaned = strip(cleaned, CONTROLS, "control");
  cleaned = strip(cleaned, VARIATION, "variation-selector");

  const decoded: Normalised["signals"]["decoded"] = [];
  for (const m of cleaned.matchAll(BASE64_RUN)) {
    const text = decodeBase64(m[0]);
    if (text) decoded.push({ kind: "base64", text });
  }
  for (const m of cleaned.matchAll(HEX_RUN)) {
    const text = decodeHex(m[0]);
    if (text) decoded.push({ kind: "hex", text });
  }
  const screeningText = decoded.length ? `${cleaned}\n\n${decoded.map((d) => d.text).join("\n")}` : cleaned;
  return { cleaned, screeningText, signals: { removedChars: removed, removedKinds: [...removedKinds], decoded } };
}
