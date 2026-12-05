import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadAstroArticles } from "./loader.ts";

const { values } = parseArgs({
  options: {
    "content-dir": {
      type: "string",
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

console.log(
  JSON.stringify(
    {
      contentDir,
      indexedArticles: articles.length,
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
