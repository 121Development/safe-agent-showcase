type Stub = { fetch(input: string, init?: RequestInit): Promise<Response>; warm(): Promise<{ running: boolean }> };
type Env = { CLASSIFIER: { getByName(name: string): Stub }; LOADTEST_TOKEN: string };

function authorised(req: Request, token: string): boolean {
  const got = req.headers.get("x-loadtest-token") ?? "";
  if (!token || got.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

const pctl = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))]! : 0; };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (!authorised(req, env.LOADTEST_TOKEN)) return new Response("not found", { status: 404 });
    const stub = env.CLASSIFIER.getByName("classifier");
    const path = new URL(req.url).pathname;
    if (path === "/warm") return Response.json(await stub.warm());
    if (path === "/health") {
      const t0 = Date.now();
      const r = await stub.fetch("http://classifier/health");
      return Response.json({ status: r.status, ms: Date.now() - t0, body: await r.json().catch(() => null) });
    }
    if (path === "/burst") {
      // Runs `total` screens with `concurrency` in flight, timed here, next to the container.
      const { texts, concurrency, total } = (await req.json()) as { texts: string[]; concurrency: number; total: number };
      const lat: number[] = []; const statuses: Record<string, number> = {};
      let i = 0;
      const t0 = Date.now();
      await Promise.all(Array.from({ length: Math.min(concurrency, 64) }, async () => {
        while (i < Math.min(total, 2000)) {
          const text = texts[i++ % texts.length]!;
          const s = Date.now();
          const r = await stub.fetch("http://classifier/screen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
          await r.arrayBuffer();
          lat.push(Date.now() - s);
          statuses[r.status] = (statuses[r.status] ?? 0) + 1;
        }
      }));
      const wall = Date.now() - t0;
      return Response.json({ concurrency, total: lat.length, wallMs: wall, perSecond: +(lat.length / (wall / 1000)).toFixed(1), p50: pctl(lat, 0.5), p95: pctl(lat, 0.95), p99: pctl(lat, 0.99), max: Math.max(...lat), over800: lat.filter((x) => x > 800).length, statuses });
    }
    return new Response("not found", { status: 404 });
  },
};
