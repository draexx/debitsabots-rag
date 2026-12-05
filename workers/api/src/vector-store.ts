import {
  EMBEDDING_CONFIG,
  type ContentChunk,
} from "@debitsabots/shared";
import type { EmbeddingRecord } from "@debitsabots/shared";

export interface StoredChunkMetadata {
  documentId: string;
  chunkId: string;
  text: string;
  slug: string;
  title: string;
  canonicalUrl: string;
  heading: string;
  headingPath: string;
  contentHash: string;
  embeddingFingerprint: string;
  pubDate: string;
  [key: string]: string;
}

function chunkMetadata(
  chunk: ContentChunk,
  fingerprint: string,
): StoredChunkMetadata {
  return {
    documentId: chunk.documentId,
    chunkId: chunk.id,
    text: chunk.text,
    slug: chunk.document.slug,
    title: chunk.document.title,
    canonicalUrl: chunk.document.canonicalUrl,
    heading: chunk.heading ?? "",
    headingPath: chunk.headingPath.join(" > "),
    contentHash: chunk.document.contentHash,
    embeddingFingerprint: fingerprint,
    pubDate: chunk.document.pubDate,
  };
}

export async function upsertDocumentChunks(
  index: VectorizeIndex,
  chunks: readonly ContentChunk[],
  embeddings: readonly EmbeddingRecord[],
  fingerprint: string,
): Promise<void> {
  if (chunks.length !== embeddings.length) {
    throw new Error("Chunk and embedding counts must match");
  }

  const vectors = chunks.map((chunk, position) => {
    const embedding = embeddings[position];
    if (!embedding || embedding.chunkId !== chunk.id) {
      throw new Error(`Missing embedding for chunk ${chunk.id}`);
    }
    if (embedding.values.length !== EMBEDDING_CONFIG.dimensions) {
      throw new Error(
        `Chunk ${chunk.id} has ${embedding.values.length} dimensions; expected ${EMBEDDING_CONFIG.dimensions}`,
      );
    }

    return {
      id: chunk.id,
      values: embedding.values,
      metadata: chunkMetadata(chunk, fingerprint),
    };
  });

  if (vectors.length > 0) {
    await index.upsert(vectors);
  }
}

export async function deleteChunks(
  index: VectorizeIndex,
  chunkIds: readonly string[],
): Promise<void> {
  if (chunkIds.length > 0) {
    await index.deleteByIds([...chunkIds]);
  }
}

export async function syncDocumentChunks(
  index: VectorizeIndex,
  previousChunkIds: readonly string[],
  chunks: readonly ContentChunk[],
  embeddings: readonly EmbeddingRecord[],
  fingerprint: string,
): Promise<void> {
  const currentChunkIds = new Set(chunks.map((chunk) => chunk.id));
  const staleChunkIds = previousChunkIds.filter(
    (chunkId) => !currentChunkIds.has(chunkId),
  );

  await deleteChunks(index, staleChunkIds);
  await upsertDocumentChunks(index, chunks, embeddings, fingerprint);
}
