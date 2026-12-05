# Privacidad y operación

## Datos indexados

El índice se construye exclusivamente con contenido publicado en
`pedrocarranza.com/blog/`. Cada vector guarda:

- Texto público del fragmento.
- ID de documento/chunk.
- Título, slug, URL canónica y heading.
- Hash de contenido.
- Fingerprint del modelo de embeddings.
- Fecha de publicación.

No se indexan secretos, variables de entorno, contenido de repositorios
privados ni páginas que no formen parte del corpus Astro configurado.

## Consultas

El Worker no persiste preguntas del usuario en KV, D1, archivos ni analytics.
La pregunta y los chunks recuperados existen en memoria durante la ejecución
para realizar:

1. Embedding con Workers AI.
2. Búsqueda semántica con Vectorize.
3. Síntesis con Gemini.
4. Respuesta al cliente.

El sistema registra errores operativos mínimos. No registra el cuerpo de la
consulta, la respuesta generada, prompts completos ni claves.

## Proveedores

| Componente | Datos procesados | Política operativa |
|---|---|---|
| Cloudflare Workers | Pregunta, metadatos y respuesta durante la ejecución | No se implementa almacenamiento de consultas |
| Cloudflare Workers AI | Pregunta para embedding | Modelo BGE-M3 documentado con zero data retention |
| Cloudflare Vectorize | Embeddings y fragmentos del contenido público | Índice persistente controlado por el proyecto |
| Google Gemini | Pregunta + fragmentos recuperados | Solo para generación de la respuesta; no se usa para embeddings |

La política definitiva de cada proveedor externo se rige además por sus
condiciones vigentes. No se deben enviar datos personales o secretos en las
consultas.

## Secretos

- `GEMINI_API_KEY` debe existir como **Secret de producción** en el Worker
  `debitsabots-rag-api`.
- `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` se usan solamente al
  publicar embeddings desde una estación o CI confiable.
- `keep_vars: true` conserva secretos del Worker durante despliegues Git.
- Nunca agregar secretos a `wrangler.jsonc`, `.env` versionado, frontend o
  respuesta API.

## Límites

- Pregunta: 8–2000 caracteres.
- Payload: 16 KiB.
- `topK`: 1–12.
- `minScore`: 0–1.
- Rate limit: 20 consultas por 60 segundos por IP y ubicación edge.
- Generación Gemini: timeout de 15 segundos por modelo candidato.
- Chunking: máximo estimado de 500 tokens con 50 de overlap.

El Rate Limit nativo es local a la ubicación Cloudflare. Para una cuota global
estricta debe complementarse con WAF o una capa de identidad/cuota.

## Operación

### Health

```bash
curl https://api.rag.debitsabots.com/health
```

Debe devolver `status: operational`, dominio, versión y fecha de despliegue.

### Plan de ingesta

```bash
pnpm --filter @debitsabots/ingest index:plan \
  --content-dir ../draexx.github.io/src/content/blog
```

No requiere secretos ni modifica Vectorize.

### Publicación de corpus

```bash
export CLOUDFLARE_ACCOUNT_ID=...
export CLOUDFLARE_API_TOKEN=...
pnpm --filter @debitsabots/ingest index:publish \
  --content-dir ../draexx.github.io/src/content/blog
```

El comando:

1. Lee artículos.
2. Crea chunks.
3. Compara hashes con el manifiesto local.
4. Genera embeddings nuevos.
5. Elimina IDs obsoletos.
6. Hace upsert de los chunks vigentes.
7. Escribe el manifiesto local no versionado.

## Recuperación

### Worker o dominio no responde

1. Verificar `/health`.
2. Revisar Workers & Pages → Deployments.
3. Confirmar binding `RAG_INDEX`, `AI` y secret `GEMINI_API_KEY`.
4. Ejecutar `wrangler deploy --dry-run`.
5. Revisar la regla de redirección de `debitsabots.com`.

### Resultado `INSUFFICIENT_CONTEXT`

1. Comprobar el número de vectores en Vectorize.
2. Ejecutar `index:plan`.
3. Publicar el corpus si `upserts` no es cero.
4. Verificar fingerprint de embeddings.
5. Reducir temporalmente `minScore` solo para diagnóstico.

### Error de Gemini

1. Confirmar `GEMINI_API_KEY`.
2. Verificar que el proyecto Google tiene la API habilitada.
3. Revisar cuota/facturación.
4. El Worker intenta modelos de texto alternativos automáticamente.
5. Mantener la respuesta pública genérica; consultar logs privados.

### Restauración del índice

El índice se puede reconstruir desde el contenido público de Astro. Borrar o
recrear Vectorize no requiere recuperar una copia secreta:

1. Crear índice con 1024 dimensiones y `cosine`.
2. Crear metadata index `documentId`.
3. Ejecutar `index:publish` con un manifiesto vacío.
4. Verificar el conteo y una consulta de prueba.
