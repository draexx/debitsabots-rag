# ADR-001: Contrato de documentos, chunks y citas

## Estado

Aceptado.

## Contexto

El RAG debe indexar contenido del blog Astro de forma reproducible, presentar
citas verificables y detectar cambios de contenido sin depender del contenido
de un embedding. Los artículos actuales contienen frontmatter adicional como
`author`, `published` y `cover_image`. `published` se reserva para el flujo de
sincronización con DEV.to y no forma parte del schema de Astro que determina la
visibilidad del sitio.

## Decisión

- La identidad estable del documento es `blog:{slug}`.
- El slug deriva de la ruta real bajo `src/content/blog/`.
- La URL canónica siempre es
  `https://pedrocarranza.com/blog/{slug}/`.
- Un chunk usa el ID
  `{documentId}:chunk:{ordinal-en-cuatro-digitos}`.
- La ingesta conserva título, descripción, fecha, fecha de actualización,
  tags, idioma, ruta fuente y hash SHA-256.
- La decisión `indexable` pertenece a la ingesta; no se infiere de `published`.
  Ese campo se usa para publicar/sincronizar en DEV.to. El workflow actual de
  pedrocarranza.com incluso fuerza `published: false` en la copia enviada a
  DEV.to, mientras los mismos artículos siguen publicados por Astro.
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
  construir `indexable` explícitamente. Un futuro cambio que haga públicos los
  artículos en DEV.to no debe alterar por sí solo el contenido indexado por RAG.
