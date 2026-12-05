export * from "./brand";
export * from "./retrieval";
export type {
  ArticleSource,
  ContentChunk,
  SourceReference,
} from "./documents";

export interface QueryRequest {
  question: string;
  topK?: number;
  minScore?: number;
}

export interface QueryResponse {
  answer: string;
  sources: import("./documents").SourceReference[];
  retrieved: RetrievedChunkPreview[];
  retrievedCount: number;
  model: string;
  embeddingModel: string;
  durationMs: number;
}

export interface RetrievedChunkPreview {
  chunkId: string;
  documentId: string;
  title: string;
  heading: string | null;
  text: string;
  score: number;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

export interface HealthResponse {
  service: {
    name: string;
    shortName: string;
    brand: string;
    owner: string;
    ecosystem: string;
    console: string;
    endpoint: string;
    version: string;
    deployedAt: string | null;
  };
  status: "operational";
  updatedAt: string;
}
