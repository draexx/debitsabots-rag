import { BRAND } from "@debitsabots/shared/brand";
import {
  errorResponse,
  healthResponse,
  type VersionMetadata,
} from "@debitsabots/api-runtime";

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

    return errorResponse("NOT_FOUND", "Route not found", 404);
  },
};

export default worker;
