# ADR-002: Chunking de contenido técnico

## Estado

Aceptado.

## Contexto

Los artículos combinan párrafos, encabezados Markdown y bloques de código. Una
división por longitud pura puede separar una explicación de su contexto o cortar
un bloque ejecutable, reduciendo la calidad del retrieval.

## Decisión

- El contenido se divide por unidades Markdown completas.
- Encabezados, párrafos y bloques de código cercado son unidades.
- Un bloque de código no se divide aunque supere el límite configurado.
- Tamaño predeterminado: 500 tokens estimados por chunk.
- Overlap predeterminado: 50 tokens estimados.
- La estimación usa aproximadamente un token por cada cuatro caracteres;
  es determinista y no depende de un tokenizer de proveedor.
- Los chunks conservan offsets en el contenido normalizado, heading activo,
  ruta jerárquica de headings e ID reproducible.
- El overlap se construye con unidades completas para evitar cortar palabras o
  código.

## Consecuencias

- La salida es reproducible antes de conocer el proveedor de embeddings.
- Los chunks de código pueden superar el máximo configurado.
- El tamaño debe revisarse cuando se seleccione el modelo definitivo de
  embeddings.
- Mantener offsets permite construir citas y Retrieval Inspector sin volver a
  buscar fragmentos de forma ambigua.
