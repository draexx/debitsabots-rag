import {
  EMBEDDING_CONFIG,
  embeddingFingerprint,
  type EmbeddingRecord,
} from "@debitsabots/shared/retrieval";
import type { ContentChunk } from "@debitsabots/shared/documents";

const BATCH_SIZE = 10;

interface CloudflarePublisherOptions {
  accountId: string;
  apiToken: string;
  indexName: string;
}

interface CloudflareResponse<T> {
  success: boolean;
  errors?: Array<{ message?: string }>;
  result: T;
}

interface WorkersAiResult {
  shape: number[];
  data: number[][];
}

export interface IndexPublisher {
  publishChunks(chunks: readonly ContentChunk[]): Promise<void>;
  deleteChunks(chunkIds: readonly string[]): Promise<void>;
}

function requireEnvironment(): CloudflarePublisherOptions {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  const indexName =
    process.env.CLOUDFLARE_VECTORIZE_INDEX ?? "debitsabots-rag-index";

  if (!accountId || !apiToken) {
    throw new Error(
      "Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to publish",
    );
  }
  return { accountId, apiToken, indexName };
}

async function requestCloudflare<T>(
  url: string,
  token: string,
  init: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });
  const payload = (await response.json()) as CloudflareResponse<T>;
  if (!response.ok || !payload.success) {
    throw new Error(
      payload.errors
        ?.map((error) => error.message)
        .filter(Boolean)
        .join("; ") || `Cloudflare API returned HTTP ${response.status}`,
    );
  }
  return payload.result;
}

async function embedBatch(
  options: CloudflarePublisherOptions,
  chunks: readonly ContentChunk[],
): Promise<EmbeddingRecord[]> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${options.accountId}/ai/run/${EMBEDDING_CONFIG.model}`;
  const result = await requestCloudflare<WorkersAiResult>(
    url,
    options.apiToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: chunks.map((chunk) => chunk.text) }),
    },
  );

  if (
    result.data.length !== chunks.length ||
    result.data.some(
      (values) => values.length !== EMBEDDING_CONFIG.dimensions,
    )
  ) {
    throw new Error(
      `Workers AI returned an invalid embedding batch; expected ${chunks.length} vectors with ${EMBEDDING_CONFIG.dimensions} dimensions`,
    );
  }

  return chunks.map((chunk, index) => {
    const values = result.data[index];
    if (!values) throw new Error(`Workers AI omitted embedding for ${chunk.id}`);
    return {
      chunkId: chunk.id,
      text: chunk.text,
      values,
      model: EMBEDDING_CONFIG.model,
      dimensions: EMBEDDING_CONFIG.dimensions,
    };
  });
}

function vectorRecord(
  chunk: ContentChunk,
  embedding: EmbeddingRecord,
): Record<string, unknown> {
  return {
    id: chunk.id,
    values: embedding.values,
    metadata: {
      documentId: chunk.documentId,
      chunkId: chunk.id,
      slug: chunk.document.slug,
      title: chunk.document.title,
      canonicalUrl: chunk.document.canonicalUrl,
      text: chunk.text,
      heading: chunk.heading ?? "",
      headingPath: chunk.headingPath.join(" > "),
      contentHash: chunk.document.contentHash,
      embeddingFingerprint: embeddingFingerprint(),
      pubDate: chunk.document.pubDate,
    },
  };
}

export function createCloudflarePublisher(): IndexPublisher {
  const options = requireEnvironment();
  const baseUrl = `https://api.cloudflare.com/client/v4/accounts/${options.accountId}/vectorize/v2/indexes/${options.indexName}`;

  return {
    async publishChunks(chunks) {
      for (let offset = 0; offset < chunks.length; offset += BATCH_SIZE) {
        const batch = chunks.slice(offset, offset + BATCH_SIZE);
        const embeddings = await embedBatch(options, batch);
        const ndjson = batch
          .map((chunk, index) => {
            const embedding = embeddings[index];
            if (!embedding) {
              throw new Error(`Missing embedding for ${chunk.id}`);
            }
            return JSON.stringify(vectorRecord(chunk, embedding));
          })
          .join("\n");
        const form = new FormData();
        form.set(
          "vectors",
          new Blob([ndjson], { type: "application/x-ndjson" }),
          "vectors.ndjson",
        );
        await requestCloudflare(`${baseUrl}/upsert`, options.apiToken, {
          method: "POST",
          body: form,
        });
      }
    },
    async deleteChunks(chunkIds) {
      if (chunkIds.length === 0) return;
      await requestCloudflare(`${baseUrl}/delete_by_ids`, options.apiToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: chunkIds }),
      });
    },
  };
}
