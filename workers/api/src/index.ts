import { BRAND } from "@debitsabots/shared/brand";
import {
  errorResponse,
  healthResponse,
  jsonResponse,
  withHeaders,
  type VersionMetadata,
} from "@debitsabots/api-runtime";
import {
  isQueryInputError,
  parseQueryRequest,
  runQuery,
} from "./query";

interface RateLimitBinding {
  limit(input: { key: string; delta?: number }): Promise<{ success: boolean }>;
}

const ALLOWED_ORIGINS = new Set([
  "https://rag.debitsabots.com",
  "https://debitsabots-rag.p-carranza.workers.dev",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const MAX_QUERY_BODY_BYTES = 16_384;

export interface Env {
  AI: Ai;
  RAG_INDEX: VectorizeIndex;
  QUERY_RATE_LIMITER: RateLimitBinding;
  GEMINI_API_KEY?: string;
  CF_VERSION_METADATA?: VersionMetadata;
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  return origin && ALLOWED_ORIGINS.has(origin)
    ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        Vary: "Origin",
      }
    : { Vary: "Origin" };
}

function applyCors(request: Request, response: Response): Response {
  return withHeaders(response, corsHeaders(request));
}

async function enforceQueryLimits(
  request: Request,
  env: Env,
): Promise<Response | null> {
  const contentType = request.headers.get("Content-Type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return applyCors(
      request,
      errorResponse(
        "UNSUPPORTED_MEDIA_TYPE",
        "Content-Type must be application/json",
        415,
      ),
    );
  }

  const declaredLength = Number(request.headers.get("Content-Length") ?? 0);
  if (declaredLength > MAX_QUERY_BODY_BYTES) {
    return applyCors(
      request,
      errorResponse("PAYLOAD_TOO_LARGE", "Query payload is too large", 413),
    );
  }

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const { success } = await env.QUERY_RATE_LIMITER.limit({ key: `query:${ip}` });
  if (!success) {
    const response = errorResponse(
      "RATE_LIMITED",
      "Too many query requests; try again later",
      429,
    );
    return applyCors(
      request,
      withHeaders(response, { "Retry-After": "60" }),
    );
  }
  return null;
}

async function parseJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_QUERY_BODY_BYTES) {
    throw new PayloadTooLargeError();
  }
  return JSON.parse(text) as unknown;
}

class PayloadTooLargeError extends Error {}

const worker: ExportedHandler<Env> = {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS" && url.pathname === "/query") {
      return applyCors(
        request,
        new Response(null, { status: 204 }),
      );
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return applyCors(request, healthResponse(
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
      ));
    }

    if (url.pathname === "/query") {
      if (request.method !== "POST") {
        return applyCors(
          request,
          errorResponse("METHOD_NOT_ALLOWED", "Use POST /query", 405),
        );
      }

      const limitResponse = await enforceQueryLimits(request, env);
      if (limitResponse) {
        return limitResponse;
      }

      let body: unknown;
      try {
        body = await parseJsonBody(request);
      } catch (error) {
        if (error instanceof PayloadTooLargeError) {
          return applyCors(
            request,
            errorResponse("PAYLOAD_TOO_LARGE", "Query payload is too large", 413),
          );
        }
        return applyCors(
          request,
          errorResponse("INVALID_JSON", "Request body must be valid JSON", 400),
        );
      }

      try {
        const input = await parseQueryRequest(body);
        const result = await runQuery(env, input);
        if (!result) {
          return applyCors(request, errorResponse(
            "INSUFFICIENT_CONTEXT",
            "No published sources matched the query",
            422,
          ));
        }
        return applyCors(request, jsonResponse(result));
      } catch (error) {
        if (isQueryInputError(error)) {
          return applyCors(
            request,
            errorResponse("INVALID_QUERY", error.message, 422),
          );
        }
        console.error("Query failed", error);
        return applyCors(
          request,
          errorResponse("QUERY_FAILED", "Unable to complete query", 502),
        );
      }
    }

    return applyCors(
      request,
      errorResponse("NOT_FOUND", "Route not found", 404),
    );
  },
};

export default worker;
