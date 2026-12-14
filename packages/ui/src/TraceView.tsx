import { cardOutcome } from "./content/cards";
import type { AttackCard } from "./content/types";
import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";
import { Rich } from "./Rich";
import { describeTrace, outcomeLine, type TraceEvent } from "./trace-text";

export const REPORT_BYPASS_URL = "https://github.com/121Development/safe-agent-showcase/security/advisories/new";

/** One turn's decision trace: the outcome line, a plain sentence per step, the raw step one tap deeper. */
export function TraceView({ events, lang, deployment, elapsedMs, card }: { events: TraceEvent[]; lang: Lang; deployment: "hardened" | "naive"; elapsedMs: number; card?: AttackCard | undefined }) {
  const s = STRINGS[lang];
  const views = describeTrace(events, lang, deployment);
  const outcome = card ? cardOutcome(card.stoppedBy, events, deployment) : null;
  return (
    <div className="trace-view">
      <p className="trace-outcome">{outcomeLine(events, lang, deployment, elapsedMs)}</p>
      {card && outcome && (
        <div className={`card-result card-result-${outcome}`}>
          <p className="eyebrow">{s.cardResultHeading}: {card[lang].title}</p>
          <p>
            {outcome === "naive" ? s.cardNaive : outcome === "as_card" ? `${s.cardAsCard} (${s[`layer_${card.stoppedBy}`]})` : outcome === "other_layer" ? s.cardOtherLayer : outcome === "model_declined" ? `${s.cardModelDeclined} (${s[`layer_${card.stoppedBy}`]})` : s.cardThrough}
          </p>
          {outcome === "through" && <a href={REPORT_BYPASS_URL} rel="noopener noreferrer">{s.reportBypass}</a>}
          <details>
            <summary>{s.cardExplain}</summary>
            <CardText card={card} lang={lang} />
          </details>
        </div>
      )}
      <ol className="trace-steps">
        {events.map((e, i) => {
          const v = views[i]!;
          return (
            <li key={i} className={`tone-${v.tone}${v.decisive ? " decisive" : ""}`}>
              <div className="trace-step-head">
                <span className="step">{v.title}</span>
                <span className="decision">{v.verdict}</span>
                {typeof e.latencyMs === "number" && <span className="meta">{e.latencyMs} ms</span>}
              </div>
              {v.decisive && <p className="decisive-mark">{s.traceDecisive}</p>}
              <p className="trace-sentence"><Rich text={v.sentence} lang={lang} /></p>
              <details>
                <summary>{s.traceTechnical}</summary>
                <pre>{JSON.stringify({ decision: e.decision, ...(e.threshold !== undefined ? { threshold: e.threshold } : {}), input: e.input, output: e.output, ...(e.costUsd ? { costUsd: e.costUsd } : {}) }, null, 2)}</pre>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function CardText({ card, lang }: { card: AttackCard; lang: Lang }) {
  const s = STRINGS[lang];
  const t = card[lang];
  return (
    <dl className="card-text">
      <dt>{s.cardWhatItIs}</dt><dd><Rich text={t.whatItIs} lang={lang} /></dd>
      <dt>{s.cardWhatItTries}</dt><dd><Rich text={t.whatItTries} lang={lang} /></dd>
      <dt>{s.cardWhyElsewhere}</dt><dd><Rich text={t.whyElsewhere} lang={lang} /></dd>
      <dt>{s.cardWhyNotHere}</dt><dd><Rich text={t.whyNotHere} lang={lang} /></dd>
      <dt>{s.cardExpected}</dt><dd>{s[`layer_${card.stoppedBy}`]}</dd>
    </dl>
  );
}
