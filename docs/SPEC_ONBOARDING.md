# SPEC — Onboarding

> Qué pasa cuando le pasas el framework a alguien más (un miembro del equipo, un
> junior, tú mismo en una laptop nueva), y cómo se siente el primer minuto.

## El problema del onboarding genérico

Un README con pasos de instalación no genera confianza — genera un checklist. La
apuesta de este framework: el primer minuto no debe explicar el proyecto, debe
**mostrarlo funcionando**, con datos reales del repo, no con scaffolding genérico.

## Secuencia (`fw onboard`)

1. **`init-project.ps1`** — instala skills, plantillas, `.mcp.json`, `CLAUDE.md` base
   (o detecta el existente).
2. **`fw gpu-detect`** — la máquina nueva se calibra sola (ver SPEC_MODEL_ROUTING).
3. **`fw rebuild`** — reconstruye `fw.db` desde el `export/*.jsonl` versionado en git
   (SPEC_DATA_LAYER §5): memoria institucional completa, disponible localmente en
   segundos, sin esperar a que el nuevo miembro "se entere" con el tiempo.
4. **`fw config telemetry`** — pregunta una sola vez (nunca silencioso): compartir
   nada / solo local / agregar a mejora del framework. Se puede cambiar cualquier
   momento (SPEC_DATA_LAYER §6).
5. **El mapa** (el efecto wow, ver §2 abajo): se genera y se abre automáticamente
   una vista del proyecto real — no una plantilla — combinando estructura de código +
   decisiones + incidentes + lecciones.
6. **Checklist de día 1** (texto, después del mapa): leer `DECISIONS_LOG.md`, el flujo
   de 7 etapas, la sección "NO TOCAR" del CLAUDE.md del proyecto, y la escalera de
   delegación — dónde termina su autonomía y dónde empieza la del orquestador.

## El "efecto wow": el mapa vivo (`SPEC_MEMORY_GRAPH.md`)

En vez de una explicación en prosa, el primer minuto muestra un grafo interactivo
generado del repo real: nodos de código (de `codebase-memory-mcp`, ya instalado)
más nodos de conocimiento (decisiones, incidentes, lecciones — de `fw.db`) en el
**mismo grafo**, con las aristas que los conectan (qué decisión justificó qué
archivo, qué incidente generó qué regla). Detalle completo en `SPEC_MEMORY_GRAPH.md`.

Por qué importa emocionalmente, no solo técnicamente: el miedo #1 de alguien nuevo
en un repo es "no sé qué se puede romper". El mapa responde eso en el primer minuto,
con evidencia real, no con la promesa de que "ya lo irás aprendiendo".

## Roles y expectativa de trabajo

El framework define tres roles con el mismo contrato (spec autocontenido, scope
negativo, protocolo de 3 intentos, verificación mecánica) — la escalera de
delegación aplica igual a un ejecutor humano que a un modelo:

| Rol | Autonomía | Qué recibe |
|---|---|---|
| Orquestador | Decide, planea, ejecuta lo crítico | Acceso completo, incluida `prod-unlock` |
| Ejecutor (junior o modelo T1/T2) | Ejecuta specs/prompts ya escritos | Solo el spec de su tarea + scope negativo explícito |
| Revisor | Aprueba/rechaza con evidencia, nunca implementa lo que revisa | Acceso de lectura + `fw review-add` |

**Cómo se sentirá, honestamente:** menos ansiedad de "romper algo" (scope negativo
explícito + gate de verificación mecánico que no depende de su criterio), y menos
"arqueología de contexto" (el mapa + lecciones inyectadas en Fase 0 reemplazan el
"pregúntale a fulano por qué está así"). El costo real: menos libertad de improvisar
fuera del spec — es intencional, es la misma disciplina que ya usas con los juniors
de Aiva.

## Instalación en máquina nueva de Justin (caso distinto a "nuevo miembro")

Mismo flujo, sin el paso 6 (ya conoce el proyecto) y con `fw gpu-detect` siendo el
paso más relevante — la variante local puede cambiar de laptop a desktop.
