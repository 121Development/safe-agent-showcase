import type { ReactNode } from "react";
import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";
import { AuthorLine } from "./AuthorLine";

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
            <a href={`?lang=${other}`} hrefLang={other} lang={other}>{s.switchLanguage}</a>
          </nav>
        </div>
      </header>
      <div className="notice" role="note">
        <div className="container">{s.fictionalNotice}</div>
      </div>
      <main id="main">
        <div className="container">{children}</div>
      </main>
      <AuthorLine lang={lang} />
    </>
  );
}
