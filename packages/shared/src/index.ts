export * from "./brand";
export * from "./retrieval";
export type {
  ArticleSource,
  ContentChunk,
  SourceReference,
} from "./documents";

export interface QueryRequest {
  question: string;
}

export interface QueryResponse {
  answer: string;
  sources: import("./documents").SourceReference[];
  model: string;
  durationMs: number;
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
