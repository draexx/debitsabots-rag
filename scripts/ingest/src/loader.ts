import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import {
  articleSourceSchema,
  canonicalArticleUrl,
  contentDocumentId,
  type ArticleSource,
} from "@debitsabots/shared/documents";
import { parseAstroFrontmatter } from "./schema.ts";

const SUPPORTED_EXTENSIONS = new Set([".md", ".mdx"]);

function slugFromPath(filePath: string, contentDir: string): string {
  const relativePath = path.relative(contentDir, filePath);
  const withoutExtension = relativePath.replace(/\.(md|mdx)$/, "");
  const parts = withoutExtension.split(path.sep);
  const filename = parts.at(-1);

  if (filename === "index") {
    parts.pop();
  }

  return parts.join("-");
}

function normalizeContent(content: string): string {
  return content
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function wordCount(content: string): number {
  return content.match(/\p{L}[\p{L}\p{N}'-]*/gu)?.length ?? 0;
}

async function findArticleFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return findArticleFiles(entryPath);
      return SUPPORTED_EXTENSIONS.has(path.extname(entry.name))
        ? [entryPath]
        : [];
    }),
  );
  return files.flat().sort();
}

export async function loadAstroArticle(
  filePath: string,
  contentDir: string,
): Promise<ArticleSource | null> {
  const raw = await readFile(filePath, "utf8");
  const parsed = matter(raw);
  const frontmatter = parseAstroFrontmatter(parsed.data, filePath);

  if (frontmatter.draft || frontmatter.status === "draft") {
    return null;
  }

  const slug = slugFromPath(filePath, contentDir);
  const content = normalizeContent(parsed.content);
  const source: ArticleSource = articleSourceSchema.parse({
    id: contentDocumentId(slug),
    slug,
    title: frontmatter.title,
    description: frontmatter.description,
    sourcePath: path
      .relative(path.dirname(contentDir), filePath)
      .split(path.sep)
      .join("/"),
    canonicalUrl: canonicalArticleUrl(slug),
    pubDate: frontmatter.pubDate.toISOString(),
    updatedDate: frontmatter.updatedDate?.toISOString() ?? null,
    tags: frontmatter.tags,
    language: "es",
    content,
    contentHash: createHash("sha256").update(content).digest("hex"),
    wordCount: wordCount(content),
    indexable: true,
  });

  return source;
}

export async function loadAstroArticles(
  contentDir: string,
): Promise<ArticleSource[]> {
  const files = await findArticleFiles(contentDir);
  const articles = await Promise.all(
    files.map((file) => loadAstroArticle(file, contentDir)),
  );
  return articles.filter((article): article is ArticleSource => article !== null);
}
