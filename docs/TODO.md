# To-do for Erik

Actions only Erik can take. Run commands from the repository root. Never paste a secret into a chat.

## Phase 1 (naive sandbox)

- [ ] Set a monthly spending limit at Anthropic (console.anthropic.com → Settings → Limits).
- [ ] Set the Anthropic API key on the naive sandbox Worker. Wrangler prompts for the value, so it never appears in shell history:

  ```sh
  pnpm -C apps/naive exec wrangler secret put ANTHROPIC_API_KEY
  ```

## Phase 2 (hardened core)

- [ ] Set the Anthropic API key on the hardened Worker:

  ```sh
  pnpm -C apps/hardened exec wrangler secret put ANTHROPIC_API_KEY
  ```

- [ ] Create a Turnstile widget (Cloudflare dashboard → Turnstile → Add widget) for hostname `inject.121eliasson.com`, mode *Managed*. Give me the **site key** (it is public; it goes in `apps/hardened/wrangler.jsonc`). Set the **secret key** yourself:

  ```sh
  pnpm -C apps/hardened exec wrangler secret put TURNSTILE_SECRET
  ```

- [x] Read the quarantined articles you want to release, then release them as their named reviewer (this indexes them into the public index):

  ```sh
  node scripts/provision-hardened.mjs status
  node scripts/provision-hardened.mjs release --reviewer "Erik Eliasson" --all
  ```

- [ ] Decide where alerts go, and confirm you hold the kill switch. To take the agent offline, and back online:

  ```sh
  pnpm -C apps/hardened exec wrangler kv key put --binding KILL_SWITCH --remote agent_offline 1
  pnpm -C apps/hardened exec wrangler kv key delete --binding KILL_SWITCH --remote agent_offline
  ```

- [x] Confirm the assumed values in DECISIONS D-013 (USD 5 daily ceiling, 6,000-character documents).

## Phase 3 (detectors)

- [ ] Revoke the Jev key that was pasted into the chat, create a new one, and set a spending limit at TypeSafe.
- [ ] Set the new key on the hardened Worker (it was set on the naive one by mistake), and remove it from the naive Worker:

  ```sh
  pnpm -C apps/hardened exec wrangler secret put TYPESAFE_API_KEY
  pnpm -C apps/naive exec wrangler secret delete TYPESAFE_API_KEY
  ```

- [ ] Add `TYPESAFE_API_KEY=…` to `apps/hardened/.dev.vars` for the development-set runs and article screening.

## Later version

- [ ] Llama Prompt Guard 2 for Swedish (D-014): accept the Llama 4 Community License on Hugging Face and create a read token for the build.
- [ ] Results and how-it-works pages (later phases): explain why Jev only is the default, with the measured numbers from D-020.
- [ ] Tune the four output-check thresholds on the development set with the full agent (phase 6, D-021); check that refusals pass `discloses_instructions`.
- [ ] Erik: approve each attack card (data/attacks/), the glossary, the Swedish how-it-works text, the about text and the privacy notice (data/pages/privacy.*.md).
- [x] Enable GitHub private vulnerability reporting on the repository, so the "report a bypass" link works (2026-12-14).
- [ ] Erik: decide whether the output rule may let through an order number the visitor typed themselves (see the phase 5 report).

## Open questions

- [ ] Hostname for the naive sandbox (now on workers.dev).
- [ ] Contact route for the about section: email, LinkedIn or a form.
- [ ] Check the name PromptInject AB with Bolagsverket.
- [ ] Approve the privacy notice wording, checked against GDPR.
