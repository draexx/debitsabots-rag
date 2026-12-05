import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadAstroArticle, loadAstroArticles } from "./loader";

async function createContentRoot(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "rag-ingest-"));
  await mkdir(path.join(root, "legacy-post"));
  return root;
}

describe("Astro content adapter", () => {
  it("loads markdown frontmatter without indexing it as content", async () => {
    const root = await createContentRoot();
    const file = path.join(root, "legacy-post", "index.md");
    await writeFile(
      file,
      `---
title: "Datos legacy"
description: "Contenido publicable."
pubDate: 2026-01-20
tags: ["legacy", "ai"]
published: false
---

## Estrategia

Texto técnico del artículo.`,
    );

    const article = await loadAstroArticle(file, root);

    expect(article).not.toBeNull();
    expect(article?.slug).toBe("legacy-post");
    expect(article?.canonicalUrl).toBe(
      "https://pedrocarranza.com/blog/legacy-post/",
    );
    expect(article?.content).toBe(
      "## Estrategia\n\nTexto técnico del artículo.",
    );
    expect(article?.content).not.toContain("pubDate");
    expect(article?.contentHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("loads MDX files using their stable path", async () => {
    const root = await createContentRoot();
    const file = path.join(root, "knowledge-engine.mdx");
    await writeFile(
      file,
      `---
title: "Knowledge Engine"
description: "Motor técnico."
pubDate: 2026-02-01
---

# Motor

Contenido MDX.`,
    );

    const articles = await loadAstroArticles(root);

    expect(articles).toHaveLength(1);
    expect(articles[0]?.slug).toBe("knowledge-engine");
  });

  it("ignores explicit drafts but not DEV.to published=false", async () => {
    const root = await createContentRoot();
    const publishedFile = path.join(root, "legacy-post", "index.md");
    const draftFile = path.join(root, "draft-post.md");
    const base = `title: "Artículo"\ndescription: "Descripción"\npubDate: 2026-01-20`;
    await writeFile(
      publishedFile,
      `---\n${base}\npublished: false\n---\n\nPublicado en el sitio.`,
    );
    await writeFile(
      draftFile,
      `---\n${base}\ndraft: true\n---\n\nBorrador.`,
    );

    const articles = await loadAstroArticles(root);

    expect(articles.map((article) => article.slug)).toEqual(["legacy-post"]);
  });

  it("fails explicitly for invalid frontmatter", async () => {
    const root = await createContentRoot();
    const file = path.join(root, "invalid.md");
    await writeFile(file, `---\ntitle: "Sin descripción"\n---\n\nContenido.`);

    await expect(loadAstroArticle(file, root)).rejects.toThrow(
      "Invalid Astro frontmatter",
    );
  });
});
