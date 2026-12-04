export * from "./brand";

export interface SourceReference {
  title: string;
  url: string;
  slug: string;
  score: number;
}

export interface QueryRequest {
  question: string;
}

export interface QueryResponse {
  answer: string;
  sources: SourceReference[];
  model: string;
  durationMs: number;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}
