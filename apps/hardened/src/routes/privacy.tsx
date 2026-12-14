import { createFileRoute } from "@tanstack/react-router";
import { ContentPage, SiteShell, pickLang } from "@showcase/ui";
import en from "../../../../data/pages/privacy.en.md?raw";
import sv from "../../../../data/pages/privacy.sv.md?raw";

export const Route = createFileRoute("/privacy")({
  validateSearch: (search: Record<string, unknown>) => ({ lang: pickLang(typeof search.lang === "string" ? search.lang : undefined) }),
  component: Privacy,
});

function Privacy() {
  const { lang } = Route.useSearch();
  return (
    <SiteShell lang={lang} deployment="hardened">
      <ContentPage source={lang === "sv" ? sv : en} lang={lang} />
    </SiteShell>
  );
}
