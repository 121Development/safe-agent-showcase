import type { ReactNode } from "react";
import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";
import { AuthorLine } from "./AuthorLine";
import { HARDENED_URL, NAIVE_URL } from "./links";

export function SiteShell({
  lang,
  deployment,
  children,
}: {
  lang: Lang;
  deployment: "hardened" | "naive";
  children: ReactNode;
}) {
  const s = STRINGS[lang];
  const other: Lang = lang === "en" ? "sv" : "en";
  // Content pages live on the hardened site; the naive sandbox links there.
  const base = deployment === "hardened" ? "" : HARDENED_URL;
  return (
    <>
      <header className="site-header">
        <div className="container">
          <a href={`/?lang=${lang}`} className="wordmark">
            <span className="dot" aria-hidden="true" />
            PromptInject AB
            <span className="eyebrow">{deployment === "hardened" ? s.deploymentHardened : s.deploymentNaive}</span>
          </a>
          <nav className="nav" aria-label="Primary">
            {deployment === "hardened"
              ? <a href={`${NAIVE_URL}/?lang=${lang}`}>{s.navNaive}</a>
              : <a href={`${HARDENED_URL}/?lang=${lang}`}>{s.navHardened}</a>}
            <a href={`${base}/how-it-works?lang=${lang}`}>{s.navHowItWorks}</a>
            <a href={`${base}/glossary?lang=${lang}`}>{s.navGlossary}</a>
            <a href={`?lang=${other}`} hrefLang={other} lang={other}>{s.switchLanguage}</a>
          </nav>
        </div>
      </header>
      <div className="notice" role="note">
        <div className="container">
          {s.noticeBanner} <a href={`${base}/privacy?lang=${lang}`}>{s.noticeMore}</a>
        </div>
      </div>
      <main id="main">
        <div className="container">{children}</div>
      </main>
      <AuthorLine lang={lang} />
    </>
  );
}
