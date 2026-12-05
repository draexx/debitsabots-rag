import {
  EMBEDDING_CONFIG,
  type QueryRequest,
  type QueryResponse,
  type SourceReference,
} from "@debitsabots/shared";
import { z } from "zod";
import type { StoredChunkMetadata } from "./vector-store";

const MAX_QUESTION_LENGTH = 2_000;
const DEFAULT_TOP_K = 5;
const DEFAULT_MIN_SCORE = 0.35;
const MAX_TOP_K = 12;
const DEFAULT_GENERATION_MODEL = "gemini-flash-latest";
let activeGenerationModel = DEFAULT_GENERATION_MODEL;

const queryRequestSchema = z.object({
  question: z.string().trim().min(8).max(MAX_QUESTION_LENGTH),
  topK: z.number().int().min(1).max(MAX_TOP_K).default(DEFAULT_TOP_K),
  minScore: z.number().min(0).max(1).default(DEFAULT_MIN_SCORE),
});

interface QueryEnv {
  AI: Ai;
  RAG_INDEX: VectorizeIndex;
  GEMINI_API_KEY?: string;
}

interface RetrievedChunk {
  score: number;
  metadata: StoredChunkMetadata;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

interface GeminiModelsResponse {
  models?: Array<{
    name?: string;
    supportedGenerationMethods?: string[];
  }>;
}

export async function parseQueryRequest(body: unknown): Promise<QueryRequest> {
  const parsed = queryRequestSchema.safeParse(body);
  if (!parsed.success) {
    throw new QueryInputError(z.prettifyError(parsed.error));
  }
  return parsed.data;
}

export class QueryInputError extends Error {}

export function isQueryInputError(error: unknown): error is QueryInputError {
  return error instanceof QueryInputError;
}

function parseEmbeddingOutput(value: unknown): number[] {
  if (!value || typeof value !== "object") {
    throw new Error("Workers AI returned an invalid embedding response");
  }

  const data = (value as { data?: unknown }).data;
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error("Workers AI returned no embedding vector");
  }

  const values = data[0];
  if (
    values.length !== EMBEDDING_CONFIG.dimensions ||
    !values.every((value) => typeof value === "number" && Number.isFinite(value))
  ) {
    throw new Error(
      `Workers AI must return ${EMBEDDING_CONFIG.dimensions} finite dimensions`,
    );
  }
  return values;
}

async function embedQuestion(env: QueryEnv, question: string): Promise<number[]> {
  const output: unknown = await env.AI.run(EMBEDDING_CONFIG.model, {
    text: [question],
  });
  return parseEmbeddingOutput(output);
}

async function retrieveChunks(
  env: QueryEnv,
  vector: readonly number[],
  topK: number,
  minScore: number,
): Promise<RetrievedChunk[]> {
  const result = await env.RAG_INDEX.query([...vector], {
    topK,
    returnMetadata: "all",
  });

  return result.matches
    .filter((match) => match.score >= minScore && match.metadata)
    .map((match) => ({
      score: match.score,
      metadata: match.metadata as unknown as StoredChunkMetadata,
    }));
}

function contextPrompt(question: string, chunks: RetrievedChunk[]): string {
  const context = chunks
    .map(
      (chunk, index) =>
        `[SOURCE ${index + 1}]\nTitle: ${chunk.metadata.title}\nURL: ${chunk.metadata.canonicalUrl}\nHeading: ${chunk.metadata.heading || "Sin sección"}\nContent:\n${chunk.metadata.text}`,
    )
    .join("\n\n");

  return [
    "Responde en español con precisión técnica y tono profesional.",
    "Usa exclusivamente el contexto proporcionado. No inventes datos.",
    "Si el contexto no permite responder, dilo explícitamente.",
    "Incluye citas como [SOURCE 1], [SOURCE 2] después de las afirmaciones.",
    `Pregunta: ${question}`,
    `Contexto:\n${context}`,
  ].join("\n\n");
}

