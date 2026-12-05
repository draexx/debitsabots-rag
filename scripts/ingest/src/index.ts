import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadAstroArticles } from "./loader.ts";
import { chunkArticles } from "./chunker.ts";

const { values } = parseArgs({
  options: {
    "content-dir": {
      type: "string",
    },
    "max-tokens": {
      type: "string",
      default: process.env.RAG_MAX_TOKENS ?? "500",
    },
    "overlap-tokens": {
      type: "string",
      default: process.env.RAG_OVERLAP_TOKENS ?? "50",
    },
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

const articles = await loadAstroArticles(contentDir);
const maxTokens = Number(values["max-tokens"]);
const overlapTokens = Number(values["overlap-tokens"]);
if (!Number.isInteger(maxTokens) || !Number.isInteger(overlapTokens)) {
  throw new Error("max-tokens and overlap-tokens must be integers");
}
const chunks = chunkArticles(articles, { maxTokens, overlapTokens });

console.log(
  JSON.stringify(
    {
      contentDir,
      indexedArticles: articles.length,
      chunkCount: chunks.length,
      chunkOptions: { maxTokens, overlapTokens },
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
