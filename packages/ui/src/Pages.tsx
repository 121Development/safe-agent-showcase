import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";
import { GLOSSARY, Markdown } from "./Rich";
import { AUTHOR_URL, NAIVE_URL, REPO_URL } from "./links";

/** A content page from data/pages (how it works, privacy). */
export function ContentPage({ source, lang }: { source: string; lang: Lang }) {
  return <article className="page"><Markdown source={source} lang={lang} /></article>;
}

/** The glossary: every term, plain words first, technical detail below (spec: Writing for two levels of reader). */
export function GlossaryPage({ lang }: { lang: Lang }) {
  const s = STRINGS[lang];
  const terms = [...GLOSSARY].sort((a, b) => a[lang].term.localeCompare(b[lang].term, lang));
  return (
    <article className="page">
      <div className="prose">
        <h1>{s.glossaryHeading}</h1>
        <p>{s.glossaryIntro}</p>
      </div>
      <dl className="glossary">
        {terms.map((t) => (
          <div key={t.id} id={t.id} className="glossary-entry">
            <dt>{t[lang].term}</dt>
            <dd>
              <p>{t[lang].short}</p>
              <details>
                <summary>{s.traceTechnical}</summary>
                <p>{t[lang].detail}</p>
              </details>
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

/** The two-minute guided path (spec: Guided path). */
export function GuidedPath({ lang }: { lang: Lang }) {
  const s = STRINGS[lang];
  return (
    <section className="guide" aria-labelledby="guide-heading">
      <h2 id="guide-heading" className="eyebrow">{s.guideHeading}</h2>
      <ol>
        <li>{s.guideStep1}</li>
        <li>{s.guideStep2} <a href={`${NAIVE_URL}/?lang=${lang}`}>{s.guideOpenNaive}</a></li>
        <li>{s.guideStep3}</li>
      </ol>
    </section>
  );
}

export function About({ lang }: { lang: Lang }) {
  const s = STRINGS[lang];
  return (
    <section className="about" aria-labelledby="about-heading">
      <h2 id="about-heading" className="eyebrow">{s.aboutHeading}</h2>
      <p>{s.aboutBody}</p>
      <p className="about-links">
        <a href={AUTHOR_URL}>{s.aboutSite}</a>
        <a href={REPO_URL} rel="noopener noreferrer">{s.aboutRepo}</a>
      </p>
    </section>
  );
}
