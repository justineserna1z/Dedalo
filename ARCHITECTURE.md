# Arquitectura de Dédalo

> Sistema de trabajo con agentes de IA, replicable por proyecto.
> Destilado de la auditoría del workspace (2026-07-06): Aiva spec-dev, Engram workflow,
> NexoContable, HiveMind (EXPERIMENT_LOG) y la investigación FEP/homeostasis de Anima.
> Nombre confirmado 2026-07-07: **Dédalo** (ver §Naming abajo).

---

## Tesis

El paradigma dominante trata a la IA como un autocompletador con contexto. Este framework
la trata como una **fuerza laboral que hay que gobernar**: con especificaciones vinculantes,
memoria institucional, verificación con evidencia ejecutable, y una capa de regulación que
adapta el nivel de supervisión al riesgo real — en vez de aplicar el mismo proceso a todo.

Los tres hallazgos empíricos que lo sustentan (HiveMind `EXPERIMENT_LOG.md`):

1. **La calidad del spec elimina bugs antes de que el QA los detecte.** El mayor retorno
   está en la fase de especificación, no en la de revisión.
2. **La verificación con evidencia ejecutable detecta 7/7 bugs plantados vs 37.5% del
   baseline.** "Revisa que funcione" no sirve; `tsc` + greps + prueba de comportamiento sí.
3. **Multi-agente solo es rentable con dominios paralelos y riesgo de integración real.**
   En tareas simples, un agente solo: misma calidad, 82 s vs 45 min.

## Las tres capas

```
┌───────────────────────────────────────────────────────┐
│  CAPA 3 — REGULACIÓN (adaptativa)                     │
│  señales → modos → intervenciones                     │
│  complexity tiering · escalera de modelos · F-probes  │
├───────────────────────────────────────────────────────┤
│  CAPA 2 — MEMORIA Y CONOCIMIENTO (persistente)        │
│  DECISIONS_LOG · INCIDENT_LOG → reglas DO-NOT-REVERT  │
│  Engram (por proyecto) · claude-mem · codebase-graph  │
├───────────────────────────────────────────────────────┤
│  CAPA 1 — PROCESO (spec-driven)                       │
│  flujo de 7 etapas · SPEC_TEMPLATE · codex-prompts    │
│  escalera de delegación · verificación mecánica       │
└───────────────────────────────────────────────────────┘
```

---

## Capa 1 — Proceso

### El flujo de 7 etapas (skill `flow`)

`explorar → decidir → especificar → ejecutar → commit/push → verificar → documentar`

Ya probado en Engram, NexoContable y Aiva. Reglas duras:

- **No proponer soluciones sin leer el código.** Los documentos describen intención;
  el repo describe realidad. Si difieren, la realidad manda y se reporta.
- **Decisiones CERRADAS son vinculantes** ([[DECISIONS_LOG]]). No se reabren en sesión;
  el conflicto se reporta y se detiene.
- **Todo prompt delegado es autocontenido** y lleva: contexto, cambios con
  Localiza/Reemplazar, **RESTRICCIONES (scope negativo — NO TOCAR)**, VERIFICACIÓN
  mecánica, y mensaje de commit exacto.
- Los prompts importantes se archivan en `docs/codex-prompts/YYYY-MM-DD-*.md`
  (trazabilidad y reproducibilidad).

### Escalera de delegación (de Aiva spec-dev)

| Clase | Ejemplos | Ejecutor |
|---|---|---|
| **Mecánica** | DTOs, tipos, fixtures, mappers 1:1, renombres, config calcada | Modelo barato (Haiku) en subagente |
| **Estándar** | CRUD con validación, componentes UI sobre design system, tests | Modelo medio (Sonnet) en subagente |
| **Crítica** | Dinero, stock, auth, webhooks, seguridad, decisiones de diseño, integraciones nuevas | **El agente principal, nunca delegado** |

### Verificación (gate pre-commit, no negociable)

1. `tsc --noEmit` (o el typecheck del stack) en verde — anotando errores pre-existentes esperados.
2. Greps que confirman que el cambio existe donde debe (y NO existe donde no debe).
3. **Prueba de comportamiento**, no de presencia: "CLIENTE de org A → GET recurso de org B → 403".
4. Tests del área afectada.

---

## Capa 2 — Memoria y conocimiento

### Artefactos por proyecto (el "trío + 1")

| Artefacto | Función | Regla |
|---|---|---|
| `docs/specs/` | Specs de tarea (SPEC_TEMPLATE, 9 secciones) | Obsoletos se marcan con banner ⚠️, no se borran |
| `docs/DECISIONS_LOG.md` | ADR ligero `[AREA-NN]` con Implicaciones operativas | **Append-only**; reabrir = entrada REVISADO autorizada solo por Justin |
| `docs/INCIDENT_LOG.md` | Post-mortems: síntoma → causa raíz → regla preventiva | Cada incidente destila una lección transferible |
| `docs/codex-prompts/` | Prompts delegados archivados con fecha | Convención `YYYY-MM-DD-desc[-N-fases].md` |

