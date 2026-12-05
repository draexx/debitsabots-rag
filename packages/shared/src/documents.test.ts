import { describe, expect, it } from "vitest";
import {
  canonicalArticleUrl,
  chunkSchema,
  contentChunkId,
  contentDocumentId,
  sourceReferenceSchema,
} from "./documents";

const document = {
  id: "blog:legacy-data",
  slug: "legacy-data",
  title: "Datos Legacy",
  description: "Estrategias para extraer valor técnico.",
  sourcePath: "src/content/blog/legacy-data/index.md",
  canonicalUrl: "https://pedrocarranza.com/blog/legacy-data/",
  pubDate: "2026-01-20T00:00:00.000Z",
  updatedDate: null,
  tags: ["legacy", "ai"],
  language: "es" as const,
  indexable: true,
  contentHash: "a".repeat(64),
};

describe("RAG content contract", () => {
  it("builds stable document and canonical route identifiers", () => {
    expect(contentDocumentId("legacy-data")).toBe("blog:legacy-data");
    expect(contentChunkId("blog:legacy-data", 3)).toBe(
      "blog:legacy-data:chunk:0003",
    );
    expect(canonicalArticleUrl("legacy-data")).toBe(
      "https://pedrocarranza.com/blog/legacy-data/",
    );
  });

  it("validates a chunk with reproducible metadata", () => {
    const result = chunkSchema.safeParse({
      id: "blog:legacy-data:chunk:0000",
      documentId: document.id,
      ordinal: 0,
      text: "Contenido recuperable.",
      heading: "Estrategia",
      headingPath: ["Artículo", "Estrategia"],
      startOffset: 0,
      endOffset: 21,
      tokenEstimate: 5,
      document,
    });

    expect(result.success).toBe(true);
  });

  it("rejects source scores outside the retrieval range", () => {
    const result = sourceReferenceSchema.safeParse({
      documentId: document.id,
      chunkId: "blog:legacy-data:chunk:0000",
      title: document.title,
      url: document.canonicalUrl,
      slug: document.slug,
      heading: null,
      score: 1.2,
    });

    expect(result.success).toBe(false);
  });
});
