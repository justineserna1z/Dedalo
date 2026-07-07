# SPEC — Ruteo multi-proveedor y tiers

> Responde: qué modelo local usar (qwen3.5 vs gemma4:e4b vs detección por GPU), dónde
> entra GLM-5.2, y cómo se configuran/aprenden los tiers sin perder control humano.

## 1. Decisión: familia Gemma4 + detección por GPU (no una elección fija)

**No es "qwen3.5 o gemma4:e4b"** — es adoptar la familia Gemma4 completa (e2b, e4b,
12b, 26b, 31b) porque es la única con **tamaños escalonados diseñados para esto**, y
resolver la variante con `fw gpu-detect` en vez de fijarla a mano. qwen3.5 queda
disponible como override manual, no como default.

**Hallazgo verificado en esta máquina** (RTX 4050 Laptop, 6 GB VRAM, `fw gpu-detect`
real ejecutado 2026-07-07):

```
GPU: 6.0 GB VRAM (nvidia-smi)
Presupuesto (75%): 4.5 GB
Elegido: gemma4:e2b (7.16 GB) — NO cabe completo, Ollama hará offload parcial a RAM/CPU
```

**Dato honesto que invalida una suposición inicial:** los tamaños de Gemma4 NO son
monótonos con el parámetro nominal — `e2b` (7.16 GB) y `e4b` (9.61 GB) pesan casi lo
mismo que `12b` (7.56 GB) porque los "elastic" (e2b/e4b) usan mayor precisión por
defecto; `12b` viene más cuantizado. Verificado contra el manifest real de Ollama
(`registry.ollama.ai/v2/library/gemma4/manifests/<tag>`), no contra el nombre.
`fw gpu-detect` compara **tamaños reales**, nunca asume por el nombre del tag.

**Consecuencia para laptops de 6-8 GB (como esta):** ningún tag de Gemma4 cabe
completo en VRAM con el margen de seguridad del 25%. Ollama hace offload parcial
automático — funciona, más lento en la cola. El detector clasifica el resultado
(`fits_fully_in_vram: true/false`) para que la telemetría explique después por qué
un tier local fue lento, en vez de culpar al modelo.

**Algoritmo (`fw gpu-detect`, implementado en `fw/fw.mjs`):**
1. VRAM total vía `nvidia-smi` (fallback: WMI `Win32_VideoController.AdapterRAM`,
   menos preciso; sin GPU detectable → variante más chica y advertencia).
2. Presupuesto = VRAM × 0.75 (25% de margen para KV-cache/contexto).
3. Elegir la variante más grande cuyo tamaño real quepa en el presupuesto; si
   ninguna cabe, la más chica disponible (con `fits_fully_in_vram:false`).
4. Persistir en `.framework/config.json`. Re-correr al cambiar de máquina/GPU
   (parte del onboarding, ver SPEC_ONBOARDING.md).

## 2. GLM-5.2 — dónde entra y dónde NO

Investigado 2026-07-07: MoE 744B totales / 40B activos, MIT open-weight, contexto
1M tokens. En benchmarks de coding iguala o supera a Opus 4.8/GPT-5.5 a **~1/5-1/6
del costo** (~$1.40/$4.40 por M tokens vía API, ej. OpenRouter). No es ejecutable
localmente (744B params) — es **T2 vía API**, alternativa de costo a Sonnet/Codex
para tareas estándar de coding puro.

**Restricción de privacidad (obligatoria):** la cobertura de prensa señala riesgo de
datos por ser API servida desde China. Regla dura en `models.json`:
`zhipu.privacy: "external-cn"` — **prohibido para clase crítica y para cualquier
tarea marcada con datos de cliente real** (Nexo, Engram con datos de tickets reales,
Propiedad Moderna con datos de residentes). Permitido para: refactors mecánicos
sobre código sin datos sensibles, prototipos, herramientas internas sin PII.

**Capa visual:** no encontré evidencia en esta investigación de que GLM-5.2 tenga
capacidad de visión/multimodal competitiva — es un modelo de coding/razonamiento
por texto. **No reemplaza** el flujo Claude Design → skill de design system
(sección 3 de `ARCHITECTURE.md`) para generación de UI. Si aparece un GLM-5.2-V o
similar, evaluar aparte; hasta entonces queda fuera de la capa visual.

## 3. Registro de proveedores (`fw/models.json`)

Los tiers son **abstractos** (T0 local-privado, T1 barato, T2 medio, T3 frontera) y
se mapean a proveedores reales en un JSON versionado. Dos dimensiones independientes
por tarea: **capacidad** (T0-T3, la escalera de delegación) y **privacidad**
(local / external-us / external-cn) — una tarea mecánica con datos de cliente fuerza
T0 aunque T1 fuera suficiente en capacidad.

**Mantenimiento de la lista de modelos** (los proveedores cambian mensualmente):
- `ollama_local`: `fw providers refresh` reconsulta manifests de Ollama (como se hizo
  arriba) — automatizable, sin riesgo, es información pública.
- `anthropic` / `openai_codex`: no hay API de descubrimiento pública estable; el
  agente orquestador hace una búsqueda web mensual y **propone un diff** a
  `models.json` — el humano lo aprueba. Nunca se auto-aplica.
- Todo cambio a `models.json` dispara una entrada en el `DECISIONS_LOG.md` del
  framework (mismo principio de "sin evidencia no cambia" que los parámetros de
  regulación).

## 4. Configuración de tiers: sugerencia, no automatismo

**Enfoque elegido: `fw tier-report`, no auto-switch.** Con la telemetría de costo
(tokens/costo por tarea, ver `SPEC_DATA_LAYER.md` §4) el comando agrupa por
(tipo, modelo) y detecta dos señales:

- **Sobre-aprovisionado:** un tier caro con la misma tasa de aprobación que uno más
  barato en el mismo tipo de tarea → sugiere bajar.
- **Sub-aprovisionado:** tasa de rechazo por encima de umbral en un tier → sugiere subir.

Imprime la sugerencia con la evidencia ("N=14 casos, 92%→94% aprobación, ahorro
estimado $X/mes") — el humano decide. Se promueve a regla solo con ≥10 casos y una
entrada en DECISIONS_LOG (mismo gate del SPEC_REGULATION §7). Full auto-switch queda
descartado a propósito: un framework que cambia de modelo solo, sin que el usuario lo
note, es exactamente el tipo de opacidad que este framework existe para evitar.
