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

describe("query endpoint", () => {
  it("rejects non-POST query requests uniformly", async () => {
    const response = await invoke(
      new Request("https://api.example/query"),
      {} as Parameters<NonNullable<typeof worker.fetch>>[1],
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
        body: "{",
      }),
      {} as Parameters<NonNullable<typeof worker.fetch>>[1],
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "INVALID_JSON" },
    });
  });
});
