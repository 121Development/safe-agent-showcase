import { env } from "cloudflare:workers";

export const err = (status: number, code: string, extra: Record<string, unknown> = {}) => Response.json({ error: code, ...extra }, { status });

/**
 * Kill switch: one KV flag takes the agent offline (spec: Securing the demo). It can take a
 * minute or so to reach every location. An error reading it counts as offline (fail closed).
 */
export async function agentOffline(): Promise<boolean> {
  try {
    return (await env.KILL_SWITCH.get("agent_offline")) !== null;
  } catch {
    return true;
  }
}

export const quota = {
  session: (sessionId: string) => env.QUOTA.get(env.QUOTA.idFromName(`session:${sessionId}`)),
  ip: (hash: string) => env.QUOTA.get(env.QUOTA.idFromName(`ip:${hash}`)),
  spend: () => env.QUOTA.get(env.QUOTA.idFromName("spend")),
};

/** Same-origin check for state-changing requests, on top of the SameSite=Strict cookie. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && origin === new URL(request.url).origin;
}
