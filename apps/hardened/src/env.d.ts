// Secrets are set with `wrangler secret put` and never appear in wrangler.jsonc, so `wrangler types`
// cannot see them. Declared here by name only.
declare namespace Cloudflare {
  interface Env {
    ANTHROPIC_API_KEY: string;
    TURNSTILE_SECRET: string;
    CANARY_HARDENED_PROMPT: string;
    TYPESAFE_API_KEY: string;
  }
}
