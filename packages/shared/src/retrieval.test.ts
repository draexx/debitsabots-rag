import { describe, expect, it } from "vitest";
import { EMBEDDING_CONFIG, embeddingFingerprint } from "./retrieval";

describe("embedding configuration", () => {
  it("keeps the selected Vectorize-compatible dimensions explicit", () => {
    expect(EMBEDDING_CONFIG).toEqual({
      provider: "workers-ai",
      model: "@cf/baai/bge-m3",
      dimensions: 1024,
      metric: "cosine",
      version: 1,
    });
  });

  it("provides a stable fingerprint for reindexing", () => {
    expect(embeddingFingerprint()).toBe(
      "workers-ai:@cf/baai/bge-m3:1024:1",
    );
  });
});
