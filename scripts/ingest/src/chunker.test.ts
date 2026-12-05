import { describe, expect, it } from "vitest";
import type { ArticleSource } from "@debitsabots/shared/documents";
import { chunkArticle } from "./chunker";

function article(content: string): ArticleSource {
  return {
    id: "blog:test",
    slug: "test",
    title: "Artículo de prueba",
    description: "Contrato de chunking.",
    sourcePath: "blog/test/index.md",
    canonicalUrl: "https://pedrocarranza.com/blog/test/",
    pubDate: "2026-01-01T00:00:00.000Z",
    updatedDate: null,
    tags: ["test"],
    language: "es",
    content,
    contentHash: "a".repeat(64),
    wordCount: content.split(/\s+/).length,
    indexable: true,
  };
}

describe("Markdown chunking", () => {
  it("returns one deterministic chunk for a short article", () => {
    const source = article("# Título\n\nTexto breve.");

    const first = chunkArticle(source);
    const second = chunkArticle(source);

    expect(first).toEqual(second);
    expect(first).toHaveLength(1);
    expect(first[0]?.headingPath).toEqual(["Título"]);
  });

  it("uses configurable size and preserves hierarchical heading context", () => {
    const source = article(
      [
        "# Raíz",
        "",
        "Primer párrafo suficientemente largo.",
        "",
        "Segundo párrafo suficientemente largo.",
        "",
        "## Detalle",
        "",
        "Tercer párrafo suficientemente largo.",
      ].join("\n"),
    );

    const chunks = chunkArticle(source, {
      maxTokens: 20,
      overlapTokens: 5,
    });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.some((chunk) => chunk.headingPath.join("/") === "Raíz/Detalle"))
      .toBe(true);
    expect(chunks.every((chunk) => chunk.id.includes("blog:test:chunk:"))).toBe(
      true,
    );
  });

  it("repeats complete units as overlap without generating empty chunks", () => {
    const source = article(
      [
        "## Sección",
        "",
        "Primer párrafo con contexto compartido.",
        "",
        "Segundo párrafo con contenido independiente.",
        "",
        "Tercer párrafo con más información.",
      ].join("\n"),
    );

    const chunks = chunkArticle(source, {
      maxTokens: 16,
      overlapTokens: 8,
    });

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeGreaterThan(0);
      expect(chunk.endOffset).toBeGreaterThan(chunk.startOffset);
    }
    expect(
      chunks.slice(1).every((chunk) =>
        chunks
          .slice(0, chunks.indexOf(chunk))
          .some((previous) =>
            previous.text
              .split("\n\n")
              .some((unit) => chunk.text.includes(unit)),
          ),
      ),
    ).toBe(true);
  });

  it("keeps fenced code blocks intact", () => {
    const code = [
      "```ts",
      "export const value = {",
      '  name: "rag",',
      '  status: "ready",',
      "};",
      "```",
    ].join("\n");
    const source = article(`# Código\n\n${code}`);
    const chunks = chunkArticle(source, {
      maxTokens: 2,
      overlapTokens: 0,
    });

    const combined = chunks.map((chunk) => chunk.text).join("\n");
    expect(combined).toContain(code);
    expect(chunks.some((chunk) => chunk.text.includes("```ts"))).toBe(true);
    expect(chunks.some((chunk) => chunk.text.includes("export const value"))).toBe(true);
  });
});
