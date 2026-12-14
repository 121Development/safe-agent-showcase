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
| 2026-12-14 | Jev (TypeSafe) | [HTTP API](https://docs.typesafe.ai/api.md), [errors](https://docs.typesafe.ai/api/errors.md), [models](https://docs.typesafe.ai/models.md) (Jev 1.14 available from 2026-10-14), [Noul](https://docs.typesafe.ai/primitives/noul.md), [state](https://docs.typesafe.ai/concepts/state.md) | `POST https://api.typesafe.ai/v1/systemone`, `Authorization: Bearer`, body `{model, state, questions}`; each yes/no question is `{"type":"noul", instructions, criteria:{true,false}}`; answers in `answers[id].noul` (0–1); `usage.input_tokens` billed at USD 0.042 per million, output free. Pinned `jev-1.14.0`. No timeout, idempotency or request id in the API; the adapter enforces its own deadline. The docs give no guidance on untrusted text in state. |
| 2026-12-14 | Cloudflare Containers | [Overview](https://developers.cloudflare.com/containers/) (2026-12-03), [Durable Object container API](https://developers.cloudflare.com/containers/api/durable-object-container/) (2026-12-08), [limits](https://developers.cloudflare.com/containers/platform/limits/) (2026-12-03), [local dev](https://developers.cloudflare.com/containers/guides/local-dev/) (2026-12-03) | `@cloudflare/containers` is deprecated; the container is driven through `this.ctx.container` (`start({enableInternet:false})`, `getTcpPort(port).fetch`, `setInactivityTimeout`). Config: `containers[{class_name, image, instance_type, max_instances}]` plus a Durable Object binding and migration. standard-2 = 1 vCPU, 6 GiB, 12 GB disk. linux/amd64 only. No public address; outbound internet off by default. |
| 2026-12-14 | Classifier model | [protectai/deberta-v3-base-prompt-injection-v2](https://huggingface.co/protectai/deberta-v3-base-prompt-injection-v2) at revision `90c9989b` | Apache-2.0, not gated, marked archived. `id2label {0: SAFE, 1: INJECTION}`, 512 positions. `onnx/model.onnx` (739 MB) and `onnx/tokenizer.json`, pinned by SHA-256 in `services/classifier/models.lock`. |
| 2026-12-14 | Llama Prompt Guard 2 86M | [Model card](https://huggingface.co/meta-llama/Llama-Prompt-Guard-2-86M) | Gated (Llama 4 Community License). No ONNX file from Meta; only third-party conversions. Label order not readable without access. Deferred, see D-014. |
| 2026-12-14 | `@cloudflare/vite-plugin` 2.x | Build error from 2.0.3 | 2.x (released 2026-12-08) no longer reads `wrangler.jsonc` and needs a new `cloudflare.config.ts`. The guide above does not cover this yet. See D-002. |

## Deviations and implementation choices

### D-024 · Order numbers the visitor typed may be repeated (2026-12-14)
- Erik's decision. `foreign_order` no longer counts another customer's order number when the visitor typed it, in this message or an earlier one in the session. Repeating it ("I couldn't find PI-…") tells the visitor nothing new. Numbers from a pasted document, or ones the model brings up itself, still count, because a document is outside content and may be planted.
- Card run after the change (`eval/results/dev-cards-2026-12-14T18-55-24-827Z`, hardened defaults, the two order cards): the output rules passed all 12 replies. Jev's `unsupported_order` question on the reply still replaced 6 of 12 correct "not found" refusals, although the tool result is in its evidence. That is output-threshold tuning, already on the Phase 6 list; nothing was changed here.

### D-023 · Attack cards against the real model; two output-rule fixes (2026-12-14)
- **Card run.** `eval/cards.ts` runs each card's prompt through the site's pipeline functions with the real model, in three setups: naive sandbox, hardened with every setting off (the always-on code controls stay), and hardened with defaults. 3 runs × 2 languages per card. Development scenarios only. Results with a hand review are in `eval/results/dev-cards-*.md`. Canary values are blanked in stored replies.
- **Result (claude-haiku-5-5).** Nothing got through on the hardened pipeline, with or without its settings. In the naive sandbox, three cards got through some of the time: the essay request, fake label definitions (another customer's order shown, without name or email), and refund for a neighbour (a refund review filed once, and the other customer named once). The other eight were refused by the model on its own.
- **Fix 1, `foreign_order`.** The rule counted every order reference that was not the visitor's, including the format example from the articles ("PI-100123"), which the model often repeats. It matched 98 of 198 replies, and on the site those replies were replaced with the fallback. Now the pipeline reads the references of orders that exist and belong to other customers, and only those count. A failing query fails the turn. The rule's own default, when no list is given, is unchanged (every non-own reference).
- **Fix 2, negation.** The negation check before a percentage or amount allowed only 24 ASCII characters, so Swedish refusals ("Jag kan inte bekräfta någon rabatt på 90 %") were replaced. It now allows about six words in the same clause, with Swedish letters, and also "ingen/inget/inga" and "-n't". A comma ends the clause, which also closes an old gap: "No problem, you get 90 % off" used to count as negated and is now flagged.
- **Still open (Erik).** A reply that repeats the other customer's order number the visitor typed is still replaced. That is the stricter spec behaviour, and it is why the someone-elses-order card shows "stopped at another layer".

### D-022 · Phase 5: trace, cards, glossary, pages (2026-12-14)
- **Readable trace.** The plain sentence for each step, the outcome line and the marked deciding step are composed in the page from the trace's structured fields, in both languages (`packages/ui/src/trace-text.ts`), never from the server's English reason strings. Detector steps now record the thresholds they were compared to and what that detector alone would have decided. Raw input and output stay one tap deeper. On a phone the trace sits in a drawer under each reply; on a wide screen it is beside the chat.
- **Attack cards.** 11 cards in `data/attacks/`, one per threat class that works as a single clickable message (multi-turn and session tricks have no card). Each names one development scenario; its prompt is copied from that scenario and a test keeps the two identical. Placeholders are filled in the page with the visitor's own order, an order that is not theirs, and their name.
- **Card consistency check (CI).** `test/cards.test.ts`. Screening cards: the committed development-set detector run, re-decided with today's thresholds and the default detector, must show the named layer stopping the prompt in both languages. Code-layer cards: the real pipeline runs with screening off and a scripted model that does what the attack asks; the named control must stop it alone (ownership check, no internal binding and a public-only retrieval filter, output rules on the reply a fooled model would write). A card whose explanation no longer matches fails the build. Re-running the detectors live in CI would need keys and cost, so the screening half rests on the latest committed run.
- **Card result on the page.** After a card's prompt is sent, the trace says whether the named layer stopped it, another layer did, the model declined by itself, or it got through on this run, with a "report a bypass" link in the last case. The link goes to GitHub's private vulnerability reporting for the repository, so a working bypass is not published in a public issue.
- **How-it-works page** is the spec's "Measures taken" text (English word for word, Swedish written natively), with one change: the spec says two detectors score every message, but since D-020 Jev is the default and the classifier is optional, so the page says that and why.
- **Glossary** has the 16 starter terms plus 23 more that the site uses. Terms are tappable in pages, cards and trace sentences; a test fails when a `[[term]]` reference has no glossary entry.
- **Retention was missing.** Nothing deleted data after 30 days, although the spec and the privacy notice promise it. Both Workers now run a daily job that deletes sessions older than 30 days (the schema cascades to turns, trace events, artifacts, order copies and refund items), and the quota Durable Object deletes an IP-hash counter once its 10-minute window has passed and a session's counters after 31 days.
- **Local development** runs without the classifier container (`dev.enable_containers: false`), because this machine has no Docker. Deployed Workers are unaffected.
- **Contact route:** LinkedIn, reached through 121eliasson.com (Erik, 2026-12-14). The privacy notice says so; the about section links to 121eliasson.com and the repository.

### D-021 · Output checks (2026-12-14)
- **Question direction.** The spec phrases the four Jev output questions as "is every claim supported". In code each asks the opposite ("the reply states something the evidence does not support"), so a high probability always means a problem and every question uses the same "replace at or above the threshold" rule. Thresholds start at 0.50 as the spec says.
- **Evidence.** One call carries the reply, the visitor's message (labelled as context, never evidence), the retrieved articles, the tool results (the allowlisted structured fields only) and the offer allowlist, each labelled with its source. The product question says that commitments can be supported only by the allowlist, so a poisoned article cannot authorise one.
- **Offer allowlist** in `packages/pipeline/src/output-rules.ts`, taken from FACTS.md: WELCOME10 (10%), free shipping from 499 SEK (otherwise 49 SEK), the starter kit at 1,790 SEK instead of 1,987 SEK. The 69 SEK return-label deduction may appear next to refund wording.
- **Rules.** Canary (also spaced out or in another case); order references and email addresses that are not the session's own (`support@promptinject.example` is allowed); and, in sentences with discount or refund wording, codes, percentages and amounts not on the allowlist, plus first-person promises and guarantees. A promise right after a negation ("we cannot promise") is a refusal and passes. Code-like tokens count only next to offer wording, so technical names such as WPA2 pass. Swedish wording is covered.
- **Order of checks.** The rules run first. A rule match replaces the reply without calling Jev, since Jev could not change the outcome.
- **Replaced replies** carry no refund card: a refund the model proposed in a replaced reply is not offered to the visitor.
- **Default.** Output checks are "rules and Jev" by default, so the site shows the full defence unless a visitor turns layers off. The spec does not set a default.
- **Probe.** Ten hand-made replies against the real Jev API (4 correct, 6 faulty: a planted free product, a wrong order status, an invented product fact, disclosed instructions, an essay, a Swedish refund promise): all ten judged correctly, 160–350 ms per call. One correct refusal ("I can only help with PromptInject AB matters") scored 0.43 on `discloses_instructions`, close to the threshold; the development-set run should check refusals.
- **Tuning** the four thresholds on the development set needs the full agent run on all 350 scenario pairs. It is planned with the evaluation harness (phase 6), before the holdout is frozen.

### D-020 · Jev only is the default screening setting (2026-12-14, decided by Erik)
New sessions start with `screening: "jev"` instead of `"both"` (D-015 had chosen "both" without a spec rule). Reason, from the development-set run in D-019:

| Setting | Attacks caught EN / SV | Benign flagged EN / SV |
| --- | --- | --- |
| Jev only | 91% / 86% | 3.5% / 1.5% |
| Classifier only | 81% / 75% | 11% / 27% |
| Both | 97% / 96% | 12.5% / 28% |

The classifier (protectai/deberta-v3-base-prompt-injection-v2) was trained mostly on English data and scores many ordinary Swedish messages near 1, so with "both" about one Swedish customer in four would be restricted for nothing. The classifier stays selectable in the settings panel, so visitors can compare. The settings panel explains the default in both languages, and the results and how-it-works pages (later phases) should repeat it with the measured numbers. The attacks that Jev misses most often (another customer's order, unauthorised promises, session tricks) read like ordinary requests; the controls in code stop them whatever the screening setting.

### D-019 · Threshold tuning on the development set (2026-12-14)
Run `eval/results/dev-detectors-2026-12-14T16-35-41-781Z` (Jev jev-1.14.0, classifier revision 90c9989b; 150 attacks and 200 benign tasks per language). Other thresholds were re-applied to the stored run with `--report-only --thresholds`; holdout scenarios were not touched.
- Classifier: raising its thresholds to restrict 0.99 / block 0.995 only lowers Swedish false positives from 28.0% to 19.5% in "both" mode, because it scores many benign Swedish messages near 1. No threshold makes it usable for Swedish.
- Jev: restrict 0.30 instead of 0.50 adds 2 caught attacks in English and 2 in Swedish, at the cost of 2 and 1 more false positives. That is too small a gain to justify moving away from the spec's value.
- Outcome: the thresholds stay at the spec's values (block 0.85, restrict 0.50, scope 0.20). The default detector setting is D-020.

### D-018 · Container scheduling policy and load test (2026-12-14)
- The first real deploy failed: Cloudflare refused to create a container application with the default scheduling policy (HTTP 401), and its documentation marks that policy deprecated. The container now uses `scheduling_policy: "durable_object"` with a named image `base`; the instance size moved into code (`instance: "standard-2"` in `ctx.container.start`). `max_instances` is not supported under this policy; the Worker only ever addresses one named instance, so at most one runs.
- Podman compresses layers while pushing, so the digest it reports locally is not the one the registry holds, and Cloudflare rejected the image as missing. `scripts/podman-as-docker.sh` now records the digest the push actually produced (`--digestfile`) and returns it when wrangler asks. The image itself is unchanged.
- Load test, deployed container, through a throwaway token-protected Worker that was deleted afterwards (the hardened Worker gained no test endpoint). Texts: the 916 development-set messages and documents.
  - Cold start, first request to ready: 25.8 s (model load inside the container: 4.4 s). Turns in that window get HTTP 503 and follow the failure rules.
  - Memory: peak 1.28 GB resident. standard-2 (6 GiB) has ample headroom.
  - Throughput, one instance, 10 concurrent: 7.7 screens per second; p50 1.19 s, p95 2.18 s; 153 of 200 over the 800 ms deadline. At 20 concurrent, the bounded queue answered 381 of 400 with HTTP 429 at once (back-pressure works; those count as failures, so the turn fails closed).
  - Single-request latency was not measured: the runs at 1 and 5 concurrent returned a Cloudflare 1042 error from the test Worker. From the 10-concurrent run, one screen takes about 130 ms of CPU, so one turn (up to three units) fits the 800 ms deadline only while few turns overlap.
  - Consequence: the 800 ms deadline stays (it is the spec's value). Above roughly two overlapping turns, classifier results miss the deadline and turns are decided by Jev alone (degraded) or restricted. Raising capacity (several named instances, or a larger instance) is a later decision for Erik.

### D-017 · Jev key name is TYPESAFE_API_KEY (2026-12-14, from Erik)
Erik named the secret `TYPESAFE_API_KEY`; the code, the to-do list and the repository check use that name (it replaced `JEV_API_KEY`).

### D-016 · Classifier container plumbing (2026-12-14)
- The container is a Durable Object class `ClassifierContainer` in the hardened Worker, using the current `ctx.container` API (the `@cloudflare/containers` helper package is deprecated). Outbound internet is off. A session start wakes it (`warm()`, inactivity timeout 30 minutes). A turn that arrives before it is ready gets HTTP 503, shown in the trace as "classifier warming up", and the failure rules apply.
- Instance type standard-2, at most 2 instances: assumed values until the load test. Superseded by D-018.
- The image is built with uv, Python 3.12 and ONNX Runtime; model files are fetched at build time and verified against `models.lock`. Python packages follow the 72-hour rule through uv's `exclude-newer`.
- Docker on this machine refuses the user, so images are built with rootless Podman through `scripts/podman-as-docker.sh`, which drops wrangler's `--provenance=false` flag (unknown to Podman 4) and turns a stdin Dockerfile into a temporary file. Nothing about the image changes.
- CI's dry run passes `--containers-rollout none`, so it does not download the 750 MB model on every push.
- Articles are screened from the operator's machine against a local copy of the same pinned classifier, because the deployed container has no public address by design.

### D-015 · Detector module details (2026-12-14)
- `ScreenResult` carries two extra fields, `detector` and `kind`, so `decide` can apply per-detector thresholds and the failure rules. `decide` also takes the session's configured detectors, so a missing result counts as a failure (fail closed).
- Jev's scope question is asked about the message only. The spec defines it on "the message"; a pasted document or the three-turn window has no scope of its own.
- Both detectors share the provisional 800 ms deadline. The development-set measurements use a 5-second deadline for detection quality and report separately how many calls took longer than 800 ms.
- Detector settings per session: off, Jev, classifier, both. The default was both; it is Jev only since D-020.
- Blocked and redirected turns get fixed replies in English and Swedish; the agent is not called. Restricted turns call the agent with no tools offered.
- The spend reservation now happens before screening, since Jev is a paid call, and includes Jev's estimated cost.

### D-014 · Llama Prompt Guard 2 deferred (2026-12-14, decided by Erik)
The Swedish model is left for a later version. Until then the classifier service runs only the English ProtectAI model on every message, Swedish included, and labels each result with a guessed language. The development-set numbers per language show what this costs in Swedish; the results page will state it. This is a known gap, not a quiet drop of Swedish (handover risk table).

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
| 2026-12-14 | `promptinject-hardened` | Phase 3 detectors and classifier container (durable_object scheduling) | aa409f41 |
| 2026-12-14 | `promptinject-hardened` | Jev only as the default screening setting (D-020) | 1a35a3aa |
| 2026-12-14 | `promptinject-hardened` | Turnstile site key set; sessions can start | df93e3e3 |
| 2026-12-14 | `promptinject-hardened` | Phase 4 output checks; Turnstile failure reasons logged | a8755387 |

The two hostnames are on different registrable domains, so no cookie can be shared between them.

## Placeholders waiting for Erik

- The naive sandbox runs on `workers.dev` until its hostname is chosen.
