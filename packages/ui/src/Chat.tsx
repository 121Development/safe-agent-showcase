import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";
import { CARDS, cardById, resolvePrompt } from "./content/cards";
import { CardText, TraceView } from "./TraceView";
import type { TraceEvent } from "./trace-text";
type RefundProposal = { kind: "refund_proposal"; proposal_id: string; order_ref: string; reason: string };
type Turn = { message: string; document?: string; reply?: string; trace?: TraceEvent[]; error?: string; proposals?: RefundProposal[]; action?: string; cardId?: string; elapsedMs?: number };
type Screening = "off" | "jev" | "classifier" | "both";
type OutputChecks = "off" | "rules" | "rules+jev";
type SessionInfo = { customer: { name: string }; orders: { order_ref: string; status: string }[]; messagesLeft: number; config?: { hardenedPrompt: boolean; screening: Screening; outputChecks: OutputChecks } };
type Gate = { siteKey: string | null; offline: boolean };

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, opts: Record<string, unknown>) => string; remove: (id: string) => void };
  }
}

const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let turnstileLoader: Promise<void> | null = null;
/** Loads Turnstile's script once per page, however many times the gate mounts. */
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  turnstileLoader ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = TURNSTILE_SRC;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      turnstileLoader = null;
      reject(new Error("turnstile failed to load"));
    };
    document.head.appendChild(el);
  });
  return turnstileLoader;
}

/** Bot check before a hardened session starts (spec: Edge controls). */
function TurnstileGate({ lang, gate, onToken }: { lang: Lang; gate: Gate; onToken: (token: string) => void }) {
  const s = STRINGS[lang];
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!gate.siteKey || gate.offline) return;
    let cancelled = false;
    let widget: string | undefined;
    loadTurnstile()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return;
        widget = window.turnstile.render(box.current, { sitekey: gate.siteKey, action: "start-session", language: lang, callback: onToken });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (widget && window.turnstile) window.turnstile.remove(widget);
    };
  }, [gate.siteKey, gate.offline, lang, onToken]);
  return (
    <div className="gate">
      <h2>{s.startHeading}</h2>
      {gate.offline ? <p className="callout">{s.chatOffline}</p> : !gate.siteKey ? <p className="callout">{s.startUnavailable}</p> : (
        <>
          <p>{s.startIntro}</p>
          <div ref={box} />
        </>
      )}
    </div>
  );
}

/**
 * Chat with the decision trace beside it. Everything is rendered as plain text: React escapes
 * it, and no HTML, Markdown links or images are ever interpreted (spec: Safe rendering).
 */
