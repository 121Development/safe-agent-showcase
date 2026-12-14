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

- [ ] Read the quarantined articles you want to release, then release them as their named reviewer (this indexes them into the public index):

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

- [ ] Set the Jev API key, after setting a spending limit at TypeSafe:

  ```sh
  pnpm -C apps/hardened exec wrangler secret put JEV_API_KEY
  ```

- [ ] Accept the Llama 4 Community License on Hugging Face and create a read token for the build.

## Open questions

- [ ] Hostname for the naive sandbox (now on workers.dev).
- [ ] Contact route for the about section: email, LinkedIn or a form.
- [ ] Check the name PromptInject AB with Bolagsverket.
- [ ] Approve the privacy notice wording, checked against GDPR.