### El ciclo de conocimiento (lo más valioso del sistema actual)

```
incidente en producción
   → post-mortem en INCIDENT_LOG (síntoma → causa raíz → regla)
      → regla DO NOT REVERT/BYPASS en CLAUDE.md
         (formato: título + Why con fecha del incidente + Rules ✅/❌ + See archivos)
            → todo agente futuro la hereda como restricción
```

### Memoria automática (stack MCP estándar, `templates/mcp.base.json`)

- **Engram** (`engram.exe mcp --tools=agent`, `ENGRAM_DATA_DIR=<repo>/.engram`) — memoria
  por proyecto agnóstica al agente (Claude Code, Codex, Gemini CLI, opencode).
- **claude-mem** — observaciones cross-sesión y timeline.
- **codebase-memory-mcp** — grafo estructural del código (callers, impacto, dead code).

### Consolidación entre sesiones (v1.1, tomado del Sleep Cycle de Anima)

Job periódico sobre la memoria del proyecto:
- **Dedup por similitud** (coseno ≥ 0.88 → reforzar el existente, no duplicar).
- **Decay con floors por tipo**: las *constraints* (reglas DO-NOT-REVERT, invariantes
  legales/de negocio) tienen floor alto y nunca se archivan; lo rutinario se poda.
- **Protección por uso**: lo que se consulta no decae.
- **ContradictionScan**: detectar memorias que contradicen decisiones CERRADAS.

### Un solo archivo fuente para todos los agentes

**Anti-patrón detectado en la auditoría:** los AGENTS.md derivan (Aiva y Engram
contradicen su CLAUDE.md; NexoPos tiene corrupción por find-and-replace).
**Regla del framework:** se edita solo `CLAUDE.md`; `AGENTS.md` se **genera** desde él
(`scripts/sync-agents.ps1`) como destilación condensada + gate de verificación explícito
(modelo NexoContable). Nunca se editan los dos a mano.

---

## Capa 3 — Regulación (la frontera)

> Origen: FreeEnergyCoordinator + HiveCriticalityEngine + AgentQualityTracker (HiveMind,
> 321 tests) y ComplexityScorer + HomeostasisEngine (Anima, en producción).
> **Principio de honestidad:** transferimos los *mecanismos*, no la nomenclatura
> neurocientífica. F no es energía libre variacional; es un índice ponderado de fricción.
> Funciona igual y se explica mejor. Especificación completa: `regulation/SPEC_REGULATION.md`.

### 3.1 Complexity tiering — qué modelo ejecuta qué (probado en Anima Sprint 45)

Score léxico 0–1 (5 señales, 0 llamadas a LLM) sobre la tarea →
`micro/small` → modelo barato · `medium` → modelo medio · `large/critical` → principal.
Complementa la escalera de delegación: la clase de riesgo pone el techo
(crítico nunca baja), el score pone el piso (no gastar Sonnet en un renombre).

### 3.2 Índice de fricción F — cuándo intervenir (portado de HiveMind)

Suma ponderada de 6 señales observables de la sesión/enjambre:

| Señal | Qué mide |
|---|---|
| `critical_path_health` | Tareas bloqueadas en la ruta crítica del plan |
| `agent_quality_trend` | Tasa de rechazo de las últimas N revisiones |
| `lock_contention` | Conflictos por los mismos archivos |
| `estimate_deviation` | Tareas que exceden 2× su estimado |
| `context_budget_health` | Tareas largas con riesgo de overflow de contexto |
| `human_feedback_latency` | Decisiones esperando al humano |

Modos y acciones (deterministas, auditables):

- **flowing** (F bajo): no intervenir.
- **active** (F medio): pedir quality-check al ejecutor con peor tendencia; sugerir replan;
  subir el tier de modelo en tareas de ruta crítica.
- **critical** (F alto): **congelar asignación de tareas nuevas**, exigir revisión humana,
  auditar antes de mergear.

### 3.3 Ruteo con historial — Thompson Sampling (HiveMind, listo pero sin datos)

Distribución Beta(α,β) por par (ejecutor, tipo de tarea), actualizada con éxitos/rechazos
de review, con decay temporal por tipo (bugfix τ=12h, arquitectura τ=72h). Sin historia
→ exploración uniforme. A medida que el framework acumula datos reales entre proyectos,
el ruteo mejora solo. **Requisito: registrar resultado de cada delegación** (ver telemetría).

### 3.4 Backpressure — presupuesto de riesgo de la sesión (de HomeostasisEngine)

