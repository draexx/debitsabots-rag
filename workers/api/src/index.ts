import { BRAND } from "@debitsabots/shared/brand";
import {
  errorResponse,
  healthResponse,
  jsonResponse,
  type VersionMetadata,
} from "@debitsabots/api-runtime";
import {
  isQueryInputError,
  parseQueryRequest,
  runQuery,
} from "./query";

export interface Env {
  AI: Ai;
  RAG_INDEX: VectorizeIndex;
  GEMINI_API_KEY?: string;
  CF_VERSION_METADATA?: VersionMetadata;
}

const worker: ExportedHandler<Env> = {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return healthResponse(
        {
          name: "De Bits a Bots Knowledge Engine",
          shortName: "DBB Knowledge Engine",
          brand: BRAND.name,
          owner: BRAND.owner,
          ecosystem: "debitsabots.com",
          console:
            url.hostname === "api.rag.debitsabots.com"
              ? "https://rag.debitsabots.com/"
              : "https://debitsabots-rag.p-carranza.workers.dev/",
        },
        {
          request,
          ...(env.CF_VERSION_METADATA
            ? { versionMetadata: env.CF_VERSION_METADATA }
            : {}),
        },
      );
    }

    if (url.pathname === "/query") {
      if (request.method !== "POST") {
        return errorResponse("METHOD_NOT_ALLOWED", "Use POST /query", 405);
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("INVALID_JSON", "Request body must be valid JSON", 400);
      }

      try {
        const input = await parseQueryRequest(body);
        const result = await runQuery(env, input);
        if (!result) {
          return errorResponse(
            "INSUFFICIENT_CONTEXT",
            "No published sources matched the query",
            422,
          );
        }
        return jsonResponse(result);
      } catch (error) {
        if (isQueryInputError(error)) {
          return errorResponse("INVALID_QUERY", error.message, 422);
        }
        console.error("Query failed", error);
        return errorResponse("QUERY_FAILED", "Unable to complete query", 502);
      }
    }

    return errorResponse("NOT_FOUND", "Route not found", 404);
  },
};

export default worker;
