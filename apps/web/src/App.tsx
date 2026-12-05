import { BRAND } from "@debitsabots/shared/brand";
import type {
  ApiError,
  HealthResponse,
  QueryResponse,
} from "@debitsabots/shared";
import { useEffect, useState } from "react";

const API_URL =
  import.meta.env.VITE_API_URL ??
  "https://api.rag.debitsabots.com";

type RuntimeStatus = "loading" | "operational" | "unavailable";

function formatScore(score: number): string {
  return `${Math.round(score * 100)}%`;
}

function errorMessage(value: unknown): string {
  if (
    value &&
    typeof value === "object" &&
    "error" in value &&
    value.error &&
    typeof value.error === "object" &&
    "message" in value.error &&
    typeof value.error.message === "string"
  ) {
    return value.error.message;
  }
  return "No fue posible completar la consulta.";
}

export function App() {
  const [question, setQuestion] = useState(
    "¿Cómo puedo modernizar un sistema legacy sin afectar la operación?",
  );
  const [topK, setTopK] = useState(5);
  const [minScore, setMinScore] = useState(0.35);
  const [runtimeStatus, setRuntimeStatus] =
    useState<RuntimeStatus>("loading");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [response, setResponse] = useState<QueryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/health`, { signal: controller.signal })
      .then(async (result) => {
        if (!result.ok) throw new Error(`HTTP ${result.status}`);
        const value = (await result.json()) as HealthResponse;
        setHealth(value);
        setRuntimeStatus("operational");
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setRuntimeStatus("unavailable");
      });

    return () => controller.abort();
  }, []);

  async function submitQuery() {
    if (!question.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const result = await fetch(`${API_URL}/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.trim(), topK, minScore }),
      });
      const value: QueryResponse | ApiError = await result.json();
      if (!result.ok) {
        throw new Error(errorMessage(value));
      }
      setResponse(value as QueryResponse);
    } catch (caught) {
      setResponse(null);
      setError(caught instanceof Error ? caught.message : "Consulta fallida.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="De Bits a Bots Knowledge Engine">
          <img
            src="/icon-brain.svg"
            alt=""
            className="h-full w-full object-contain"
            aria-hidden="true"
          />
          <span>
            <strong>{BRAND.name}</strong>
            <small>Knowledge Engine</small>
          </span>
        </a>
        <div className={`runtime runtime-${runtimeStatus}`}>
          <span />
          <b>{runtimeStatus === "operational" ? "Runtime online" : runtimeStatus}</b>
          <small>{health?.service.version ?? "checking"}</small>
        </div>
      </header>

      <section className="intro">
        <div>
          <p className="eyebrow">RAG · Retrieval Inspector</p>
          <h1>
            De conocimiento técnico a{" "}
            <span>respuestas verificables.</span>
          </h1>
          <p className="lede">
            Consulta el corpus de De Bits a Bots y audita qué fuentes,
            fragmentos y scores sustentan cada respuesta.
          </p>
        </div>
        <div className="system-card">
          <p>System_Status</p>
          <strong>{health?.status ?? "INITIALIZING"}</strong>
          <dl>
            <div>
              <dt>API</dt>
              <dd>{new URL(API_URL).hostname}</dd>
            </div>
            <div>
              <dt>Brand</dt>
              <dd>{health?.service.brand ?? BRAND.name}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="workspace">
        <div className="query-panel panel">
          <div className="panel-heading">
            <div>
              <p className="section-label">Input</p>
              <h2>Consulta técnica</h2>
            </div>
            <span className="keyboard-hint">POST /query</span>
          </div>
          <label htmlFor="question">Pregunta</label>
          <textarea
            id="question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            rows={7}
            maxLength={2000}
            placeholder="Escribe una pregunta sobre arquitectura, legacy, IA o automatización..."
          />
          <div className="query-settings">
            <label>
              <span>Top K</span>
              <input
                type="number"
                min={1}
                max={12}
                value={topK}
                onChange={(event) => setTopK(Number(event.target.value))}
              />
            </label>
            <label>
              <span>Score mínimo</span>
              <input
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={minScore}
                onChange={(event) => setMinScore(Number(event.target.value))}
              />
            </label>
            <span className="character-count">{question.length}/2000</span>
          </div>
          <button
            type="button"
            className="query-button"
            disabled={loading || question.trim().length < 8}
            onClick={() => void submitQuery()}
          >
            {loading ? "Consultando..." : "Ejecutar retrieval"}
            <span>→</span>
          </button>
        </div>

        <div className="answer-panel panel">
          <div className="panel-heading">
            <div>
              <p className="section-label">Output</p>
              <h2>Respuesta sustentada</h2>
            </div>
            {response && <span className="latency">{response.durationMs} ms</span>}
          </div>
          {loading ? (
            <div className="loading-state">
              <span />
              <p>Consultando Vectorize y sintetizando fuentes...</p>
            </div>
          ) : error ? (
            <div className="error-state">
              <b>Query interrupted</b>
              <p>{error}</p>
            </div>
          ) : response ? (
            <>
              <div className="answer-text">{response.answer}</div>
              <div className="model-row">
                <span>{response.model}</span>
                <span>{response.embeddingModel}</span>
                <span>{response.retrievedCount} chunks</span>
              </div>
              <h3>Fuentes citadas</h3>
              <div className="sources">
                {response.sources.map((source, index) => (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    key={source.chunkId}
                  >
                    <span className="source-index">SOURCE {index + 1}</span>
                    <b>{source.title}</b>
                    <small>{source.heading ?? "Artículo"}</small>
                    <em>{formatScore(source.score)}</em>
                  </a>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state">
              <span>DBB</span>
              <p>
                Ejecuta una consulta para inspeccionar la recuperación y las
                fuentes utilizadas.
              </p>
            </div>
          )}
        </div>
      </section>

      {response && (
        <section className="retrieval-panel panel">
          <div className="panel-heading">
            <div>
              <p className="section-label">Retrieval Inspector</p>
              <h2>Fragmentos recuperados</h2>
            </div>
            <span className="keyboard-hint">{response.retrieved.length} matches</span>
          </div>
          <div className="chunks">
            {response.retrieved.map((chunk, index) => (
              <article key={chunk.chunkId}>
                <div className="chunk-topline">
                  <span>#{index + 1} · {chunk.heading ?? "Sin sección"}</span>
                  <b>{formatScore(chunk.score)}</b>
                </div>
                <h3>{chunk.title}</h3>
                <p>{chunk.text}</p>
                <code>{chunk.chunkId}</code>
              </article>
            ))}
          </div>
        </section>
      )}

      <footer>
        <span>DE BITS A BOTS · Knowledge Engine</span>
        <a href="https://pedrocarranza.com">A project by Pedro Carranza</a>
      </footer>
    </main>
  );
}
