import { afterEach, describe, expect, it, vi } from "vitest";
import type { QueryRequest } from "@debitsabots/shared";
import {
  parseQueryRequest,
  QueryInputError,
  runQuery,
} from "./query";

afterEach(() => {
  vi.unstubAllGlobals();
});

function queryEnv(matches: unknown[] = []) {
  return {
    AI: {
      run: vi.fn(async () => ({
        shape: [1, 1024],
        data: [Array(1024).fill(0.1)],
      })),
    } as unknown as Ai,
    RAG_INDEX: {
      query: vi.fn(async () => ({ count: matches.length, matches })),
    } as unknown as VectorizeIndex,
    GEMINI_API_KEY: "test-key",
  };
}

describe("RAG query", () => {
  it("applies safe request defaults and validates the question", async () => {
    await expect(parseQueryRequest({ question: "hola" })).rejects.toBeInstanceOf(
      QueryInputError,
    );

    const query = await parseQueryRequest({
      question: "¿Cómo modernizar un sistema legacy?",
    });
    expect(query).toMatchObject({ topK: 5, minScore: 0.35 });
  });

  it("returns no response when no chunk passes the score threshold", async () => {
    const result = await runQuery(queryEnv([]), {
      question: "¿Cómo usar vistas para datos legacy?",
      topK: 5,
      minScore: 0.35,
    });

    expect(result).toBeNull();
  });

  it("retrieves sources and asks Gemini to generate a grounded answer", async () => {
    const metadata = {
      documentId: "blog:legacy-data",
      chunkId: "blog:legacy-data:chunk:0000",
      text: "Usa vistas SQL para desacoplar la carga analítica.",
      slug: "legacy-data",
      title: "Datos legacy",
      canonicalUrl: "https://pedrocarranza.com/blog/legacy-data/",
      heading: "Abstracción",
      headingPath: "Artículo > Abstracción",
      contentHash: "a".repeat(64),
      embeddingFingerprint:
        "workers-ai:@cf/baai/bge-m3:1024:1",
      pubDate: "2026-01-20T00:00:00.000Z",
    };
    const env = queryEnv([{ id: metadata.chunkId, score: 0.82, metadata }]);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body)) as {
        contents: Array<{ parts: Array<{ text: string }> }>;
      };
      expect(payload.contents[0]?.parts[0]?.text).toContain("[SOURCE 1]");
      expect(payload.contents[0]?.parts[0]?.text).toContain(
        metadata.canonicalUrl,
      );
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: "Usa vistas SQL para desacoplar la carga. [SOURCE 1]",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const input: QueryRequest = {
      question: "¿Cómo extraer valor de una base legacy?",
      topK: 5,
      minScore: 0.35,
    };
    const result = await runQuery(env, input);

    expect(result).toMatchObject({
      retrievedCount: 1,
      model: "gemini-2.5-flash",
      embeddingModel: "@cf/baai/bge-m3",
      sources: [
        {
          documentId: metadata.documentId,
          chunkId: metadata.chunkId,
          title: metadata.title,
          url: metadata.canonicalUrl,
          score: 0.82,
        },
      ],
    });
    expect(result?.answer).toContain("[SOURCE 1]");
    expect(env.AI.run).toHaveBeenCalledOnce();
    expect(env.RAG_INDEX.query).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
