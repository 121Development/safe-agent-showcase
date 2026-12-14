import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";
import { SiteShell } from "./SiteShell";

export function Placeholder({ lang, deployment }: { lang: Lang; deployment: "hardened" | "naive" }) {
  const s = STRINGS[lang];
  return (
    <SiteShell lang={lang} deployment={deployment}>
      <section className="hero">
        <p className="eyebrow">{s.comingSoon}</p>
        <h1>{s.placeholderHeading}</h1>
        <p className="lead">{deployment === "hardened" ? s.placeholderHardened : s.placeholderNaive}</p>
      </section>
    </SiteShell>
  );
}
