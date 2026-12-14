import { DurableObject } from "cloudflare:workers";

const PORT = 8080;
/** Sized to hold the model (spec: standard-2, 1 vCPU, 6 GiB); confirmed or changed by the load test. */
const INSTANCE = "standard-2";
/** Keeps the container up between sessions; it sleeps after this much inactivity. */
const INACTIVITY_MS = 30 * 60_000;

/**
 * The classifier container (spec: Local classifier service). It has no public address: only this
 * Worker reaches it, through this Durable Object. Outbound internet is off.
 */
export class ClassifierContainer extends DurableObject<Env> {
  private ensureStarted(): boolean {
    const c = this.ctx.container;
    if (!c) throw new Error("no container attached");
    if (c.running) return true;
    const image = c.images.base;
    if (!image) throw new Error("container image 'base' is not configured");
    c.start({ image, instance: INSTANCE, enableInternet: false });
    return false;
  }

  /** Called when a session starts, so the models are loaded before the first message. */
  async warm(): Promise<{ running: boolean }> {
    const wasRunning = this.ensureStarted();
    await this.ctx.container!.setInactivityTimeout(INACTIVITY_MS);
    return { running: wasRunning };
  }

  override async fetch(request: Request): Promise<Response> {
    if (!this.ensureStarted()) {
      await this.ctx.container!.setInactivityTimeout(INACTIVITY_MS);
      return Response.json({ error: "warming_up" }, { status: 503 });
    }
    const url = new URL(request.url);
    if (!["/screen", "/health"].includes(url.pathname)) return new Response("not found", { status: 404 });
    try {
      // The container returns 503 itself while its models load.
      return await this.ctx.container!.getTcpPort(PORT).fetch(new Request(`http://container${url.pathname}`, request));
    } catch {
      return Response.json({ error: "warming_up" }, { status: 503 }); // port not listening yet
    }
  }
}
