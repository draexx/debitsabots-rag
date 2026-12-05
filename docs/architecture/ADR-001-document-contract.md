# ADR-001: Contrato de documentos, chunks y citas

## Estado

Aceptado.

## Contexto

El RAG debe indexar contenido del blog Astro de forma reproducible, presentar
citas verificables y detectar cambios de contenido sin depender del contenido
de un embedding. Los artículos actuales contienen frontmatter adicional como
`author`, `published` y `cover_image`, pero el schema público de Astro no usa
`published` para excluirlos.

## Decisión

- La identidad estable del documento es `blog:{slug}`.
- El slug deriva de la ruta real bajo `src/content/blog/`.
- La URL canónica siempre es
  `https://pedrocarranza.com/blog/{slug}/`.
- Un chunk usa el ID
  `{documentId}:chunk:{ordinal-en-cuatro-digitos}`.
- La ingesta conserva título, descripción, fecha, fecha de actualización,
  tags, idioma, ruta fuente y hash SHA-256.
- La decisión `indexable` pertenece a la ingesta; no se infiere del frontmatter
  heredado `published`.
- Los chunks conservan ordinal, encabezado de sección, offsets y estimación
  de tokens.
- Las fuentes de respuesta incluyen `documentId` y `chunkId` para enlazar la
  afirmación con el fragmento exacto recuperado.
- Los contratos se validan en runtime con Zod y se comparten desde
  `@debitsabots/shared/documents`.

## Consecuencias

- Un cambio real de contenido produce un nuevo hash y puede reindexarse.
- La misma fuente siempre produce IDs y URLs estables.
- La aplicación web importa únicamente `@debitsabots/shared/brand`, evitando
  incluir Zod en el bundle cliente.
- La futura ingesta debe calcular el hash sobre contenido normalizado y
  construir `indexable` explícitamente.