Contador de estrés de sesión: error de ejecutor +0.08, veto de review +0.12, con decay.
Sobre un umbral → la sesión deja de aceptar tareas nuevas y fuerza consolidación
(commit de lo verificado, replan de lo pendiente). Evita el patrón "seguir cavando".

### 3.5 Rigor propagado — HeterosynapticCapture (simple y valioso)

Un rechazo crítico en review **eleva el piso de calidad de toda tarea que comparte
archivos** con la rechazada: esas pasan a revisión estricta aunque su clase fuera mecánica.

### 3.6 Auto-tuning con evidencia — SPRT

Ningún parámetro de regulación (pesos de F, umbrales de tier) se cambia por intuición:
se acumula evidencia secuencial (test de Wald) y se promueve el cambio solo al cruzar
el umbral, con rollback. El framework se calibra a sí mismo sin deriva.

### Telemetría mínima (habilita todo lo anterior)

Cada delegación se registra con `fw task-close` en `fw.db` (tabla `tasks`):
`{fecha, tipo_tarea, clase_riesgo, tier_score, ejecutor/modelo, resultado(review),
duración_vs_estimado, archivos}`. El JSONL es solo el formato de export versionado
en git (`fw export`). Sin esto, la capa 3 es decorativa — con esto, es un sistema
que aprende.

---

## Cuándo usar qué (árbol de decisión)

```
Tarea nueva
├─ ¿Existe spec aprobado? ─ no → redactar spec (SPEC_TEMPLATE) y aprobar. STOP.
├─ ¿Toca dinero/auth/seguridad? ─ sí → clase CRÍTICA: agente principal, flujo completo.
├─ ¿Abarca un módulo entero? ─ sí → skill module-audit (subagentes por arista → plan).
├─ ¿Dominios paralelos + riesgo de integración? ─ sí → HiveMind (roles + reviewer).
└─ Resto → flujo de 7 etapas, tier por complexity score, delegación según escalera.
```

## Estructura de un proyecto adoptado

```
<proyecto>/
├── CLAUDE.md            ← base + reglas DO-NOT-REVERT propias (fuente única)
├── AGENTS.md            ← GENERADO por sync-agents (no editar a mano)
├── .mcp.json            ← desde mcp.base.json (rutas .engram ajustadas)
├── .claude/skills/      ← symlink/copia de skills del framework
├── .framework/config.json  (fw.db vive fuera de OneDrive, ver SPEC_DATA_LAYER §1)
└── docs/
    ├── specs/ · DECISIONS_LOG.md · INCIDENT_LOG.md · codex-prompts/
```

## Naming — CONFIRMADO 2026-07-07

**Dédalo** es el nombre del framework. El arquitecto/artesano griego que construye
las alas — la narrativa exacta del sistema: Dédalo **construye y equipa** a los
agentes (specs, memoria, herramientas); su hijo **Ícaro** es quien vuela y quien
puede excederse, así que es también el nombre de la capa de regulación *y* de la
mascota/mini-advisor local (`docs/SPEC_MASCOT.md`) — el mismo personaje en dos
capas: el motor que frena, y la cara con la que el usuario conversa sobre ese freno.

| Nombre interno | Pieza | Por qué |
|---|---|---|
| **Ícaro** | Capa de regulación (índice F, backpressure) **y** mascota local (gemma4:e2b) | El hijo que vuela y que hay que frenar antes de que se queme — motor y personaje son el mismo concepto |
| **Cetro** | El CLI (`fw`) | La herramienta de mando del orquestador |
| **Trono** | `CLAUDE.md` / fuente única de instrucciones | De ahí se gobierna todo lo demás |
| **Hybris** | `EXPERIMENT_LOG.md` | Autocrítica explícita — el framework audita su propia soberbia |

Carpeta renombrada `Framework/` → `Dedalo/` (historia de git conservada vía
`Rename-Item`, sin reescribir commits).

## Roadmap

- **v1.0 (ahora):** capas 1–2 completas + regulación manual (tiering, F como checklist
  del orquestador, backpressure como regla de sesión) + telemetría.
- **v1.1:** consolidación de memoria (sleep-cycle de proyecto) + sync-agents automatizado
  como hook.
- **v2.0:** regulación automática — F/κ/Thompson computados por un daemon ligero
  (reutilizando los engines de HiveMind ya testeados) leyendo la telemetría acumulada.

## Deudas identificadas en la auditoría (bloquean poco, pero anotar)

1. Recuperar y versionar el **código fuente de engram.exe** (hoy solo binario).
2. Sincronizar los AGENTS.md desviados de Aiva, Engram y NexoPos (riesgo activo).
3. Unificar las 3 copias del flujo de 7 etapas en la skill única del framework.
4. `Sistemas/MCP/Liin/` vacía — eliminar o documentar.
