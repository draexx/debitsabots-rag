import {
  articleSourceSchema,
  type ArticleSource,
  type SourceReference,
} from "@debitsabots/shared/documents";

export function validateArticleSource(value: unknown): ArticleSource {
  return articleSourceSchema.parse(value);
}

export function describeSource(source: SourceReference): string {
  return `${source.title} (${source.url})`;
}

console.log("De Bits a Bots ingestion pipeline scaffold");
