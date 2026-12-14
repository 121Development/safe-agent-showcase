# Decisions log

Records each deviation from `docs/SPEC.md`, each documentation version verified,
and each assumed value changed. Newest first within each section.

## Documentation verified

| Date | Component | Source | What was confirmed |
| --- | --- | --- | --- |
| 2026-12-14 | TanStack Start on Workers | [Cloudflare framework guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/tanstack-start/) (modified 2026-11-05), [TanStack hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) (undated) | `cloudflare({ viteEnvironment: { name: "ssr" } })` before `tanstackStart()` and `react()`; `main` = `@tanstack/react-start/server-entry` or a custom entry that re-exports Durable Objects; bindings via `import { env } from "cloudflare:workers"`; server routes via `createFileRoute(...)({ server: { handlers } })`. |
| 2026-12-14 | Workers AI embedding model | `wrangler ai models list` (catalogue, 2026-12-14) | `@cf/baai/bge-m3` is the catalogue's multilingual embedding model (100+ languages incl. Swedish per its model card). The catalogue does not state dimensions; 1024 taken from the model card. To be confirmed by the first embedding call in phase 1. See D-004. |
| 2026-12-14 | `@cloudflare/vite-plugin` 2.x | Build error from 2.0.3 | 2.x (released 2026-12-08) no longer reads `wrangler.jsonc` and needs a new `cloudflare.config.ts`. The guide above does not cover this yet. See D-002. |

## Deviations and implementation choices

### D-005 · Visual design follows 121eliasson.com (2026-12-14, from Erik)
Same tokens as 121eliasson.com, in light and dark: `--bg #fff/#0b0b0b`, `--fg #0a0a0a/#ececec`, accent `#c2410c/#fb8a4c`, hairline `--line`, `--wash` bands. Fonts: Familjen Grotesk (body), Literata (headings, regular weight), Fragment Mono (code). The fonts are self-hosted from `@fontsource` packages, so no third-party font request (spec: Data flow). Dark mode follows the visitor's system setting. Erik's logo is not reused: the site is PromptInject AB's, and 121eliasson.com appears only in the author line. Theme in `packages/ui/src/theme.css`.

### D-004 · Embedding model and Vectorize indexes (2026-12-14)
Embedding model `@cf/baai/bge-m3`, 1024 dimensions, cosine metric. Both Vectorize indexes have string metadata indexes on `audience` and `lang`, created before any vector is inserted, so the server-side `audience = public` filter works. If phase 1 shows the dimension is wrong, the indexes are recreated (they are empty).

### D-003 · Two migration folders (2026-12-14)
The spec lists one `migrations/` folder. The naive sandbox has its own database (spec: Isolation), so the schema lives in `migrations/hardened/` and `migrations/naive/`.

### D-002 · Cloudflare Vite plugin pinned to 1.x (2026-12-14)
Pinned `@cloudflare/vite-plugin` to `^1.72.2`. The 2.x line is six days old, changes the configuration format and has no migration notes in the deployment guide we checked. Revisit when the guides cover 2.x.

### D-001 · Supply-chain rule: 72-hour minimum release age (2026-12-14, from Erik)
`pnpm-workspace.yaml` sets `minimumReleaseAge: 4320`, so pnpm refuses any package version released less than 72 hours earlier. pnpm is the only package manager. On 2026-12-14 all 296 locked packages were checked against the npm registry, and none was too new. Effects: `vite` 8.4.2 instead of 8.4.3, `@cloudflare/workers-types` 5.20261209.1, `typescript` kept on 5.9.3 (7.x not adopted).

## Schema choices not fixed by the spec

- Mock orders: template rows have `session_id NULL`; each session gets copies of its customer's orders. Order refs are unique among templates and within a session.
- `review_items`: one per order (`UNIQUE order_id`), reason capped at 500 characters, and a trigger capping 3 per session as a backstop to the code cap. **Assumed value: 3 per session, 500 characters.**
- `turns.visitor_text` capped at 2,000 characters by a CHECK constraint as a backstop to the edge cap.
- `sessions` stores only a SHA-256 hash of the session token.

## Cloudflare resources (created 2026-12-14)

| Resource | Name | Used by |
| --- | --- | --- |
| D1 (location hint weur) | `promptinject-hardened` | hardened, migration 0001 applied |
| D1 (location hint weur) | `promptinject-naive` | naive, migration 0001 applied |
| KV | `promptinject-kill-switch` | hardened (`KILL_SWITCH`) |
| Vectorize, 1024 dims, cosine | `promptinject-kb-public` | hardened (`KB_PUBLIC`) |
| Vectorize, 1024 dims, cosine | `promptinject-kb-naive` | naive (`KB_ALL`) |

The Durable Object and the classifier container are created on first deploy. D1 location `weur` is a latency choice, not a residency claim (spec: Data flow).

## Deployments

| Date | Worker | Address | Version |
| --- | --- | --- | --- |
| 2026-12-14 | `promptinject-hardened` | https://inject.121eliasson.com (custom domain; workers.dev off) | a4e2bf15 |
| 2026-12-14 | `promptinject-naive` | https://promptinject-naive.121eliasson.workers.dev (temporary) | 4212c13d |

The two hostnames are on different registrable domains, so no cookie can be shared between them.

## Placeholders waiting for Erik

- The naive sandbox runs on `workers.dev` until its hostname is chosen.
