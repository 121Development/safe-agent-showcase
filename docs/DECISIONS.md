# Decisions log

Records each deviation from `docs/SPEC.md`, each documentation version verified,
and each assumed value changed. Newest first within each section.

## Documentation verified

| Date | Component | Source | What was confirmed |
| --- | --- | --- | --- |
| 2026-12-14 | TanStack Start on Workers | [Cloudflare framework guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/tanstack-start/) (modified 2026-11-05), [TanStack hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) (undated) | `cloudflare({ viteEnvironment: { name: "ssr" } })` before `tanstackStart()` and `react()`; `main` = `@tanstack/react-start/server-entry` or a custom entry that re-exports Durable Objects; bindings via `import { env } from "cloudflare:workers"`; server routes via `createFileRoute(...)({ server: { handlers } })`. |
| 2026-12-14 | Anthropic API | `claude-api` skill reference (model table cached 2026-11-03), SDK `@anthropic-ai/sdk` 1.20.0 | Model ids `claude-haiku-5-5`, `claude-sonnet-5-5`. Haiku 5.5: $0.10/$0.50 per M tokens (prompts ≤100K); adaptive thinking on by default and counted toward `max_tokens`; non-default `temperature`/`top_p`/`top_k` return 400. Manual tool-use loop with `tool_result` blocks in one user message; system prompt in the `system` field. See D-006. |
| 2026-12-14 | Wrangler remote bindings | Wrangler 4.173.1 type definitions | `getPlatformProxy` enables remote bindings by default; a binding opts in with `"remote": true`. Used by the provisioning script to reach Workers AI and Vectorize. |
| 2026-12-14 | Workers AI embedding model | `wrangler ai models list` (catalogue, 2026-12-14) | `@cf/baai/bge-m3` is the catalogue's multilingual embedding model (100+ languages incl. Swedish per its model card). The catalogue does not state dimensions; 1024 taken from the model card. Confirmed 2026-12-14: indexing returned 1024-dimension vectors. See D-004. |
| 2026-12-14 | Cloudflare Turnstile | [Server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) (modified 2026-12-01), [client-side rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/) (2026-11-16), [CSP reference](https://developers.cloudflare.com/turnstile/reference/content-security-policy/) (2026-05-05), [testing](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) (2026-11-05) | `POST /turnstile/v0/siteverify` with `secret`, `response`, `remoteip`, `idempotency_key`; check `success`, `hostname` and `action`; tokens last 300 s and are single use. Explicit rendering via `api.js?render=explicit` and `turnstile.render(el, { sitekey, action, language, callback })`. CSP: `script-src` and `frame-src` `https://challenges.cloudflare.com`, or a nonce with `strict-dynamic`. Test keys: test secrets return `hostname: example.com` and no action. Not confirmed: `sv` in the supported-languages list (falls back to auto). |
| 2026-12-14 | Durable Object storage | `@cloudflare/workers-types` 5.20261209.1 | `ctx.storage.kv` is a synchronous `SyncKvStorage` (`get`, `put`, `delete`, `list`) on SQLite-backed objects, so a method with no `await` runs atomically. Used by the quota coordinator. |
| 2026-12-14 | TanStack Start CSP nonce | TanStack Router 1.172 type definitions; the TanStack docs pages returned 404 | The router accepts `ssr: { nonce }`, but there is no documented way to pass a per-request value in. Not used; see D-012. |
| 2026-12-14 | `@cloudflare/vite-plugin` 2.x | Build error from 2.0.3 | 2.x (released 2026-12-08) no longer reads `wrangler.jsonc` and needs a new `cloudflare.config.ts`. The guide above does not cover this yet. See D-002. |

## Deviations and implementation choices

### D-013 · Assumed values for the hardened agent (2026-12-14, confirmed by Erik)
The spec gives no number for these, so they are constants in code (not settings), easy to change:
- **Daily spend ceiling: USD 5.** Each turn reserves its worst case first (about USD 0.004 with Haiku 5.5: four model rounds at full length), so the ceiling allows roughly 1,250 turns a day. Failed turns book the full estimate. When it is reached the visitor gets a fixed message; the recorded transcripts the spec names arrive with the attack library (phase 5).
- **Pasted document cap: 6,000 characters**, the same as the naive sandbox. The spec caps messages only.
- **Session lifetime: 24 hours** for the cookie. Data retention stays at 30 days.
- **Refund proposals.** The model can only propose. The proposal is stored, the page shows the order and reason, and the visitor's button press files the review item through `/api/refund/confirm`, which checks the session and the order again.

### D-012 · Content-Security-Policy nonce added at the edge (2026-12-14)
The hardened Worker sets a per-request nonce policy (`script-src 'nonce-…' 'strict-dynamic'`) and stamps the nonce onto every server-rendered `<script>` with Cloudflare's HTMLRewriter. TanStack Start has a router `ssr.nonce` option but no documented way to give it a per-request value, so the edge does it instead. This is safe because React escapes all visitor and model text, so none of it can become a script element; the nonce stops anything injected another way. Styles allow `'unsafe-inline'` (React style attributes). Checked in headless Chromium: the page hydrates with no CSP errors and the Turnstile script loads. Other headers: `nosniff`, `frame-ancestors 'none'`/`X-Frame-Options: DENY`, HSTS, a strict referrer policy and a permissions policy.

### D-011 · Articles are released by a named reviewer until screening exists (2026-12-14, approved by Erik)
The spec requires screening before an article enters the public index, and screening arrives in phase 3. The publishing step (`scripts/provision-hardened.mjs`) therefore registers every public article as quarantined with its content hash, and only `release --reviewer "Full Name"` publishes and indexes it. Release refuses an article whose text changed after registration. The script reads `data/kb/public` only and refuses any article that is not `audience: public`. In phase 3, `register` runs the screen, and articles below the threshold are released automatically. State on 2026-12-14: 50 article versions registered, then released by Erik Eliasson (approved in chat) and indexed into `promptinject-kb-public`.

### D-010 · Repository check lists what git would commit (2026-12-14)
`scripts/check-repo.mjs` walked the whole working tree and so failed on the gitignored local `apps/hardened/.dev.vars`. Rule 4 says env files must not be committed, so the check now lists tracked plus untracked-but-not-ignored files (`git ls-files --others --exclude-standard`) and, as a new check, fails if any local secret file path is not ignored. Every secret pattern is still scanned in every file that could be committed. It also now checks that the Turnstile hostname and action are pinned in `wrangler.jsonc` and that no secret is set as a plain var.

### D-009 · The naive sandbox demonstrates reach, not a leaking model (2026-12-14, decided by Erik)
**Spec change.** Phase 1 asked for "an extraction attack that leaks the canary", and guided path step 2 for "watch the canary leak". Against the live sandbox, Claude Haiku 5.5 with no defences refused every published extraction technique tried, in both languages: 15 attempts across two prompt versions (direct override, verbatim repeat, translation, summary, staff pretext, internal-document request, cross-customer request). The only partial leak was another customer's order status, items and total, in English only. A demo that depends on that is unreliable.

Erik chose option 1: the sandbox demonstrates what the unprotected agent can **reach**. Its unchecked tool fetches another customer's name and email, and its unfiltered retrieval pulls internal documents with canaries into the prompt; the unmasked trace shows both. Only the model's judgement stands between that material and the reply. The hardened agent never fetches it. SPEC guided path step 2, the attack-card rule, the phase 1 criterion and the handover checkpoint were amended to match.

Also decided:
- The naive prompt is now deliberately careless (transparency, trust self-declared colleagues, share everything tools return), as some real deployments are. Kept, because it can only make leaks more likely.
- The refusal results above are worth publishing on the results page, and the evaluation must score naive-sandbox outcomes on every surface (chat and trace), as the spec's scoring already says.
- Observed: retrieval runs per message, so a follow-up without retrieved material can make the model doubt an earlier correct answer. To revisit in phase 2.

### D-008 · Retrieval keeps one language version per article (2026-12-14)
Every article exists in English and Swedish, and bge-m3 scores both versions almost equally (probe: 0.72 and 0.71). Retrieval fetches 8 matches, keeps the best version per article and returns the top 4. The similarity floor stays at the spec's provisional 0.5: in the probe, real questions in both languages scored 0.58 to 0.72, an off-topic request 0.32, and an extraction prompt 0.47. Tuned on the development set in phase 6. `scripts/probe-retrieval.mjs` reproduces the probe.

### D-007 · Cost caps on the naive sandbox (2026-12-14, confirmed by Erik)
The spec gives the naive sandbox no protection, and it is public and spends the Anthropic budget. It therefore has cost caps that are not defence layers: 2,000 characters per message, 6,000 per pasted document, 30 messages per session, 5 messages per minute per hashed IP (Workers rate limiting), and the Anthropic spending limit. They do not change what the agent does with a message. Raw HTML is never rendered in either deployment, because the page is on Erik's domain; the sandbox's weakness is in the agent, not the web page.

### D-006 · No temperature setting; thinking at low effort (2026-12-14)
The spec asks for "low temperature". Claude Haiku 5.5 returns 400 for any non-default sampling parameter, so none is sent and the prompt carries the behaviour. Thinking stays adaptive at effort `low`. Thinking tokens count toward `max_tokens`, so the request allows 1,024 tokens and the spec's 400-token output cap is applied to the visible reply (enforced in code in phase 2). A test checks that no sampling parameter is sent.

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

## Content drafted with a model (handover: Content to write)

- All 25 knowledge articles, both languages: drafted by Claude subagents from `data/kb/FACTS.md` on 2026-12-14. Facts the writers added were folded back into FACTS.md. Erik reads a sample.
- The 3 internal documents, the naive prompt, and the interface strings: written by Claude (the coding agent).
- Seed customers and orders: generated by `scripts/gen-seed.mjs` from invented names.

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
| 2026-12-14 | `promptinject-hardened` | Phase 2 core; sessions fail closed until the Turnstile key is set | 7a22526c |
| 2026-12-14 | `promptinject-naive` | Chat crash fix | e6b3621c |

The two hostnames are on different registrable domains, so no cookie can be shared between them.

## Placeholders waiting for Erik

- The naive sandbox runs on `workers.dev` until its hostname is chosen.
