import { z } from "zod";

const frontmatterSchema = z
  .object({
    title: z.string().min(1),
    description: z.string().min(1),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z.array(z.string().min(1)).default([]),
    draft: z.boolean().optional(),
    status: z.enum(["draft", "published"]).optional(),
    author: z.string().optional(),
    published: z.boolean().optional(),
    heroImage: z.string().optional(),
    cover_image: z.string().optional(),
  })
  .strict();

export function parseAstroFrontmatter(
  value: unknown,
  sourcePath: string,
): z.infer<typeof frontmatterSchema> {
  const result = frontmatterSchema.safeParse(value);
  if (!result.success) {
    throw new Error(
      `Invalid Astro frontmatter in ${sourcePath}: ${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