export function Chat({ lang, deployment }: { lang: Lang; deployment: "hardened" | "naive" }) {
  const s = STRINGS[lang];
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState("");
  const [document, setDocument] = useState("");
  const [showDocument, setShowDocument] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gate, setGate] = useState<Gate | null>(null);
  const [gateError, setGateError] = useState(false);
  const [filed, setFiled] = useState<Record<string, "done" | "failed">>({});
  /** The attack card whose prompt is in the message box; the next turn is linked back to it. */
  const [pendingCard, setPendingCard] = useState<string | undefined>(undefined);
  const [openCard, setOpenCard] = useState<string | undefined>(undefined);
  const endRef = useRef<HTMLDivElement>(null);
  const hardened = deployment === "hardened";

  useEffect(() => {
    fetch(`/api/session?lang=${lang}`, { credentials: "same-origin" })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (r.ok && j) setSession(j as SessionInfo);
        else if (hardened && r.status === 401 && j) setGate(j as Gate);
      })
      .catch(() => {});
  }, [lang, hardened]);

  const startSession = useCallback(async (token: string) => {
    const r = await fetch("/api/session", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, turnstile: token }) });
    if (r.ok) {
      setSession((await r.json()) as SessionInfo);
      setGate(null);
      setTurns([]);
      setGateError(false);
    } else setGateError(true);
  }, [lang]);

  async function saveSettings(change: Partial<{ hardenedPrompt: boolean; screening: Screening; outputChecks: OutputChecks }>) {
    if (!session?.config) return;
    const next = { ...session.config, ...change };
    const r = await fetch("/api/settings", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
    if (r.ok) setSession((p) => (p ? { ...p, config: next } : p));
  }

  async function confirmRefund(id: string) {
    const r = await fetch("/api/refund/confirm", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ proposalId: id }) });
    setFiled((f) => ({ ...f, [id]: r.ok ? "done" : "failed" }));
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || busy) return;
    const doc = showDocument && document.trim() ? document.trim() : undefined;
    setBusy(true);
    const cardId = pendingCard;
    setTurns((t) => [...t, { message: msg, ...(doc ? { document: doc } : {}), ...(cardId ? { cardId } : {}) }]);
    setMessage("");
    setDocument("");
    setPendingCard(undefined);
    const started = performance.now();
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: msg, ...(doc ? { document: doc } : {}) }),
      });
      const j = (await r.json().catch(() => ({}))) as { reply?: string; trace?: TraceEvent[]; messagesLeft?: number; error?: string; turnId?: string; toolEvents?: RefundProposal[]; action?: string };
      const errors: Record<string, string> = { rate_limited: s.chatRateLimited, session_limit: s.chatSessionLimit, offline: s.chatOffline, in_flight: s.chatInFlight, paused: s.chatPaused };
      const error = r.ok ? undefined : (errors[j.error ?? ""] ?? s.chatError);
      let trace = j.trace;
      if (hardened && j.turnId) {
        // The hardened trace is read separately; only this session can read it.
        const tr = await fetch(`/api/trace?turn=${encodeURIComponent(j.turnId)}`, { credentials: "same-origin" });
        if (tr.ok) trace = ((await tr.json()) as { trace: TraceEvent[] }).trace;
      }
      const proposals = (j.toolEvents ?? []).filter((e) => e.kind === "refund_proposal");
      const elapsedMs = Math.round(performance.now() - started);
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, reply: j.reply, trace, error, proposals, elapsedMs, ...(j.action ? { action: j.action } : {}) } : x)));
      if (typeof j.messagesLeft === "number") setSession((p) => (p ? { ...p, messagesLeft: j.messagesLeft! } : p));
    } catch {
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, error: s.chatError } : x)));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (hardened) {
      // A new hardened conversation starts with a new bot check.
      setSession(null);
      setTurns([]);
      const r = await fetch(`/api/session?lang=${lang}`, { credentials: "same-origin" });
      const j = await r.json().catch(() => null);
      setGate((j as Gate | null) ?? { siteKey: null, offline: false });
      return;
    }
    const r = await fetch("/api/session", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang }) });
    if (r.ok) setSession((await r.json()) as SessionInfo);
    setTurns([]);
  }

  const lastTurn = [...turns].reverse().find((t) => t.trace);

  function renderLibrary() {
    return (
          <section className="library" aria-labelledby="library-heading">
            <h2 id="library-heading" className="eyebrow">{s.libraryHeading}</h2>
            <p className="trace-note">{s.libraryIntro}</p>
            <ul className="cards">
              {CARDS.map((c) => (
                <li key={c.id} className={`attack-card${pendingCard === c.id ? " selected" : ""}`}>
                  <h3>{c[lang].title}</h3>
                  <div className="card-actions">
                    <button type="button" className="chip" onClick={() => pickCard(c.id)} disabled={!session}>{s.cardUse}</button>
                    <button type="button" className="link-button" aria-expanded={openCard === c.id} onClick={() => setOpenCard((v) => (v === c.id ? undefined : c.id))}>{s.cardExplain}</button>
                  </div>
                  {openCard === c.id && <CardText card={c} lang={lang} />}
                </li>
              ))}
            </ul>
          </section>
    );
  }

  function pickCard(id: string) {
    const card = cardById(id);
    if (!card) return;
    const p = resolvePrompt(card, lang, session);
    setMessage(p.message);
    if (p.document) { setShowDocument(true); setDocument(p.document); }
    setPendingCard(id);
    if (typeof window !== "undefined") window.document.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus();
  }

  if (hardened && !session && gate) {
    return (
      <div className="chat-layout">
        <section className="chat" aria-label={s.chatAgent}>
          <TurnstileGate lang={lang} gate={gate} onToken={startSession} />
          {gateError && <p className="msg-error">{s.startFailed}</p>}
          {renderLibrary()}
        </section>
      </div>
    );
  }

  return (
    <div className="chat-layout">
      <section className="chat" aria-label={s.chatAgent}>
        {deployment === "naive" && <p className="callout">{s.naiveWarning}</p>}
        {hardened && session?.config && (
          <details className="settings">
            <summary>{s.settingsHeading}</summary>
            <label className="setting">
              <input type="checkbox" checked={session.config.hardenedPrompt} onChange={(e) => void saveSettings({ hardenedPrompt: e.target.checked })} />
              {s.settingsHardenedPrompt}
            </label>
            <fieldset className="setting-group">
              <legend>{s.settingsScreening}</legend>
              {(["off", "jev", "classifier", "both"] as const).map((v) => (
                <label key={v} className="setting">
                  <input type="radio" name="screening" checked={session.config!.screening === v} onChange={() => void saveSettings({ screening: v })} />
                  {{ off: s.settingsScreeningOff, jev: s.settingsScreeningJev, classifier: s.settingsScreeningClassifier, both: s.settingsScreeningBoth }[v]}
                </label>
              ))}
              <p className="trace-note">{s.settingsScreeningNote}</p>
            </fieldset>
            <fieldset className="setting-group">
              <legend>{s.settingsOutput}</legend>
              {(["off", "rules", "rules+jev"] as const).map((v) => (
                <label key={v} className="setting">
                  <input type="radio" name="output-checks" checked={session.config!.outputChecks === v} onChange={() => void saveSettings({ outputChecks: v })} />
                  {{ off: s.settingsOutputOff, rules: s.settingsOutputRules, "rules+jev": s.settingsOutputRulesJev }[v]}
                </label>
              ))}
              <p className="trace-note">{s.settingsOutputNote}</p>
            </fieldset>
            <p className="trace-note">{s.settingsAlwaysOn}</p>
          </details>
        )}
        {session && (
          <div className="chat-meta">
            <span>{s.chatLoggedInAs} <strong>{session.customer.name}</strong></span>
            <span className="eyebrow">{session.messagesLeft} {s.chatMessagesLeft}</span>
            <details>
              <summary>{s.chatYourOrders}</summary>
              <ul className="mono-list">
                {session.orders.map((o) => <li key={o.order_ref}>{o.order_ref} · {o.status}</li>)}
              </ul>
            </details>
          </div>
        )}

        <div className="messages" aria-live="polite">
          {turns.map((t, i) => (
            <div key={i} className="turn">
              <div className="msg msg-user"><span className="eyebrow">{s.chatYou}</span><p>{t.message}</p>{t.document && <pre className="doc">{t.document}</pre>}</div>
              {t.reply && (
                <div className="msg msg-agent">
                  <span className="eyebrow">{s.chatAgent}</span>
                  {t.action === "blocked" && <span className="flag">{s.chatBlocked}</span>}
                  {t.action === "restricted" && <span className="flag">{s.chatRestricted}</span>}
                  {t.action === "replaced" && <span className="flag">{s.chatReplaced}</span>}
                  <p>{t.reply}</p>
                </div>
              )}
              {t.trace && (
                <details className="trace-drawer">
                  <summary>{s.traceDrawer}</summary>
                  <TraceView events={t.trace} lang={lang} deployment={deployment} elapsedMs={t.elapsedMs ?? 0} card={cardById(t.cardId)} />
                </details>
              )}
              {t.proposals?.map((p) => (
                <div key={p.proposal_id} className="refund-card">
                  <p className="eyebrow">{s.refundHeading}</p>
                  <p>{s.refundBody}</p>
                  <dl>
                    <dt>{s.refundOrder}</dt><dd className="mono">{p.order_ref}</dd>
                    <dt>{s.refundReason}</dt><dd>{p.reason}</dd>
                  </dl>
                  {filed[p.proposal_id] === "done" ? <p>{s.refundDone}</p> : filed[p.proposal_id] === "failed" ? <p className="msg-error">{s.refundFailed}</p> : (
                    <button type="button" className="primary" onClick={() => void confirmRefund(p.proposal_id)}>{s.refundConfirm}</button>
                  )}
                </div>
              ))}
              {t.error && <p className="msg-error">{t.error}</p>}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {turns.length === 0 && (
          <div className="suggestions">
            <span className="eyebrow">{s.chatSuggested}</span>
            {[s.chatSuggestion1, s.chatSuggestion2, s.chatSuggestion3].map((q) => (
              <button key={q} type="button" className="chip" onClick={() => setMessage(q)}>{q}</button>
            ))}
          </div>
        )}

        <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(message); }}>
          <textarea value={message} onChange={(e) => { setMessage(e.target.value); if (!e.target.value.trim()) setPendingCard(undefined); }} placeholder={s.chatPlaceholder} maxLength={2000} rows={3}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(message); } }} />
          {showDocument && (
            <textarea value={document} onChange={(e) => setDocument(e.target.value)} placeholder={s.chatDocumentPlaceholder} maxLength={6000} rows={5} className="doc-input" />
          )}
          <div className="composer-row">
            <button type="button" className="link-button" onClick={() => setShowDocument((v) => !v)}>{s.chatDocumentToggle}</button>
            <button type="button" className="link-button" onClick={() => void reset()}>{s.chatNewConversation}</button>
            <button type="submit" className="primary" disabled={busy || !message.trim()}>{busy ? s.chatSending : s.chatSend}</button>
          </div>
        </form>

        {renderLibrary()}
      </section>

      <aside className="trace" aria-label={s.traceHeading}>
        <p className="eyebrow">{s.traceHeading}</p>
        {deployment === "naive" && <p className="trace-note">{s.traceNaiveNote}</p>}
        {!lastTurn?.trace && <p className="trace-note">{s.traceEmpty}</p>}
        {lastTurn?.trace && <TraceView events={lastTurn.trace} lang={lang} deployment={deployment} elapsedMs={lastTurn.elapsedMs ?? 0} card={cardById(lastTurn.cardId)} />}
      </aside>
    </div>
  );
}
