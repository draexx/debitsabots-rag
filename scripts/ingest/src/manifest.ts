import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { embeddingFingerprint } from "@debitsabots/shared/retrieval";
import type { ContentChunk } from "@debitsabots/shared/documents";
import { z } from "zod";

const manifestEntrySchema = z.object({
  chunkId: z.string().min(1),
  documentId: z.string().min(1),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
});

export const indexManifestSchema = z.object({
  version: z.literal(1),
  embeddingFingerprint: z.string().min(1),
  chunks: z.array(manifestEntrySchema),
  updatedAt: z.iso.datetime(),
});

export type IndexManifest = z.infer<typeof indexManifestSchema>;

export interface IndexPlan {
  chunksToPublish: ContentChunk[];
  deleteChunkIds: string[];
  manifest: IndexManifest;
}

export function buildIndexPlan(
  chunks: readonly ContentChunk[],
  previousManifest: IndexManifest | null,
  now = new Date(),
): IndexPlan {
  const previous = previousManifest
    ? indexManifestSchema.parse(previousManifest)
    : null;
  const fingerprint = embeddingFingerprint();
  const sameEmbedding = previous?.embeddingFingerprint === fingerprint;
  const previousById = new Map(
    previous?.chunks.map((entry) => [entry.chunkId, entry]) ?? [],
  );
  const currentById = new Set(chunks.map((chunk) => chunk.id));

  const chunksToPublish = chunks.filter((chunk) => {
    const previousChunk = previousById.get(chunk.id);
    return (
      !sameEmbedding ||
      !previousChunk ||
      previousChunk.contentHash !== chunk.document.contentHash
    );
  });
  const deleteChunkIds =
    previous?.chunks
      .filter((entry) => !currentById.has(entry.chunkId))
      .map((entry) => entry.chunkId) ?? [];

  return {
    chunksToPublish,
    deleteChunkIds,
    manifest: {
      version: 1,
      embeddingFingerprint: fingerprint,
      chunks: chunks.map((chunk) => ({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        contentHash: chunk.document.contentHash,
      })),
      updatedAt: now.toISOString(),
    },
  };
}

export async function writeManifest(
  manifestPath: string,
  manifest: IndexManifest,
): Promise<void> {
  await mkdir(path.dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}
