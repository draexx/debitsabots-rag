import { describe, expect, it } from "vitest";
import worker from "./index";

function invoke(
  request: Request,
  env: Parameters<NonNullable<typeof worker.fetch>>[1],
): Promise<Response> {
  if (!worker.fetch) throw new Error("Missing fetch handler");
  type WorkerRequest = Parameters<typeof worker.fetch>[0];
  return Promise.resolve(worker.fetch(
    request as unknown as WorkerRequest,
    env,
    {} as ExecutionContext,
  ));
}

function env(rateLimitSuccess = true) {
  return {
    QUERY_RATE_LIMITER: {
      limit: async () => ({ success: rateLimitSuccess }),
    },
  } as unknown as Parameters<NonNullable<typeof worker.fetch>>[1];
}

describe("query endpoint", () => {
  it("rejects non-POST query requests uniformly", async () => {
    const response = await invoke(
      new Request("https://api.example/query"),
      env(),
    );
    expect(response.status).toBe(405);
    expect(await response.json()).toMatchObject({
      error: { code: "METHOD_NOT_ALLOWED" },
    });
  });

  it("rejects malformed JSON before retrieval", async () => {
    const response = await invoke(
      new Request("https://api.example/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      }),
      env(),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "INVALID_JSON" },
    });
  });

  it("handles allowed CORS preflight requests", async () => {
    const response = await invoke(
      new Request("https://api.example/query", {
        method: "OPTIONS",
        headers: {
          Origin: "https://rag.debitsabots.com",
          "Access-Control-Request-Method": "POST",
        },
      }),
      env(),
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://rag.debitsabots.com",
    );
  });

  it("rejects rate-limited requests before parsing their body", async () => {
    const response = await invoke(
      new Request("https://api.example/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.10",
        },
        body: JSON.stringify({
          question: "¿Cómo modernizar un sistema legacy?",
        }),
      }),
      env(false),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
  });

  it("rejects unsupported content types", async () => {
    const response = await invoke(
      new Request("https://api.example/query", {
        method: "POST",
        body: "{}",
      }),
      env(),
    );

    expect(response.status).toBe(415);
  });

  it("rejects oversized bodies without trusting Content-Length", async () => {
    const response = await invoke(
      new Request("https://api.example/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "a".repeat(17_000) }),
      }),
      env(),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({
      error: { code: "PAYLOAD_TOO_LARGE" },
    });
  });
});
