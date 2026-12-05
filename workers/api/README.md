# RAG API

Worker de Cloudflare para el Knowledge Engine.

## Bindings

- `AI`: Workers AI (`@cf/baai/bge-m3`).
- `RAG_INDEX`: índice `debitsabots-rag-index`.
- `CF_VERSION_METADATA`: versión del despliegue.

## Índice

- Dimensiones: `1024`
- Métrica: `cosine`
- Metadata guardada: `documentId`, `contentHash`, `embeddingFingerprint`.
- Metadata indexada para filtrado: `documentId`.

Los IDs de chunk son deterministas. `upsert` actualiza un chunk existente y la
rutina `deleteChunks` elimina IDs obsoletos después de comparar el manifiesto de
la ingesta anterior con la nueva.

## POST /query

```json
{
  "question": "¿Cómo modernizar datos de un sistema legacy sin afectar producción?",
  "topK": 5,
  "minScore": 0.35
}
```

- `question`: 8–2000 caracteres.
- `topK`: 1–12, predeterminado 5.
- `minScore`: 0–1, predeterminado 0.35.

Respuesta:

```json
{
  "answer": "Respuesta sustentada con referencias [SOURCE 1].",
  "sources": [
    {
      "documentId": "blog:article",
      "chunkId": "blog:article:chunk:0000",
      "title": "Título",
      "url": "https://pedrocarranza.com/blog/article/",
      "slug": "article",
      "heading": "Sección",
      "score": 0.82
    }
  ],
  "retrievedCount": 1,
  "model": "gemini-2.5-flash",
  "embeddingModel": "@cf/baai/bge-m3",
  "durationMs": 640
}
```

Si ningún chunk supera el umbral, la API devuelve `422`
`INSUFFICIENT_CONTEXT` sin llamar a Gemini.

`GEMINI_API_KEY` debe configurarse como secreto del Worker. El prompt, la clave
y los textos completos internos no se devuelven en errores o respuestas.
