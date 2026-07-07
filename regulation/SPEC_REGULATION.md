# SPEC — Capa de Regulación v1

> v1 es **operable a mano** por el orquestador (humano o agente principal) usando la
> telemetría como registro. v2 automatiza con los engines de HiveMind ya testeados
> (`FreeEnergyCoordinator`, `HiveCriticalityEngine`, `AgentQualityTracker`).

## 1. Telemetría (obligatoria desde v1)

> **Decisión [DATA-02] del DECISIONS_LOG de Dédalo:** el almacén único es `fw.db`
> (tabla `tasks`, vía `fw task-close`). El JSONL existe solo como **formato de
> export** versionado en git (`fw export`, SPEC_DATA_LAYER §5) — nunca se escribe
> a mano ni se usa como store.

Cada delegación (subagente, codex-prompt, tarea HiveMind) se registra al cerrar:

```
fw task-close --task T3.2-endpoint-pagos --tipo feature --clase critica \
  --tier-score 0.72 --ejecutor principal --modelo fable-5 \
  --resultado aprobado --dur 38 --est 45 --archivos "src/payments/payments.service.ts"
```

`resultado`: `aprobado | rechazado | escalado | abandonado`. El agente que orquesta
ejecuta el comando al cerrar la tarea (regla en CLAUDE.base.md).

## 2. Complexity tiering (adaptado de Anima `ComplexityScorer`, Sprint 45)

Score 0–1 con señales léxicas de la descripción de la tarea (sin LLM):
número de archivos/dominios tocados, verbos de riesgo (migrar, refactorizar, integrar),
presencia de contrato nuevo (endpoint/schema), longitud/ambigüedad del enunciado,
dependencias declaradas.

| Score | Tier | Ejecutor por defecto |
|---|---|---|
| < 0.25 | micro | Haiku (subagente) |
| 0.25–0.55 | estándar | Sonnet (subagente) |
| 0.55–0.80 | complejo | Agente principal o Sonnet supervisado |
| > 0.80 | crítico | Agente principal, sin delegación |

**Regla de techo:** la clase de riesgo (dinero/auth/seguridad) fuerza tier crítico
aunque el score sea bajo. El score solo puede subir el tier, la clase nunca baja.

## 3. Índice de fricción F (checklist del orquestador en v1)

Al inicio de cada bloque de trabajo y tras cada review, evaluar (0/1 cada una):

- [ ] ¿Hay tareas bloqueadas en la ruta crítica del plan?
- [ ] ¿≥2 rechazos en las últimas 5 revisiones?
- [ ] ¿Dos ejecutores tocando los mismos archivos?
- [ ] ¿Alguna tarea va >2× su estimado?
- [ ] ¿Alguna sesión de subagente cerca de overflow de contexto (tarea >2h)?
- [ ] ¿Hay una decisión esperando al humano hace >1 bloque?

**F = suma.** Modos:

| F | Modo | Acción obligatoria |
|---|---|---|
| 0–1 | flowing | Continuar |
| 2–3 | active | Quality-check al ejecutor con peor racha; replan del bloque; subir tier en ruta crítica |
| ≥4 | critical | **Congelar tareas nuevas**; commit de lo verificado; revisión humana antes de continuar |

## 4. Backpressure de sesión

Contador `stress` de la sesión: rechazo de review +0.12, error de ejecutor +0.08,
test roto inesperado +0.10; decay −0.05 por tarea aprobada.
`stress ≥ 0.5` → no aceptar tareas nuevas: consolidar (commit verificado + replan).

## 5. Rigor propagado

Si una review rechaza con severidad crítica → **toda tarea abierta o futura que comparta
archivos** con la rechazada sube a revisión estricta (review explícita aunque su clase
fuera mecánica). Registrar en telemetría con `"rigor":"elevado"`.

## 6. Ruteo con historial (v1 manual, v2 Thompson)

v1: antes de delegar, revisar en telemetría la tasa de aprobación del (modelo × tipo de
tarea); si un modelo acumula <60% de aprobación en un tipo, subir un tier ese tipo.
v2: `AgentQualityTracker` (Beta(α,β) + decay τ por tipo) computa esto automáticamente.

## 7. Cambios de parámetros — solo con evidencia (SPRT simplificado en v1)

Ningún umbral de este spec se cambia por intuición. Proponer el cambio como entrada
ABIERTA en el DECISIONS_LOG del framework, acumular ≥10 casos de telemetría que lo
soporten, y cerrarla con los datos citados. v2: test secuencial de Wald automático.

## Qué NO es esta capa

- No es energía libre variacional ni criticalidad auto-organizada — es un índice
  ponderado de fricción con intervenciones deterministas. Los nombres importan:
  auditables y explicables.
- No reemplaza los gates de la Capa 1 (spec aprobado, verificación mecánica) — los
  modula: decide *cuánto* rigor extra aplicar y *quién* ejecuta, nunca *si* se verifica.
