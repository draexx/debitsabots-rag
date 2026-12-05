import { afterEach, describe, expect, it, vi } from "vitest";
import type { ContentChunk } from "@debitsabots/shared/documents";
import { createCloudflarePublisher } from "./publisher";

const chunk: ContentChunk = {
  id: "blog:test:chunk:0000",
  documentId: "blog:test",
  ordinal: 0,
  text: "Contenido técnico recuperable.",
  heading: "Estrategia",
  headingPath: ["Artículo", "Estrategia"],
  startOffset: 0,
  endOffset: 29,
  tokenEstimate: 8,
  document: {
    id: "blog:test",
    slug: "test",
    title: "Artículo",
    description: "Descripción",
    sourcePath: "blog/test/index.md",
    canonicalUrl: "https://pedrocarranza.com/blog/test/",
    pubDate: "2026-01-01T00:00:00.000Z",
    updatedDate: null,
    tags: ["legacy"],
    language: "es",
    indexable: true,
    contentHash: "a".repeat(64),
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.CLOUDFLARE_ACCOUNT_ID;
  delete process.env.CLOUDFLARE_API_TOKEN;
});

describe("Cloudflare index publisher", () => {
  it("embeds chunks and upserts citation metadata as NDJSON", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "account";
    process.env.CLOUDFLARE_API_TOKEN = "token";
    const requests: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        requests.push({ url: String(input), init: init ?? {} });
        if (String(input).includes("/ai/run/")) {
          return new Response(
            JSON.stringify({
              success: true,
              result: { shape: [1, 1024], data: [Array(1024).fill(0.1)] },
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({ success: true, result: { mutationId: "mutation" } }),
          { status: 200 },
        );
      }),
    );

    await createCloudflarePublisher().publishChunks([chunk]);

    expect(requests).toHaveLength(2);
    expect(requests[0]?.url).toContain(
      "/ai/run/@cf/baai/bge-m3",
    );
    expect(requests[1]?.url).toContain(
      "/vectorize/v2/indexes/debitsabots-rag-index/upsert",
    );
    expect(requests[1]?.init.headers).toMatchObject({
      Authorization: "Bearer token",
    });
    expect(requests[1]?.init.body).toBeInstanceOf(FormData);
  });

  it("deletes obsolete IDs through the Vectorize REST API", async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "account";
    process.env.CLOUDFLARE_API_TOKEN = "token";
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      void input;
      void init;
      return (
      new Response(
        JSON.stringify({ success: true, result: { mutationId: "mutation" } }),
        { status: 200 },
      )
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await createCloudflarePublisher().deleteChunks(["old:chunk"]);

    const call = fetchMock.mock.calls[0];
    expect(String(call?.[0])).toContain("/delete_by_ids");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      ids: ["old:chunk"],
    });
  });
});
