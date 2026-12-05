import {
  chunkSchema,
  contentChunkId,
  type ArticleSource,
  type ContentChunk,
} from "@debitsabots/shared/documents";

export interface ChunkOptions {
  maxTokens?: number;
  overlapTokens?: number;
}

interface MarkdownUnit {
  text: string;
  startOffset: number;
  endOffset: number;
  heading: string | null;
  headingPath: string[];
  tokenEstimate: number;
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function headingMatch(line: string): RegExpExecArray | null {
  return /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
}

function updateHeadingPath(
  path: string[],
  heading: RegExpExecArray,
): string[] {
  const level = heading[1]?.length ?? 0;
  const next = path.slice(0, level - 1);
  next[level - 1] = heading[2]?.trim() ?? "";
  return next.filter(Boolean);
}

function parseUnits(content: string): MarkdownUnit[] {
  const units: MarkdownUnit[] = [];
  let headingPath: string[] = [];
  let offset = 0;
  let inFence = false;
  let blockLines: string[] = [];
  let blockStart = 0;
  let blockHeading: string | null = null;
  let blockHeadingPath: string[] = [];

  const flush = () => {
    const text = blockLines.join("\n").trim();
    if (!text) {
      blockLines = [];
      return;
    }

    const startInText = content.indexOf(text, blockStart);
    const startOffset = startInText >= 0 ? startInText : blockStart;
    units.push({
      text,
      startOffset,
      endOffset: startOffset + text.length,
      heading: blockHeading,
      headingPath: blockHeadingPath,
      tokenEstimate: estimateTokens(text),
    });
    blockLines = [];
  };

  for (const line of content.split("\n")) {
    if (line.trim() === "" && !inFence) {
      flush();
      offset += line.length + 1;
      continue;
    }

    const heading = !inFence ? headingMatch(line) : null;
    if (heading) {
      flush();
      headingPath = updateHeadingPath(headingPath, heading);
      blockStart = offset;
      blockLines = [line];
      blockHeading = heading[2]?.trim() ?? null;
      blockHeadingPath = [...headingPath];
      flush();
      offset += line.length + 1;
      continue;
    }

    if (blockLines.length === 0) {
      blockStart = offset;
      blockHeading =
        headingPath.length > 0 ? (headingPath.at(-1) ?? null) : null;
      blockHeadingPath = [...headingPath];
    }

    blockLines.push(line);
    if (line.trim().startsWith("```")) {
      inFence = !inFence;
      if (!inFence) {
        flush();
      }
    }
    offset += line.length + 1;
  }

  flush();
  return units;
}

function documentMetadata(article: ArticleSource) {
  const {
    content: _content,
    contentHash,
    wordCount: _wordCount,
    ...metadata
  } = article;
  return { ...metadata, contentHash };
}

export function chunkArticle(
  article: ArticleSource,
  options: ChunkOptions = {},
): ContentChunk[] {
  const maxTokens = options.maxTokens ?? 500;
  const overlapTokens = options.overlapTokens ?? 50;

  if (maxTokens < 1) throw new Error("maxTokens must be greater than zero");
  if (overlapTokens < 0 || overlapTokens >= maxTokens) {
    throw new Error("overlapTokens must be between 0 and maxTokens - 1");
  }

  const units = parseUnits(article.content);
  const chunks: ContentChunk[] = [];
  let current: MarkdownUnit[] = [];
  let overlapOnly = false;

  const flush = (preserveOverlap = true) => {
    if (current.length === 0) return;

    const first = current[0];
    const last = current.at(-1);
    if (!first || !last) return;

    const ordinal = chunks.length;
    const text = current.map((unit) => unit.text).join("\n\n");
    const chunk = chunkSchema.parse({
      id: contentChunkId(article.id, ordinal),
      documentId: article.id,
      ordinal,
      text,
      heading: last.headingPath.at(-1) ?? null,
      headingPath: last.headingPath,
      startOffset: first.startOffset,
      endOffset: last.endOffset,
      tokenEstimate: estimateTokens(text),
      document: documentMetadata(article),
    });
    chunks.push(chunk);

    if (overlapTokens === 0 || !preserveOverlap) {
      current = [];
      overlapOnly = false;
      return;
    }

    const overlap: MarkdownUnit[] = [];
    let overlapEstimate = 0;
    for (let index = current.length - 1; index >= 0; index -= 1) {
      const unit = current[index];
      if (!unit) continue;
      if (
        overlap.length > 0 &&
        overlapEstimate + unit.tokenEstimate > overlapTokens
      ) {
        break;
      }
      overlap.unshift(unit);
      overlapEstimate += unit.tokenEstimate;
      if (overlapEstimate >= overlapTokens) break;
    }
    current = overlap;
    overlapOnly = current.length > 0;
  };

  for (const unit of units) {
    const currentTokens = current.reduce(
      (total, currentUnit) => total + currentUnit.tokenEstimate,
      0,
    );

    if (
      current.length > 0 &&
      currentTokens + unit.tokenEstimate > maxTokens
    ) {
      if (overlapOnly) {
        while (
          current.length > 0 &&
          current.reduce(
            (total, currentUnit) => total + currentUnit.tokenEstimate,
            0,
          ) +
            unit.tokenEstimate >
            maxTokens
        ) {
          current.shift();
        }
      } else {
        flush();
      }
    }

    current.push(unit);
    overlapOnly = false;

    if (unit.tokenEstimate >= maxTokens) {
      flush(false);
    }
  }
  flush(false);

  return chunks;
}

export function chunkArticles(
  articles: readonly ArticleSource[],
  options: ChunkOptions = {},
): ContentChunk[] {
  return articles.flatMap((article) => chunkArticle(article, options));
}
