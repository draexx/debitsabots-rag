# De Bits a Bots — Knowledge Engine

Motor de conocimiento técnico que transforma los contenidos publicados por
**De Bits a Bots** en respuestas contextualizadas con fuentes verificables
mediante Retrieval-Augmented Generation (RAG).

> Proyecto de The Lab · creado por Pedro Carranza.

## Estado

La base del monorepo está preparada. La ingesta, Vectorize, Gemini y la interfaz
de consultas se implementarán en fases posteriores.

## Arquitectura prevista

```text
debitsabots-rag/
├── apps/web/           # UI React para rag.debitsabots.com
├── workers/api/        # API Worker para api.rag.debitsabots.com
├── packages/shared/    # Contratos y tokens de marca compartidos
└── scripts/ingest/     # Pipeline de extracción, chunking e indexación
```

## Dominios

- Web: `rag.debitsabots.com`
- API: `api.rag.debitsabots.com`
- Autoría: `pedrocarranza.com`

Los previews `.workers.dev` se conservan para validación técnica. Los custom
domains se configuran declarativamente desde ambos archivos `wrangler.jsonc`.

## Identidad

- **Bits**: celeste eléctrico, lógica, datos y conocimiento.
- **Bots**: naranja, automatización, creatividad y acción.
- Base: navy y blanco.
- El logo cerebral conserva la semántica hemisférica: creatividad a la
  izquierda y lógica a la derecha.

## Stack inicial

- pnpm workspaces
- TypeScript estricto
- React + Vite
- Cloudflare Workers
- Cloudflare Pages

La etapa RAG incorporará Cloudflare Vectorize, embeddings, generación
asistida y una fuente explícita por cada respuesta.

La decisión actual usa Workers AI `@cf/baai/bge-m3` a 1024 dimensiones y
similitud coseno. La justificación y los criterios de migración están en
[`ADR-003`](./docs/architecture/ADR-003-embeddings.md).
La API expone `POST /query`, valida top-k y umbral, recupera fuentes desde
Vectorize y usa Gemini únicamente para sintetizar una respuesta sustentada.

## Desarrollo

Requisitos: Node.js 22+ y pnpm 10.

```bash
pnpm install
pnpm check
pnpm build
```

Para la web:

```bash
pnpm --filter @debitsabots/web dev
```

Para inspeccionar los artículos que entrarían a la ingesta:

```bash
pnpm --filter @debitsabots/ingest ingest:inspect \
  --content-dir ../draexx.github.io/src/content/blog
```

También se puede definir `DRAEXX_SITE_CONTENT_DIR`. El adaptador procesa `.md`
y `.mdx`, excluye frontmatter del texto, acepta `draft: true` o `status: draft`
como señales de borrador y no interpreta `published` como estado de Astro.
La división usa `--max-tokens 500` y `--overlap-tokens 50` por defecto; ambos
valores pueden configurarse también con `RAG_MAX_TOKENS` y
`RAG_OVERLAP_TOKENS`.

Para revisar el plan de indexación sin secretos:

```bash
pnpm --filter @debitsabots/ingest index:plan \
  --content-dir ../draexx.github.io/src/content/blog
```

Para publicar embeddings:

```bash
export CLOUDFLARE_ACCOUNT_ID=...
export CLOUDFLARE_API_TOKEN=...
pnpm --filter @debitsabots/ingest index:publish \
  --content-dir ../draexx.github.io/src/content/blog
```

El manifiesto local `.rag-index-manifest.json` evita reembeddear chunks sin
cambios. No se versiona ni se imprime en logs sensibles.

El Worker API declara los bindings `AI` y `RAG_INDEX`. El índice
`debitsabots-rag-index` usa 1024 dimensiones y métrica coseno. Cada vector
conserva `documentId`, `contentHash` y `embeddingFingerprint`; `documentId`
es el metadata index habilitado para filtrado.

Para recrearlo manualmente en otra cuenta:

```bash
pnpm dlx wrangler --config workers/api/wrangler.jsonc \
  vectorize create debitsabots-rag-index \
  --dimensions=1024 --metric=cosine
```

## Calidad

```bash
pnpm check
pnpm test
pnpm build
```

GitHub Actions ejecuta ambas validaciones en cada push y pull request a `main`.

## Seguridad y privacidad

- Los secretos de producción se configuran en Cloudflare como Secrets.
- No se versionan claves, `.env` locales ni contenido privado.
- Las respuestas deberán incluir URLs fuente.
- Las consultas no se almacenarán sin una decisión explícita y documentada.

## Próximas fases

1. Ingesta idempotente de `src/content/blog/`.
2. Frontmatter, chunking y metadatos estables.
3. Embeddings y upsert en Vectorize.
4. Endpoint `/query` con filtros y umbrales configurables.
5. Retrieval Inspector y fuentes verificables.
6. Despliegues independientes de Web y API desde este monorepo.

El seguimiento operativo está definido en [`docs/roadmap.md`](./docs/roadmap.md).
Las decisiones arquitectónicas futuras se documentarán como ADRs bajo
`docs/architecture/`.

## Licencia

MIT. Los nombres, logotipos y elementos visuales de De Bits a Bots y Pedro
Carranza identifican su autoría y no se consideran reutilizables por la licencia
como identidad propia de terceros.
