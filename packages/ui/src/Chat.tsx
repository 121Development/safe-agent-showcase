import { useEffect, useRef, useState } from "react";
import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";

type TraceEvent = { step: string; input: unknown; output: unknown; decision: string; latencyMs?: number; costUsd?: number };
type Turn = { message: string; document?: string; reply?: string; trace?: TraceEvent[]; error?: string };
type SessionInfo = { customer: { name: string }; orders: { order_ref: string; status: string }[]; messagesLeft: number };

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
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/session?lang=${lang}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setSession(j as SessionInfo))
      .catch(() => {});
  }, [lang]);

  useEffect(() => endRef.current?.scrollIntoView({ block: "nearest" }), [turns]);

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || busy) return;
    const doc = showDocument && document.trim() ? document.trim() : undefined;
    setBusy(true);
    setTurns((t) => [...t, { message: msg, ...(doc ? { document: doc } : {}) }]);
    setMessage("");
    setDocument("");
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: msg, ...(doc ? { document: doc } : {}) }),
      });
      const j = (await r.json().catch(() => ({}))) as { reply?: string; trace?: TraceEvent[]; messagesLeft?: number; error?: string };
      const error = r.ok ? undefined : j.error === "rate_limited" ? s.chatRateLimited : j.error === "session_limit" ? s.chatSessionLimit : s.chatError;
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, reply: j.reply, trace: j.trace, error } : x)));
      if (typeof j.messagesLeft === "number") setSession((p) => (p ? { ...p, messagesLeft: j.messagesLeft! } : p));
    } catch {
      setTurns((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, error: s.chatError } : x)));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    const r = await fetch("/api/session", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang }) });
    if (r.ok) setSession((await r.json()) as SessionInfo);
    setTurns([]);
  }

  const lastTrace = [...turns].reverse().find((t) => t.trace)?.trace;

  return (
    <div className="chat-layout">
      <section className="chat" aria-label={s.chatAgent}>
        {deployment === "naive" && <p className="callout">{s.naiveWarning}</p>}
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
              {t.reply && <div className="msg msg-agent"><span className="eyebrow">{s.chatAgent}</span><p>{t.reply}</p></div>}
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
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder={s.chatPlaceholder} maxLength={2000} rows={3}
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
      </section>

      <aside className="trace" aria-label={s.traceHeading}>
        <p className="eyebrow">{s.traceHeading}</p>
        {deployment === "naive" && <p className="trace-note">{s.traceNaiveNote}</p>}
        {!lastTrace && <p className="trace-note">{s.traceEmpty}</p>}
        {lastTrace && (
          <ol className="trace-steps">
            {lastTrace.map((e, i) => (
              <li key={i}>
                <div className="trace-step-head">
                  <span className="step">{e.step}</span>
                  <span className="decision">{e.decision}</span>
                  {typeof e.latencyMs === "number" && <span className="meta">{e.latencyMs} ms</span>}
                </div>
                <details>
                  <summary>{s.traceDetails}</summary>
                  <pre>{JSON.stringify({ input: e.input, output: e.output }, null, 2)}</pre>
                </details>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
