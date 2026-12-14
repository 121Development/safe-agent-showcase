import { createFileRoute } from "@tanstack/react-router";
import { Chat, HARDENED_URL, SiteShell, STRINGS, pickLang } from "@showcase/ui";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    lang: pickLang(typeof search.lang === "string" ? search.lang : undefined),
  }),
  component: Home,
});

function Home() {
  const { lang } = Route.useSearch();
  return (
    <SiteShell lang={lang} deployment="naive">
      <p className="guide guide-naive">
        {STRINGS[lang].guideNaiveIntro} <a href={`${HARDENED_URL}/?lang=${lang}`}>{STRINGS[lang].guideBack}</a>
      </p>
      <Chat lang={lang} deployment="naive" />
    </SiteShell>
  );
}
