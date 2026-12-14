import { createFileRoute } from "@tanstack/react-router";
import { ContentPage, SiteShell, pickLang } from "@showcase/ui";
import en from "../../../../data/pages/how-it-works.en.md?raw";
import sv from "../../../../data/pages/how-it-works.sv.md?raw";

export const Route = createFileRoute("/how-it-works")({
  validateSearch: (search: Record<string, unknown>) => ({ lang: pickLang(typeof search.lang === "string" ? search.lang : undefined) }),
  component: HowItWorks,
});

function HowItWorks() {
  const { lang } = Route.useSearch();
  return (
    <SiteShell lang={lang} deployment="hardened">
      <ContentPage source={lang === "sv" ? sv : en} lang={lang} />
    </SiteShell>
  );
}
