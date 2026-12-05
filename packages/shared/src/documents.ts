import { z } from "zod";

export const articleSourceSchema = z.object({
  id: z.string().min(1),
  slug: z
    .string()
    .min(1)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1),
  description: z.string().min(1),
  sourcePath: z.string().min(1),
  canonicalUrl: z.url(),
  pubDate: z.iso.datetime(),
  updatedDate: z.iso.datetime().nullable(),
  tags: z.array(z.string().min(1)).default([]),
  language: z.literal("es"),
  content: z.string().min(1),
  contentHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/),
  wordCount: z.number().int().nonnegative(),
  indexable: z.boolean(),
});

export const chunkSchema = z.object({
  id: z.string().min(1),
  documentId: z.string().min(1),
  ordinal: z.number().int().nonnegative(),
  text: z.string().min(1),
  heading: z.string().min(1).nullable(),
  headingPath: z.array(z.string().min(1)).default([]),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().positive(),
  tokenEstimate: z.number().int().positive(),
  document: articleSourceSchema
    .omit({
      content: true,
      contentHash: true,
      wordCount: true,
    })
    .extend({
      contentHash: z
        .string()
        .regex(/^[a-f0-9]{64}$/),
    }),
});

export const sourceReferenceSchema = z.object({
  documentId: z.string().min(1),
  chunkId: z.string().min(1),
  title: z.string().min(1),
  url: z.url(),
  slug: z.string().min(1),
  heading: z.string().min(1).nullable(),
  score: z.number().min(0).max(1),
});

export type ArticleSource = z.infer<typeof articleSourceSchema>;
export type ContentChunk = z.infer<typeof chunkSchema>;
export type SourceReference = z.infer<typeof sourceReferenceSchema>;

export function canonicalArticleUrl(slug: string): string {
  return `https://pedrocarranza.com/blog/${slug}/`;
}

export function contentDocumentId(slug: string): string {
  return `blog:${slug}`;
}

export function contentChunkId(documentId: string, ordinal: number): string {
  return `${documentId}:chunk:${ordinal.toString().padStart(4, "0")}`;
}
