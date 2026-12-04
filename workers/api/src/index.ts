import type { ApiError } from "@debitsabots/shared";

export interface Env {
  GEMINI_API_KEY?: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

const worker: ExportedHandler<Env> = {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        status: "operational",
        service: "De Bits a Bots Knowledge Engine API",
      });
    }

    const error: ApiError = {
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
      },
    };
    return json(error, 404);
  },
};

export default worker;
