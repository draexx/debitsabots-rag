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