async function generateAnswer(
  env: QueryEnv,
  question: string,
  chunks: RetrievedChunk[],
): Promise<{ answer: string; model: string }> {
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  const apiKey = env.GEMINI_API_KEY;

  const generate = (model: string) =>
    fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: contextPrompt(question, chunks) }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 800,
          thinkingConfig: {
            thinkingBudget: 0,
          },
        },
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );

  let model = activeGenerationModel;
  let response: Response | null = null;
  try {
    response = await generate(model);
  } catch {
    response = null;
  }
  if (!response || response.status === 404) {
    const candidates = await discoverGenerationModels(apiKey, model);
    for (const candidate of candidates.slice(0, 5)) {
      model = candidate;
      try {
        response = await generate(model);
        if (response.ok) {
          activeGenerationModel = model;
          break;
        }
        if (response.status !== 404) break;
      } catch {
        response = null;
      }
    }
  }

  if (!response?.ok) {
    console.error("Gemini generation unavailable", {
      status: response?.status ?? 0,
      model,
    });
    throw new Error(`Gemini returned HTTP ${response?.status ?? "timeout"}`);
  }

  const payload = (await response.json()) as GeminiResponse;
  const answer = payload.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim();
  if (!answer) throw new Error("Gemini returned no answer");
  return { answer, model };
}

async function discoverGenerationModels(
  apiKey: string,
  failedModel: string,
): Promise<string[]> {
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models",
    {
      headers: { "x-goog-api-key": apiKey },
    },
  );
  if (!response.ok) {
    throw new Error(`Gemini model discovery returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as GeminiModelsResponse;
  const names = (payload.models ?? [])
    .filter((model) =>
      model.supportedGenerationMethods?.includes("generateContent"),
    )
    .map((model) => model.name?.replace(/^models\//, ""))
    .filter(
      (name): name is string =>
        !!name &&
        name.startsWith("gemini-") &&
        !/(?:tts|audio|image|live|vision)/i.test(name),
    );
  const candidates = Array.from(new Set(names))
    .filter((name) => name !== failedModel)
    .sort((a, b) => modelPriority(b) - modelPriority(a));

  if (candidates.length === 0) {
    throw new Error("No Gemini model supporting generateContent is available");
  }
  return candidates;
}

function modelPriority(name: string): number {
  let score = 0;
  if (name.includes("flash")) score += 100;
  if (name.includes("2.5")) score += 20;
  if (name.includes("2.0")) score += 35;
  if (!name.includes("preview")) score += 10;
  if (!name.includes("lite")) score += 5;
  return score;
}

function publicSources(chunks: RetrievedChunk[]): SourceReference[] {
  return chunks.map((chunk) => ({
    documentId: chunk.metadata.documentId,
    chunkId: chunk.metadata.chunkId,
    title: chunk.metadata.title,
    url: chunk.metadata.canonicalUrl,
    slug: chunk.metadata.slug,
    heading: chunk.metadata.heading || null,
    score: chunk.score,
  }));
}

export async function runQuery(
  env: QueryEnv,
  input: QueryRequest,
): Promise<QueryResponse | null> {
  const startedAt = Date.now();
  const vector = await embedQuestion(env, input.question);
  const chunks = await retrieveChunks(
    env,
    vector,
    input.topK ?? DEFAULT_TOP_K,
    input.minScore ?? DEFAULT_MIN_SCORE,
  );
  if (chunks.length === 0) return null;

  const generated = await generateAnswer(env, input.question, chunks);
  return {
    answer: generated.answer,
    sources: publicSources(chunks),
    retrieved: chunks.map((chunk) => ({
      chunkId: chunk.metadata.chunkId,
      documentId: chunk.metadata.documentId,
      title: chunk.metadata.title,
      heading: chunk.metadata.heading || null,
      text: chunk.metadata.text,
      score: chunk.score,
    })),
    retrievedCount: chunks.length,
    model: generated.model,
    embeddingModel: EMBEDDING_CONFIG.model,
    durationMs: Date.now() - startedAt,
  };
}

export const queryDefaults = {
  maxQuestionLength: MAX_QUESTION_LENGTH,
  topK: DEFAULT_TOP_K,
  minScore: DEFAULT_MIN_SCORE,
  maxTopK: MAX_TOP_K,
} as const;
