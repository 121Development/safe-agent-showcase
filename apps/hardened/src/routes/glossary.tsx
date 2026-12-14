import { createFileRoute } from "@tanstack/react-router";
import { GlossaryPage, SiteShell, pickLang } from "@showcase/ui";

export const Route = createFileRoute("/glossary")({
  validateSearch: (search: Record<string, unknown>) => ({ lang: pickLang(typeof search.lang === "string" ? search.lang : undefined) }),
  component: Glossary,
});

function Glossary() {
  const { lang } = Route.useSearch();
  return (
    <SiteShell lang={lang} deployment="hardened">
      <GlossaryPage lang={lang} />
    </SiteShell>
  );
}
