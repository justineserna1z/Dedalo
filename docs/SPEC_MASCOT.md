# SPEC — Ícaro: mascota / mini-advisor local

> Qué es la GPU local (6 GB, laptop) realmente capaz de hacer, y por qué la respuesta
> correcta no es "codear con ella" sino darle un rol propio. Benchmark real, no
> estimado — ejecutado 2026-07-07 contra `gemma4:e2b` recién descargado y verificado
> con `fw gpu-detect` (ver `SPEC_MODEL_ROUTING.md`).

## Por qué un rol propio y no un T0 de coding

Ya existen T2/T3 en la nube (Sonnet, Fable, Codex, GLM-5.2) para todo lo que exige
precisión — no hay que forzar la GPU local a competir ahí. Pero la GPU existe y
está ociosa la mayor parte del tiempo: la pregunta correcta no es "¿alcanza para
codear?" (no, ver §2) sino "¿para qué SÍ alcanza y vale la pena tenerlo corriendo
siempre?". Respuesta: un **advisor persistente y gratuito** — consultas rápidas,
clasificación, resúmenes, texto de bajo riesgo — con personalidad propia para que
usarlo se sienta como abrir una herramienta, no como invocar un modelo.

**Ícaro** es ese personaje (mismo nombre que la capa de regulación, ver
`ARCHITECTURE.md` §Naming — el hijo que vuela con alas prestadas y que hay que
frenar antes de que se acerque demasiado al sol; aquí, literalmente, antes de que
se le pida algo para lo que no tiene alcance).

## 1. Benchmark real (no estimado)

Hardware: RTX 4050 Laptop, 6 GB VRAM. Modelo: `gemma4:e2b` (7.16 GB — no cabe
completo en VRAM, `fw gpu-detect` lo marca `fits_fully_in_vram:false`; Ollama hace
offload parcial a RAM/CPU). Resultado: **el offload parcial no lo vuelve inútil** —
la arquitectura "elastic" (cómputo real ≈2B efectivos por token) lo mantiene rápido
aunque el peso no quepa entero en VRAM.

| Caso | Latencia (tibio) | Velocidad | Resultado |
|---|---|---|---|
| Clasificar tarea en 1 palabra (mecánica/estándar/crítica) | 2.5 s | 56 tok/s | ✅ correcto |
| Razonar en 1 oración (por qué SERIALIZABLE en inventario) | 3.3 s | 46 tok/s | ✅ correcto y conciso |
| Resumir un ticket en ≤15 palabras | 2.6 s | 52 tok/s | ✅ correcto y conciso |
| Extraer 2 campos con formato exacto ("archivo:línea") | 2.7 s | 44 tok/s | ❌ echoa el input en vez de extraer |

**Hallazgo crítico (no cosmético): el modelo emite tokens de "thinking" ocultos por
defecto.** La misma clasificación de 1 palabra generó **408 tokens** antes de
llegar a la respuesta visible — con `think:false` explícito en la llamada a
`/api/generate`, bajó a **6 tokens** (68× menos) sin perder exactitud, y la
latencia cayó de ~28 s (con carga en frío) a ~2.5 s en caliente. **Es el mismo
patrón de bug que ya está documentado en Anima** (`callLocal()` concatenando el
campo de razonamiento con el contenido antes de retornar) — confirma que es un
comportamiento de familia, no un caso aislado. Regla dura, ya guardada como
`lesson(kind=constraint)` en `fw.db`: **toda llamada de Ícaro pasa `think:false`.**

## 2. Dónde SÍ vale la pena (validado) y dónde NO (validado)

| Usar a Ícaro | No usar a Ícaro |
|---|---|
| Clasificación de 1 etiqueta de un conjunto cerrado (pre-clasificar tipo/clase de tarea antes de que el orquestador confirme) | Extracción estructurada multi-campo con formato exacto — falla, echoa el input |
| Razonamiento corto de dominio (1-3 oraciones, sanity-check rápido) | Cualquier cosa que vaya a producción sin revisión — es un borrador, no una decisión |
| Resumen de tickets/logs/incidentes largos a texto corto | Coding real (generación de diff/parches) — no se intentó, está fuera de alcance por diseño |
| Redactar el texto fusionado de dos lecciones duplicadas en el ciclo nocturno (`SPEC_DATA_LAYER.md` §"periódico") — reemplaza la mención previa de qwen3.5 para esa tarea, unificando todo el tier local en la familia Gemma4 | Clase crítica o datos de cliente reales — igual que cualquier T0, es local pero no es infalible |
| Chat ambiental de "advisor" — preguntas de arquitectura/proceso sin efecto en el repo | Tareas donde el costo de un error > el costo de preguntarle a un modelo T2 en la nube |

**Regla de oro:** Ícaro propone, nunca decide. Todo lo que produce es borrador para
que el orquestador (humano o T2/T3) lo confirme — coherente con que su propio
nombre es una advertencia contra la sobreconfianza.

## 3. Personalidad — estilo Caveman (MIT, github.com/JuliusBrussee/caveman)

Caveman no es un modelo, es una técnica: system prompt que fuerza salidas
mínimas (−65% tokens de salida promedio, preserva código/comandos byte a byte).
Diseñada para inyectarse como skill dentro de Claude Code — Ícaro no pasa por
Claude Code, así que se **adapta el patrón directamente en la llamada a Ollama**
(licencia MIT, reutilizable): un system prompt corto y fijo en cada request de
`fw icaro`, con el mismo principio (fuera relleno, adentro solo la respuesta) más
la personalidad del personaje (terco, directo, consciente de sus propios límites
— "esto se me escapa, pregúntale a Sonnet" cuando la confianza es baja).

Efecto doble, no solo estético: en hardware con offload parcial, **menos tokens de
salida = respuesta más rápida en segundos reales** — el estilo terco de Ícaro no es
solo personalidad, es la misma optimización que `think:false`, aplicada a la
respuesta visible.

## 4. Interfaz (`fw icaro`, v1.1 — hoy solo especificado)

```
fw icaro "¿por qué esta tabla usa soft-delete en vez de borrar?"
```
Resuelve: carga `gemma4:auto` (de `.framework/config.json`, puesto por
`fw gpu-detect`), arma el prompt con el system prompt de personalidad + `think:false`,
consulta `fw lessons-search` primero para inyectar contexto real del proyecto
(mismo mecanismo de Fase 0, ver `ARCHITECTURE.md`), y devuelve la respuesta con un
prefijo de confianza (`[borrador]` siempre, más `[revisar en T2]` si la pregunta
excede lo validado en §2 — detectado por heurística simple: pide formato
estructurado multi-campo, o menciona clase crítica).

## 5. Qué falta para producción (no bloqueante para seguir planeando)

- Adaptador de parsers para capturar el uso de Ícaro en la telemetría de costo
  (es gratis en $, pero cuenta como intervención — registrar igual en `tasks` con
  `modelo:"icaro-e2b", costo_usd:0`).
- Confirmar en una laptop/desktop con más VRAM si `fits_fully_in_vram:true` cambia
  la latencia lo suficiente para subir el techo de casos de uso (ej. extracción
  estructurada podría mejorar con más contexto/precisión a mayor tamaño de modelo).
