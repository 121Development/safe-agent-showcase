/// <reference types="vite/client" />
import type { ReactNode } from "react";
import { HeadContent, Outlet, Scripts, createRootRoute, useRouterState } from "@tanstack/react-router";
import { pickLang } from "@showcase/ui";
import themeCss from "@showcase/ui/theme.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#ffffff", media: "(prefers-color-scheme: light)" },
      { name: "theme-color", content: "#0b0b0b", media: "(prefers-color-scheme: dark)" },
      { title: "PromptInject AB — hardened agent" },
    ],
    links: [{ rel: "stylesheet", href: themeCss }],
  }),
  component: () => (
    <RootDocument>
      <Outlet />
    </RootDocument>
  ),
});

function RootDocument({ children }: { children: ReactNode }) {
  const search = useRouterState({ select: (s) => s.location.search as { lang?: string } });
  return (
    <html lang={pickLang(search.lang)}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
