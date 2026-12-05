# ADR-003: Proveedor, modelo y dimensionalidad de embeddings

## Estado

Aceptado.

## Contexto

El Knowledge Engine indexa principalmente contenido técnico en español con
fragmentos de código, aunque algunos artículos pueden incluir términos en
inglés. La API se ejecuta en Cloudflare Workers y el índice se almacenará en
Cloudflare Vectorize.

Se compararon tres alternativas:

| Opción | Fortalezas | Riesgos |
|---|---|---|
| Workers AI + `@cf/baai/bge-m3` | Multilingüe, integración nativa, zero data retention, contexto largo y una sola plataforma | Dimensión fija de 1024 |
| Gemini `gemini-embedding-001` | Buena calidad multilingüe y dimensionalidad flexible 128–3072 | Segunda plataforma, clave adicional y mayor costo unitario |
| Proveedor externo | Portabilidad amplia según proveedor | Más secretos, latencia, límites y operación |

## Decisión

- Proveedor de embeddings: Cloudflare Workers AI.
- Modelo: `@cf/baai/bge-m3`.
- Dimensiones: `1024`.
- Métrica de similitud: `cosine`.
- Modelo de uso: embeddings de documentos durante ingesta y embeddings de
  consultas dentro del Worker.
- Gemini se reserva para generación de la respuesta en una fase posterior.
- El proveedor no se expone al navegador ni se incluye en variables cliente.
- Ingesta, queries y Vectorize deben usar exactamente el mismo modelo y
  dimensión. Cambiar cualquiera de ellos obliga a reconstruir el índice.

## Criterios verificados

- Cloudflare documenta BGE-M3 como multilingüe y multi-granularidad, con
  contexto de 60.000 tokens y zero data retention.
- Vectorize permite como máximo 1536 dimensiones, por lo que 1024 está dentro
  del límite.
- Workers AI evita duplicar proveedor, credenciales y operación para
  embeddings dentro del Worker.
- El corpus inicial es pequeño: cuatro artículos que producen nueve chunks con
  los límites actuales, por lo que las cuotas de almacenamiento no son un
  factor inmediato.
- OpenAI compatibility de Workers AI reduce el riesgo de acoplamiento si la
  ingesta necesita una interfaz externa.

## Consecuencias

- Un namespace/índice creado con 1024 dimensiones no puede reutilizarse con
  768 o 1536 sin recreación.
- El hash del documento identifica cambios de contenido; el modelo debe
  incluirse en los metadatos de ingestión para detectar reembeddings globales.
- Si una evaluación futura demuestra que español técnico requiere mejor
  calidad, Gemini a 768 dimensiones es el primer candidato de migración.
- Las consultas RAG no deben enviarse a otro proveedor de embeddings.

## Referencias

- [BGE-M3 en Workers AI](https://developers.cloudflare.com/workers-ai/models/bge-m3/)
- [Límites de Cloudflare Vectorize](https://developers.cloudflare.com/vectorize/platform/limits/)
- [Precios de Cloudflare Vectorize](https://developers.cloudflare.com/vectorize/platform/pricing/)
- [Embeddings Gemini](https://ai.google.dev/gemini-api/docs/embeddings)
