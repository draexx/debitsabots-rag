import type { ApiError, HealthResponse } from "@debitsabots/shared";

export interface VersionMetadata {
  id: string;
  tag: string;
  timestamp: string;
}

export interface ServiceIdentity {
  name: string;
  shortName: string;
  brand: string;
  owner: string;
  ecosystem: string;
  console: string;
}

export interface RuntimeContext {
  request: Request;
  versionMetadata?: VersionMetadata;
}

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-DeBitsABots-Service": "knowledge-engine-api",
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
    },
  });
}

export function withHeaders(
  response: Response,
  headers: HeadersInit,
): Response {
  const next = new Response(response.body, response);
  const additions = new Headers(headers);
  additions.forEach((value, key) => next.headers.set(key, value));
  return next;
}

export function errorResponse(
  code: string,
  message: string,
  status: number,
): Response {
  const error: ApiError = {
    error: {
      code,
      message,
    },
  };
  return jsonResponse(error, status);
}

export function healthResponse(
  identity: ServiceIdentity,
  context: RuntimeContext,
): Response {
  const url = new URL(context.request.url);
  const response: HealthResponse = {
    service: {
      ...identity,
      endpoint: `${url.origin}/`,
      version:
        context.versionMetadata?.tag ||
        context.versionMetadata?.id ||
        "development",
      deployedAt: context.versionMetadata?.timestamp || null,
    },
    status: "operational",
    updatedAt: new Date().toISOString(),
  };
  return jsonResponse(response);
}
