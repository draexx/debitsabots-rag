# ADR-004: Proveedor de generación

## Estado

Aceptado para `v1.0.0`.

## Decisión

- Gemini se usa únicamente para síntesis de respuesta.
- El modelo estable validado en producción es `gemini-3.5-flash`.
- Si el modelo configurado no está disponible, el Worker consulta modelos de
  texto compatibles con `generateContent` y prueba alternativas, excluyendo
  TTS, audio, imagen, live y vision.
- Los embeddings permanecen en Workers AI con `@cf/baai/bge-m3`.

## Alternativas posteriores

### `gemini-flash-lite-latest`

Puede evaluarse como optimización de costo/latencia, pero no sustituye el
modelo estable de `v1.0` hasta verificar consistencia, disponibilidad y
calidad de citas con un conjunto de preguntas.

### `gemini-embedding-001`

No se necesita para `v1.0`. BGE-M3 está alojado junto al Worker, soporta
español y evita una segunda dependencia/proveedor para embeddings. Puede
compararse posteriormente a 768 dimensiones si una evaluación demuestra una
mejora suficiente.

### GroqCloud

Es un fallback de generación razonable por su baja latencia y compatibilidad
OpenAI, pero añade un segundo secreto, cuotas y proveedor. Debe incorporarse
después de `v1.0` como adaptador configurable, no como dependencia directa.

## Condiciones para cambiar proveedor

- Evaluación reproducible de recuperación y groundedness.
- Latencia P50/P95 medida.
- Costo y cuotas.
- Política de retención de consultas.
- Fallback explícito y secreto separado.
