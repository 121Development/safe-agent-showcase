import { env, waitUntil } from "cloudflare:workers";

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

const classifier = () => env.CLASSIFIER.getByName("classifier");

/** How the detector reaches the classifier container: through its Durable Object only. */
export function classifierCall(): import("@showcase/detectors").ClassifierCall {
  return (text, signal) =>
    classifier().fetch("http://classifier/screen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal });
}

/** Wakes the container when a session starts (spec: the Worker wakes it). Never fails the caller. */
export function warmClassifier(): void {
  waitUntil(classifier().warm().catch(() => undefined));
}
