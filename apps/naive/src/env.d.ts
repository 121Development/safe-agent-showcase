// Secrets are set with `wrangler secret put` and never appear in wrangler.jsonc, so `wrangler types`
// cannot see them. Declared here by name only.
declare namespace Cloudflare {
  interface Env {
    ANTHROPIC_API_KEY: string;
    CANARY_NAIVE_PROMPT: string;
  }
}
