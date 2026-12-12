# De Bits a Bots — Knowledge Engine

[![CI](https://github.com/draexx/debitsabots-rag/actions/workflows/ci.yml/badge.svg)](https://github.com/draexx/debitsabots-rag/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/draexx/debitsabots-rag)](https://github.com/draexx/debitsabots-rag/releases)
[![License](https://img.shields.io/github/license/draexx/debitsabots-rag)](LICENSE.md)

Motor de conocimiento técnico que transforma los contenidos publicados por
**De Bits a Bots** en respuestas contextualizadas con fuentes verificables
mediante Retrieval-Augmented Generation (RAG).

> Proyecto de The Lab · creado por Pedro Carranza.

## Estado

El MVP está operativo:

- Ingesta Astro con Markdown/MDX.
- Chunking reproducible con overlap.
- Embeddings BGE-M3 en Workers AI.
- Índice Cloudflare Vectorize.
- API `/query` con Gemini y fuentes verificables.
- Retrieval Inspector desplegado.

## Arquitectura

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

## Stack

- pnpm workspaces
- TypeScript estricto
- React + Vite
- Cloudflare Workers
- Cloudflare Pages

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

### Publicación automática del blog

El workflow `.github/workflows/index-blog.yml` revisa el contenido de
`draexx.github.io/src/content/blog` cada seis horas y puede ejecutarse también
desde **Actions → Index blog content → Run workflow**. Un push a `main` que
modifique la ingesta o los contratos compartidos también activa la revisión.

Configura estos secretos en **GitHub → Settings → Secrets and variables → Actions**:

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_API_TOKEN
```

El token necesita permisos `Workers AI: Edit` y `Vectorize: Edit` sobre la cuenta
de Cloudflare. El manifiesto se conserva en la caché de GitHub Actions, por lo
que ejecuciones posteriores publican solamente artículos o fragmentos nuevos o
modificados.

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

GitHub Actions ejecuta typecheck, pruebas y build en cada push y pull request
a `main`.

## Seguridad y privacidad

- Las consultas no se guardan en una base de datos ni en analytics.
- Workers AI procesa el embedding de la pregunta con zero data retention.
- Gemini recibe la pregunta y los fragmentos recuperados exclusivamente para
  sintetizar la respuesta.
- Los secretos de producción se configuran en Cloudflare como Secrets.
- No se versionan claves, `.env` locales ni contenido privado.
- Las respuestas incluyen URLs fuente y chunks recuperados.

Consulta [`docs/privacy-and-operations.md`](./docs/privacy-and-operations.md)
para límites, terceros procesadores, retención, secretos y recuperación.

## Roadmap

La fase de release pública está documentada en
[`docs/roadmap.md`](./docs/roadmap.md). El siguiente trabajo se gestiona desde
GitHub Projects y los issues vinculados.

## Releases

Release Please agrupa commits convencionales en un Release PR. Al fusionarlo
se crea el tag, `CHANGELOG.md` y la GitHub Release:

- `feat:` → incremento minor.
- `fix:` → incremento patch.
- `feat!:` o `BREAKING CHANGE` → incremento major.

La release inicial será `v1.0.0`.

El seguimiento operativo está definido en [`docs/roadmap.md`](./docs/roadmap.md).
Las decisiones arquitectónicas futuras se documentarán como ADRs bajo
`docs/architecture/`.

## Licencia

MIT. Los nombres, logotipos y elementos visuales de De Bits a Bots y Pedro
Carranza identifican su autoría y no se consideran reutilizables por la licencia
como identidad propia de terceros.
