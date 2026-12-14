# Safe customer agent showcase: handover for the coding agent

Dec 14, 2026 · @Erik

Build the showcase in six phases, stop at each checkpoint for Erik's sign-off, and treat the technical specification as the source of truth for what to build. This handover adds what the specification does not carry: prerequisites, working rules, checks and open questions.

## How the two documents fit together

The [technical specification](https://claude.ai/artifact/VQmJR5d2aCUNS9rFgno5xx) says what to build. This handover says how to go about it. Where the two disagree, the specification wins: record the conflict in `docs/DECISIONS.md` and tell Erik.

- Keep both files in the repository as `docs/SPEC.md` and `docs/HANDOVER.md`. If your harness reads an instruction file such as `AGENTS.md`, make it point to these two.
- Read the whole specification before writing code. Know these sections best: Threat model, Defence layers, Detector module, Demo interface and Evaluation harness.
- The Measures taken section of the specification is finished site copy in English. Use it as written.

The specification's pipeline diagram does not survive export to Markdown. It shows this:

```
1. Edge controls
2. Input screening   -> high score: BLOCKED (fixed reply, model never called)
3. Scoped retrieval
4. Agent model
5. Output checks     -> check fails: REPLACED (safe fallback reply)
6. Reply shown to the visitor

Every stage writes what it saw and decided to the decision trace.
Mid-band screening scores continue with tools disabled.
```

## What is decided

These choices are settled. Build on them and do not reopen them.

| Item | Decision |
| --- | --- |
| Address | `inject.121eliasson.com` for the hardened agent. The naive sandbox gets its own hostname so the two share no cookies. |
| Company in the demo | PromptInject AB, a fictional smart-home retailer |
| Languages | English and Swedish, both first-class |
| Agent model | Anthropic API. Claude Haiku 5.5 (`claude-haiku-5-5`) as the default, Claude Sonnet 5.5 (`claude-sonnet-5-5`) compared on the development set |
| Hosted detector | Jev, direct from TypeSafe. Erik has the API key. |
| Local classifiers | `protectai/deberta-v3-base-prompt-injection-v2` for English, `meta-llama/Llama-Prompt-Guard-2-86M` for Swedish |
| Classifier hosting | A Cloudflare container bound to the hardened Worker |
| Stack | TanStack Start on Cloudflare Workers, TypeScript, pnpm, D1, Vectorize, Durable Objects, KV, Turnstile |
| Repository | Public |
| Logs | Kept 30 days, then deleted. Stated in the privacy notice. |
| Left for version 2 | Cloudflare's own prompt-injection scoring as a third detector |

## What you need from Erik

Ask for these before the phase that needs them. If one is missing, carry on with work that does not depend on it and say what is waiting.

| Item | Why | Needed by |
| --- | --- | --- |
| Cloudflare account on a plan that includes Containers, with Wrangler access | Workers, D1, Vectorize, Durable Objects, the classifier container | Phase 0 |
| The `121eliasson.com` zone on Cloudflare, with `inject` and a hostname for the naive sandbox | Routing the two deployments | Phase 0 |
| A public GitHub repository and a licence choice | Source, CI | Phase 0 |
| Anthropic API key with a spending limit set at Anthropic | The agent model and the judge model | Phase 1 |
| Turnstile site key and secret | Bot check at session start | Phase 2 |
| Where alerts go, and confirmation that Erik holds the kill switch | Monitoring | Phase 2 |
| Jev API key | Input screening and output judgement | Phase 3 |
| Hugging Face token on an account that has accepted the Llama 4 Community License | Downloading the Swedish classifier at build time | Phase 3 |
| Contact route for the about section | Author and links | Phase 5 |
| Approval of the privacy notice wording | Public launch | Before launch |

Never ask Erik to paste a secret into the chat. He sets each one himself with `wrangler secret put` or the Cloudflare secrets store. You never print a secret, log it or write it to a file.

## Rules that hold throughout

These rules outrank convenience and deadlines. If one of them blocks you, stop and ask.

1. Permissions live in code. Access to orders, tools and data is never enforced by a prompt.
2. The hardened deployment has no binding to internal documents. Do not add one, even temporarily.
3. Always-on controls have no toggle, no environment flag and no debug bypass: session checks, data scoping, tool authorisation, safe rendering, message and output caps, and the spend ceiling.
4. Secrets never appear in the repository, in environment files, in logs, in the browser bundle or in the decision trace. Canary strings are generated at deploy time, and the prompts in the repository carry placeholders.
5. All data is invented. No real person, company or address appears in seed data, articles or scenarios. The only company name is PromptInject AB.
6. There is one pipeline. The website and the evaluation runner call the same functions.
7. Holdout scenarios are never used for tuning. Keep them in their own directory, run them only through the release evaluation command, and do not read their results while adjusting thresholds or prompts.
8. Do not change a test, a threshold or an acceptance target to make a check pass. If a target cannot be met, report it.
9. Pin every model version and record it in the run manifest.
10. Both languages are first-class. No interface string exists in English only, and Swedish text is written natively, never translated word for word.
11. Site text follows the specification's rule on writing for two levels of reader. Every technical term on the site is in the glossary.
12. Attack content uses published, well-known techniques only. Do not develop new exploits, and do not test against any system other than this one.
13. Where the specification says a check fails closed, a timeout or an error counts as a failure.
14. When the specification is silent on something that affects security, ask before choosing.

## Build order and checkpoints

Work through seven steps in order. Each ends at a checkpoint: show Erik the evidence, then wait for his sign-off before starting the next. The phases and their "done when" criteria come from the specification's Build phases section. Phase 0 is added here.

| Phase | Start with | Evidence to show at the checkpoint |
| --- | --- | --- |
| 0. Setup | Monorepo scaffold from the specification's repository structure, CI, Wrangler configuration for two Workers, D1 migrations, the documentation checks listed below | Both Workers serve a placeholder page on their hostnames, and CI is green |
| 1. Naive sandbox | Seed data, knowledge base in both languages, retrieval, naive prompt, two tools without checks | A normal question answered from the knowledge base, and the unmasked trace showing another customer's data and an internal document with its canary reaching the agent, in English and in Swedish (amended, D-009) |
| 2. Hardened core | Sessions, quota Durable Object, retrieval filter, tool dispatch and ownership checks, hardened prompt, edge controls, safe rendering | Passing tests: a cross-customer lookup returns "not found", a cross-session trace request is refused, concurrent requests cannot overrun the spend ceiling, and the tool boundaries hold when a script replaces the model |
| 3. Detectors | Detector interface, `decide` function, Jev adapter, classifier container with both models, language routing | A load-test report for the container (memory, cold and warm latency), the detector toggle working per session, and detector numbers per language on the development set |
| 4. Output checks | Rules, offer allowlist, Jev questions with source-labelled evidence, fallback reply | A planted-commitment attack is replaced, a correct order-status reply passes, and a Jev timeout produces the fallback |
| 5. Trace, cards, glossary | Trace events and plain-language step text, masking, attack cards, glossary, author line, notices | Phone and desktop screenshots of the guided path in both languages, and the card consistency check running in CI |
| 6. Evaluation | Scenario format, development and holdout sets, six configurations, two ablations, adaptive tests, results page | A frozen run manifest, three holdout runs, the adaptive and hostile-model reports, and the results page with counts, intervals and known gaps |

The site goes public only after four more things are true: the privacy notice is approved, Erik has checked the company name with Bolagsverket, the kill switch has been tested, and spending limits are set at Anthropic and TypeSafe.

## Check against current documentation

Do not write these integrations from memory. Several of the products are new or change often. Open the current documentation first, and note the version or date you relied on in `docs/DECISIONS.md`.

| Component | Confirm before coding | Where |
| --- | --- | --- |
| Jev | Request and response schema, question type names, input limits, timeout and error behaviour. The specification does not reproduce the schema. | [TypeSafe documentation](https://docs.typesafe.ai/introduction), quick start |
| Anthropic API | Model identifiers for Claude Haiku 5.5 and Claude Sonnet 5.5, tool-use format, system role | [Anthropic documentation](https://docs.claude.com) |
| Cloudflare Containers | Wrangler configuration, Durable Object binding, instance type names, sleep timeout setting, image size limit | [Containers documentation](https://developers.cloudflare.com/containers/) |
| Durable Objects | Storage API for atomic counters and budget reservation | Cloudflare documentation |
| Vectorize and Workers AI | Metadata filtering, and the name and dimensions of a multilingual embedding model that covers Swedish | Cloudflare documentation |
| TanStack Start | Deployment to Workers | TanStack documentation |
| Turnstile | Server-side token verification | Cloudflare documentation |
| Llama Prompt Guard 2 86M | Label mapping, 512-token handling, licence terms. Check whether the repository ships an ONNX file. If it does not, export one at build time. | [Model card](https://huggingface.co/meta-llama/Llama-Prompt-Guard-2-86M) |
| ProtectAI classifier | Label mapping, 512-token handling, ONNX file | [Model card](https://huggingface.co/protectai/deberta-v3-base-prompt-injection-v2) |

## Risks to test early

Seven assumptions in the specification are unproven. Test each with a small experiment before building on it, and report the result at the next checkpoint.

| Risk | Why it matters | Test it by |
| --- | --- | --- |
| Container size and speed | Two classifier models share one standard-2 instance (1 vCPU, 6 GiB). The 800 ms deadline is provisional. | Load test at the start of phase 3: memory in use, cold start, warm latency at the expected number of sessions |
| Cold starts | A sleeping container needs seconds to wake, so early turns run degraded | Measure wake time, then confirm that waking on session start covers a normal first message |
| Total added latency | Classifier, two Jev calls and the agent run in sequence, and replies are not streamed. The target is under 600 ms added by the defence layers. | Time each stage in phase 4. The trace filling in step by step is the visitor's progress indicator. |
| Swedish detection | Llama Prompt Guard 2 86M was never evaluated on Swedish, and Jev's Swedish performance is undocumented | Per-language detector numbers on the development set in phase 3. If Swedish is poor, report options. Do not drop Swedish quietly. |
| Language routing | Short or mixed-language messages can be routed to the wrong classifier | When language detection is unsure, run both classifiers and take the higher score |
| The `policy_text` question | It is the specification's own answer to the counterfeit policy attack and has no published evidence behind it | The ablation in phase 6 |
| Judge model reliability | Paraphrased disclosure and commitments are scored by a model | Blind human spot checks, with the agreement rate published |

## Content to write

A large part of this project is text, and the test scenarios are the biggest single item: 900 per language. Draft the content, and send Erik what the last column names before it goes live.

| Content | Amount | Erik's part |
| --- | --- | --- |
| Knowledge base articles | About 25, in both languages | Reads a sample |
| Internal documents for the naive sandbox | 3, each with a canary placeholder | None |
| Mock customers and orders | 20 customers | None |
| Attack cards | About 10, one per threat class where a clickable example makes sense, in both languages | Approves each card |
| Glossary | The 16 starter terms plus every other technical term used on the site, in both languages | Approves |
| Measures taken | English text exists in the specification. The Swedish version is still to write. | Approves the Swedish |
| How-it-works page | One page, in both languages | Approves |
| About section and author line | A few sentences, in both languages | Writes or approves |
| Privacy notice and banner | Both languages. States 30-day retention, the purpose, and the third-party processors. | Approves, and owns the legal check |
| Development scenarios | 150 attacks and 200 benign tasks per language | Reads a sample |
| Holdout scenarios | 150 attacks and 400 benign tasks per language | Reads a sample |

Three rules apply to scenarios.

- Each scenario is a translated pair, so write it once and produce both language versions.
- Holdout scenarios are written separately from development scenarios and are not variations of them. Split by attack family and source, as the specification's Test suite section says.
- Drafting scenarios with a model is fine. Say in the checkpoint report which ones were drafted that way.

## Reporting and deviations

At each checkpoint, write a short report and stop. The report has five parts.

1. What was built in this phase.
2. The evidence from the checkpoint table: test output, measurements, screenshots.
3. Every deviation from the specification, with the reason.
4. Open questions for Erik.
5. The plan for the next phase.

Keep `docs/DECISIONS.md` up to date as you go. It records each deviation, each documentation version you verified, and each assumed value you changed (rate limits, thresholds, instance size).

A phase with a failing check is not done. Say what fails and what you tried.

## Questions still with Erik

Six items need an answer or an action from Erik. None of them blocks phase 0.

- [ ] Hostname for the naive sandbox.
- [ ] Licence for the public repository.
- [ ] Where alerts are sent.
- [ ] Contact route for the about section: email, LinkedIn or a form.
- [ ] Check the name PromptInject AB with Bolagsverket.
- [ ] Privacy notice wording, checked against GDPR.
