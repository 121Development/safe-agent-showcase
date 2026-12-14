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

- [ ] Create a Turnstile widget for `inject.121eliasson.com`, then set its secret:

  ```sh
  pnpm -C apps/hardened exec wrangler secret put TURNSTILE_SECRET
  ```

- [ ] Decide where alerts go, and confirm you hold the kill switch.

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
