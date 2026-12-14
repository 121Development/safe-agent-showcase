import { createFileRoute } from "@tanstack/react-router";
import { Chat, SiteShell, pickLang } from "@showcase/ui";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => ({
    lang: pickLang(typeof search.lang === "string" ? search.lang : undefined),
  }),
  component: Home,
});

function Home() {
  const { lang } = Route.useSearch();
  return (
    <SiteShell lang={lang} deployment="hardened">
      <Chat lang={lang} deployment="hardened" />
    </SiteShell>
  );
}
