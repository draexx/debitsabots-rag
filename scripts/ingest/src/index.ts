import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadAstroArticles } from "./loader.ts";
import { chunkArticles } from "./chunker.ts";
import {
  buildIndexPlan,
  writeManifest,
  type IndexManifest,
} from "./manifest.ts";
import {
  createCloudflarePublisher,
  type IndexPublisher,
} from "./publisher.ts";

const { values } = parseArgs({
  options: {
    "content-dir": { type: "string" },
    "max-tokens": {
      type: "string",
      default: process.env.RAG_MAX_TOKENS ?? "500",
    },
    "overlap-tokens": {
      type: "string",
      default: process.env.RAG_OVERLAP_TOKENS ?? "50",
    },
    manifest: {
      type: "string",
      default: process.env.RAG_MANIFEST_PATH ?? ".rag-index-manifest.json",
    },
    publish: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
  },
  strict: true,
  allowPositionals: false,
});

const configuredContentDir =
  values["content-dir"] ?? process.env.DRAEXX_SITE_CONTENT_DIR;

if (!configuredContentDir) {
  throw new Error(
    "Set --content-dir or DRAEXX_SITE_CONTENT_DIR to the Astro blog directory",
  );
}

const contentDir = resolve(configuredContentDir);
const manifestPath = resolve(values.manifest ?? ".rag-index-manifest.json");
const maxTokens = Number(values["max-tokens"]);
const overlapTokens = Number(values["overlap-tokens"]);
if (!Number.isInteger(maxTokens) || !Number.isInteger(overlapTokens)) {
  throw new Error("max-tokens and overlap-tokens must be integers");
}

const articles = await loadAstroArticles(contentDir);
const chunks = chunkArticles(articles, { maxTokens, overlapTokens });
let previousManifest: IndexManifest | null = null;
try {
  previousManifest = JSON.parse(
    await readFile(manifestPath, "utf8"),
  ) as IndexManifest;
} catch (error) {
  if (
    !error ||
    typeof error !== "object" ||
    !("code" in error) ||
    error.code !== "ENOENT"
  ) {
    throw error;
  }
}

const plan = buildIndexPlan(chunks, previousManifest);
const shouldPublish = values.publish && !values["dry-run"];
let publisher: IndexPublisher | null = null;

if (shouldPublish) {
  publisher = createCloudflarePublisher();
  if (plan.deleteChunkIds.length > 0) {
    await publisher.deleteChunks(plan.deleteChunkIds);
  }
  if (plan.chunksToPublish.length > 0) {
    await publisher.publishChunks(plan.chunksToPublish);
  }
  await writeManifest(manifestPath, plan.manifest);
}

console.log(
  JSON.stringify(
    {
      mode: shouldPublish ? "published" : "dry-run",
      contentDir,
      indexedArticles: articles.length,
      chunkCount: chunks.length,
      upserts: plan.chunksToPublish.length,
      deletes: plan.deleteChunkIds.length,
      manifestPath,
      fingerprint: plan.manifest.embeddingFingerprint,
      articles: articles.map((article) => ({
        id: article.id,
        slug: article.slug,
        title: article.title,
        wordCount: article.wordCount,
        contentHash: article.contentHash,
      })),
    },
    null,
    2,
  ),
);
