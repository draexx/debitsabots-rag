import { describe, expect, it } from "vitest";
import type { ContentChunk } from "@debitsabots/shared/documents";
import { buildIndexPlan, type IndexManifest } from "./manifest";

const chunk: ContentChunk = {
  id: "blog:test:chunk:0000",
  documentId: "blog:test",
  ordinal: 0,
  text: "Contenido.",
  heading: "Título",
  headingPath: ["Título"],
  startOffset: 0,
  endOffset: 10,
  tokenEstimate: 3,
  document: {
    id: "blog:test",
    slug: "test",
    title: "Título",
    description: "Descripción",
    sourcePath: "blog/test/index.md",
    canonicalUrl: "https://pedrocarranza.com/blog/test/",
    pubDate: "2026-01-01T00:00:00.000Z",
    updatedDate: null,
    tags: [],
    language: "es",
    indexable: true,
    contentHash: "a".repeat(64),
  },
};

describe("index manifest", () => {
  it("publishes new chunks and creates a stable manifest", () => {
    const plan = buildIndexPlan(
      [chunk],
      null,
      new Date("2026-01-02T00:00:00.000Z"),
    );

    expect(plan.chunksToPublish).toEqual([chunk]);
    expect(plan.deleteChunkIds).toEqual([]);
    expect(plan.manifest.chunks[0]).toMatchObject({
      chunkId: chunk.id,
      documentId: chunk.documentId,
      contentHash: chunk.document.contentHash,
    });
  });

  it("skips unchanged chunks and deletes obsolete IDs", () => {
    const plan = buildIndexPlan(
      [chunk],
      {
        version: 1,
        embeddingFingerprint:
          "workers-ai:@cf/baai/bge-m3:1024:1",
        chunks: [
          {
            chunkId: chunk.id,
            documentId: chunk.documentId,
            contentHash: chunk.document.contentHash,
          },
          {
            chunkId: "blog:test:chunk:9999",
            documentId: chunk.documentId,
            contentHash: "b".repeat(64),
          },
        ],
        updatedAt: "2026-01-01T00:00:00.000Z",
      } satisfies IndexManifest,
    );

    expect(plan.chunksToPublish).toEqual([]);
    expect(plan.deleteChunkIds).toEqual(["blog:test:chunk:9999"]);
  });
});
