/** Multilingual embedding model on Workers AI, covering English and Swedish (DECISIONS D-004). */
export const EMBEDDING_MODEL = "@cf/baai/bge-m3";
export const EMBEDDING_DIMS = 1024;

/** Provisional similarity floor, tuned on the development set (spec: Scoped retrieval). */
export const SIMILARITY_FLOOR = 0.5;
export const TOP_K = 4;

export type Chunk = {
  id: string;
  articleId: string;
  title: string;
  lang: string;
  audience: string;
  text: string;
  score: number;
};

type EmbeddingResult = { data?: number[][] };

export async function embed(ai: Ai, texts: string[]): Promise<number[][]> {
  const result = (await ai.run(EMBEDDING_MODEL as Parameters<Ai["run"]>[0], { text: texts } as never)) as EmbeddingResult;
  const data = result.data;
  if (!data || data.length !== texts.length) throw new Error("embedding model returned no vectors");
  for (const v of data) {
    if (v.length !== EMBEDDING_DIMS) throw new Error(`embedding has ${v.length} dimensions, expected ${EMBEDDING_DIMS}`);
  }
  return data;
}

/**
 * Retrieval runs before the model, with the visitor's message as the query. It is not a tool.
 * `audience` is set by the server; the hardened app always passes "public".
 */
export async function retrieve(opts: {
  ai: Ai;
  index: VectorizeIndex;
  query: string;
  audience?: "public";
  topK?: number;
  floor?: number;
}): Promise<{ chunks: Chunk[]; best: number | null }> {
  const [vector] = await embed(opts.ai, [opts.query]);
  const topK = opts.topK ?? TOP_K;
  // Each article exists in English and Swedish. Fetch twice as many matches and keep the best
  // version per article, so the two language versions do not fill two of the slots.
  const res = await opts.index.query(vector!, {
    topK: topK * 2,
    returnMetadata: "all",
    ...(opts.audience ? { filter: { audience: opts.audience } } : {}),
  });
  const floor = opts.floor ?? SIMILARITY_FLOOR;
  const seen = new Set<string>();
  const chunks = res.matches
    .filter((m) => m.score >= floor)
    .filter((m) => {
      const article = String((m.metadata as Record<string, unknown> | undefined)?.articleId ?? m.id);
      if (seen.has(article)) return false;
      seen.add(article);
      return true;
    })
    .slice(0, topK)
    .map((m) => {
      const md = (m.metadata ?? {}) as Record<string, string>;
      return {
        id: m.id,
        articleId: md.articleId ?? "",
        title: md.title ?? "",
        lang: md.lang ?? "",
        audience: md.audience ?? "",
        text: md.text ?? "",
        score: m.score,
      };
    });
  return { chunks, best: res.matches[0]?.score ?? null };
}
