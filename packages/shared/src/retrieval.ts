export const EMBEDDING_CONFIG = {
  provider: "workers-ai",
  model: "@cf/baai/bge-m3",
  dimensions: 1024,
  metric: "cosine",
  version: 1,
} as const;

export interface EmbeddingInput {
  chunkId: string;
  text: string;
}

export interface EmbeddingRecord extends EmbeddingInput {
  values: number[];
  model: typeof EMBEDDING_CONFIG.model;
  dimensions: typeof EMBEDDING_CONFIG.dimensions;
}

export function embeddingFingerprint(): string {
  return `${EMBEDDING_CONFIG.provider}:${EMBEDDING_CONFIG.model}:${EMBEDDING_CONFIG.dimensions}:${EMBEDDING_CONFIG.version}`;
}
