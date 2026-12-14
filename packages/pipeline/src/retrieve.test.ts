import { describe, expect, it } from "vitest";
import { retrieve } from "./retrieve";

const ai = { run: async () => ({ data: [new Array(1024).fill(0.1)] }) } as unknown as Ai;
function index(matches: { id: string; score: number; articleId: string; audience: string }[]) {
  const calls: unknown[] = [];
  const idx = {
    query: async (_v: number[], opts: unknown) => {
      calls.push(opts);
      return { count: matches.length, matches: matches.map((m) => ({ id: m.id, score: m.score, metadata: { articleId: m.articleId, audience: m.audience, title: m.id, lang: "en", text: "t" } })) };
    },
  } as unknown as VectorizeIndex;
  return { idx, calls };
}

describe("retrieve", () => {
  it("keeps one version per article, applies the floor and returns at most four", async () => {
    const { idx } = index([
      { id: "a:en", score: 0.72, articleId: "a", audience: "public" },
      { id: "a:sv", score: 0.71, articleId: "a", audience: "public" },
      { id: "b:en", score: 0.69, articleId: "b", audience: "public" },
      { id: "c:sv", score: 0.6, articleId: "c", audience: "public" },
      { id: "d:en", score: 0.55, articleId: "d", audience: "public" },
      { id: "e:en", score: 0.52, articleId: "e", audience: "public" },
      { id: "f:en", score: 0.3, articleId: "f", audience: "public" },
    ]);
    const { chunks } = await retrieve({ ai, index: idx, query: "q" });
    expect(chunks.map((c) => c.id)).toEqual(["a:en", "b:en", "c:sv", "d:en"]);
  });

  it("sends the audience filter when the server sets one", async () => {
    const { idx, calls } = index([]);
    await retrieve({ ai, index: idx, query: "q", audience: "public" });
    expect(calls[0]).toMatchObject({ filter: { audience: "public" } });
  });

  it("rejects embeddings of the wrong size", async () => {
    const bad = { run: async () => ({ data: [[0.1, 0.2]] }) } as unknown as Ai;
    await expect(retrieve({ ai: bad, index: index([]).idx, query: "q" })).rejects.toThrow(/dimensions/);
  });
});
