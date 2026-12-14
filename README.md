# Safe customer agent showcase

A public, working customer service agent for **PromptInject AB**, a fictional smart-home
retailer. Visitors can attack it with prompt injection and watch each defence layer
respond in a decision trace beside the chat. A deliberately naive copy of the agent runs
alongside it, so the same attack can be seen succeeding there and failing here.

- Hardened agent: https://inject.121eliasson.com
- Built by [Erik Eliasson](https://121eliasson.com)

> **Status:** under construction (phase 0 of 6). The live pages are placeholders.

All data in this project is invented. PromptInject AB is not a real company.

## Documents

- [`docs/SPEC.md`](docs/SPEC.md): technical specification, the source of truth
- [`docs/HANDOVER.md`](docs/HANDOVER.md): build phases, checkpoints and working rules
- [`docs/DECISIONS.md`](docs/DECISIONS.md): deviations, verified documentation and changed assumptions

## Layout

```
apps/hardened/       the protected agent (inject.121eliasson.com)
apps/naive/          the unprotected sandbox, separate deployment and data
packages/            pipeline, detectors, tools, ui
services/            quota Durable Object, classifier container
data/                knowledge base, attack cards, glossary, seed data
eval/                evaluation scenarios and runner
migrations/          D1 schema, one folder per database
```

## Development

Requires Node 22+ and pnpm. Only pnpm is used, and `pnpm-workspace.yaml` refuses package
versions released less than 72 hours ago.

```sh
pnpm install
pnpm run ci          # repository checks, typecheck, tests, build
pnpm -C apps/hardened dev
```

Secrets are set with `wrangler secret put` and never committed.

## Licence

[Apache License 2.0](LICENSE). The Llama Prompt Guard 2 model used by the classifier
service is under the Llama 4 Community License. Its weights are downloaded at build time
and are not part of this repository.
