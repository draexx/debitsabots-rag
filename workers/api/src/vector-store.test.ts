import { describe, expect, it, vi } from "vitest";
import type { ContentChunk, EmbeddingRecord } from "@debitsabots/shared";
import {
  deleteChunks,
  syncDocumentChunks,
  upsertDocumentChunks,
} from "./vector-store";

const chunk: ContentChunk = {
  id: "blog:test:chunk:0000",
  documentId: "blog:test",
  ordinal: 0,
  text: "Contenido técnico.",
  heading: "Detalle",
  headingPath: ["Artículo", "Detalle"],
  startOffset: 0,
  endOffset: 18,
  tokenEstimate: 5,
  document: {
    id: "blog:test",
    slug: "test",
    title: "Artículo",
    description: "Descripción",
    sourcePath: "blog/test/index.md",
    canonicalUrl: "https://pedrocarranza.com/blog/test/",
    pubDate: "2026-01-01T00:00:00.000Z",
    updatedDate: null,
    tags: ["rag"],
    language: "es",
    indexable: true,
    contentHash: "a".repeat(64),
  },
};

function embedding(values: number[]): EmbeddingRecord {
  return {
    chunkId: chunk.id,
    text: chunk.text,
    values,
    model: "@cf/baai/bge-m3",
    dimensions: 1024,
  };
}

describe("Vectorize store", () => {
  it("upserts chunks with citation metadata", async () => {
    const upsert = vi.fn();
    const index = { upsert } as unknown as VectorizeIndex;

    await upsertDocumentChunks(
      index,
      [chunk],
      [embedding(Array(1024).fill(0.1))],
      "workers-ai:@cf/baai/bge-m3:1024:1",
    );

    expect(upsert).toHaveBeenCalledOnce();
    const vectors = upsert.mock.calls[0]?.[0];
    expect(vectors).toHaveLength(1);
    expect(vectors[0]).toMatchObject({
      id: chunk.id,
      metadata: {
        documentId: chunk.documentId,
        chunkId: chunk.id,
        canonicalUrl: chunk.document.canonicalUrl,
        heading: "Detalle",
        headingPath: "Artículo > Detalle",
        contentHash: chunk.document.contentHash,
        embeddingFingerprint:
          "workers-ai:@cf/baai/bge-m3:1024:1",
      },
    });
  });

  it("rejects embeddings with incompatible dimensions", async () => {
    const upsert = vi.fn();
    const index = { upsert } as unknown as VectorizeIndex;

    await expect(
      upsertDocumentChunks(index, [chunk], [embedding([0.1])], "fingerprint"),
    ).rejects.toThrow("expected 1024");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("deletes stale chunk IDs idempotently", async () => {
    const deleteByIds = vi.fn();
    const index = { deleteByIds } as unknown as VectorizeIndex;

    await deleteChunks(index, ["old:chunk:0000"]);
    await deleteChunks(index, []);

    expect(deleteByIds).toHaveBeenCalledOnce();
    expect(deleteByIds).toHaveBeenCalledWith(["old:chunk:0000"]);
  });

  it("removes stale chunks before syncing the current document", async () => {
    const calls: string[] = [];
    const deleteByIds = vi.fn(async () => {
      calls.push("delete");
    });
    const upsert = vi.fn(async () => {
      calls.push("upsert");
    });
    const index = { deleteByIds, upsert } as unknown as VectorizeIndex;

    await syncDocumentChunks(
      index,
      [chunk.id, "blog:test:chunk:9999"],
      [chunk],
      [embedding(Array(1024).fill(0.1))],
      "fingerprint",
    );

    expect(deleteByIds).toHaveBeenCalledWith(["blog:test:chunk:9999"]);
    expect(upsert).toHaveBeenCalledOnce();
    expect(calls).toEqual(["delete", "upsert"]);
  });
});
