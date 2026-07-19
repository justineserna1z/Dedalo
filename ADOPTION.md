# Plan de adopción

> Orden recomendado. Cada paso es reversible y no rompe lo existente.

## Fase A — Deudas urgentes (antes de migrar nada)

> Actualizado 2026-07-19 (OSS-03): varios ítems de código ya están cerrados.
> Lo que sigue abierto es deuda de *otros repos del workspace*, no del CLI Dedalo.

1. **Regenerar los AGENTS.md desviados** con `sync-agents.ps1` (fuera de este repo):
   - `Aiva/Aiva`, `Sistemas/Engram`, `Nexo/Nexopos` — sigue siendo trabajo en esos árboles.
2. ~~**Localizar fuente de `engram.exe`**~~ → **CERRADO** (era software de terceros;
   ver `HYBRIS.md` / HANDOFF 2026-07-08). No bloquea Dedalo OSS.
3. Eliminar o documentar `Sistemas/MCP/Liin/` (vacía) — fuera de este repo.
4. ~~**Sacar las DBs de OneDrive / `FW_DATA_DIR`**~~ → **CERRADO en código**:
   `fw/lib/db.mjs` resuelve `FW_DATA_DIR` → `config.data_dir` →
   `%LOCALAPPDATA%\fw\<slug>`; `cetro migrate` mueve legacy `.framework/`.
   Verificado con tests + piloto. (Migrar DBs ajenas en otros proyectos = ops, no gap de fw.)
5. ~~**`prod-unlock` / perfiles**~~ → **CERRADO en código** (`fw/lib/prod.mjs`,
   `SPEC_SECURITY.md`). Usar en proyectos con riesgo real de prod.

## Fase B — Validación cruzada (Engram, acotada a 1-2 días, NO el piloto extendido)

> Decisión de Justin 2026-07-07: separar "¿el mecanismo funciona de verdad en
> un proyecto ajeno y en 3 editores distintos?" (esto — rápido, checklist
> binario) de "¿el uso sostenido genera valor medible?" (el piloto extendido,
> que se movió a Fase B2 y ocurre en NexoContable mientras Justin trabaja ahí
> por necesidad real, no como ejercicio artificial en Engram).

### Qué SÍ está en alcance de esta validación

- Instalar Dédalo en Engram (`fw onboard`) y confirmar que el flujo real
  (Fase 0 de `flow`: `lessons-search` antes de tocar código; Etapa 7:
  `task-close` al cerrar) se siente natural en 3-5 tareas reales pequeñas.
- Confirmar la promesa central de portabilidad (`SPEC_PORTABILITY.md`): el
  MISMO repo, la MISMA `fw.db`, usado desde **Claude Code, Cursor y opencode**
  en sesiones separadas — que una lección guardada en un editor aparezca en
  `lessons-search` del siguiente.
- Encontrar fricciones de "primer uso en proyecto ajeno" que Dédalo-sobre-sí-mismo
  no pudo revelar (ej.: ¿cómo se invoca `fw` desde fuera de `Dedalo/`? ¿el
  `.cursor/rules/framework.mdc` generado por `sync-agents.ps1` realmente
  cambia el comportamiento de Cursor? ¿opencode respeta `AGENTS.md`?).

### Qué NO está en alcance (se pospone a Fase B2, explícitamente)

- **NO** se exige `tier-report` con evidencia (necesita n≥10 por grupo — no
  se junta en 1-2 días). Un resultado "sin evidencia suficiente" es éxito
  aquí, no falla.
- **NO** se registra `fw sleep` en Task Scheduler todavía.
- **NO** se usa `prod-unlock` en enojo (Engram no tiene ese riesgo activo hoy).
- **NO** se hace rollout a más proyectos hasta que esta validación cierre.
- **NO** se mide H1/H3 de HYBRIS con rigor estadístico — solo se anota si
  algo llamativo pasa (una lección evitó un error real, o no).

### Las 3 sesiones (una por editor, cada una ~30-60 min, mismo repo Engram)

1. **Claude Code**: `fw onboard --telemetry local-only` desde la raíz de
   Engram. 2-3 tareas reales pequeñas con el flujo completo (`lessons-search`
   → spec corto → ejecutar → `task-close`). Termina guardando 1 lección nueva
   real de Engram con `fw lesson-add`.
2. **Cursor**: abrir el mismo repo. Verificar que `.cursor/rules/framework.mdc`
   existe y Cursor lo está leyendo (pedirle que cite una regla del CLAUDE.md
   sin que se la repitas). Correr `fw lessons-search` con la MISMA pregunta de
   antes → debe devolver la lección que guardó Claude Code en la sesión 1.
   1-2 tareas reales con `task-close`.
3. **opencode**: mismo repo, mismo chequeo de `AGENTS.md`. Confirmar que ve
   las lecciones de las 2 sesiones anteriores. 1 tarea real.

### Criterios de aprobación — CERRADA 2026-07-07, 6/6

- [x] `fw onboard` completó sin errores fatales en los 3 editores (exit 0 o 2, nunca 3).
- [x] Una lección guardada en un editor apareció en `lessons-search` desde otro
      — de hecho en LOS DOS otros (Cursor 0.510/0.534, opencode 0.558).
- [x] Al menos 5 tareas reales cerradas con `fw task-close` — exactamente 5
      (2 Claude Code + 2 Cursor + 1 opencode), no de juguete.
- [x] `fw status` al final muestra las 3 sesiones sin corrupción de datos —
      `integrity_check: ok`, 5 tareas, 1 lección, 3 modelos distintos
      (`fable-5`, `composer-2.5-fast`, `nvidia-deepseek-v4-flash`).
- [x] 3 fricciones reales documentadas (no solo 1): GPU duplicado en onboard
      (código, corregido), CLAUDE.md nunca fusionado (proceso, corregido),
      credencial de opencode expirada + timeout corto (infraestructura,
      documentada — no requiere cambio de diseño).
- [x] **Veredicto: el mecanismo cruza los 3 editores tal como prometía la
      Capa 1 de portabilidad.** Misma `fw.db`, mismo repo, lecciones y
      telemetría compartidas sin fricción de datos en ningún caso. Las
      fricciones encontradas fueron de instalación/infraestructura, no del
      diseño de memoria compartida en sí — no se requiere ajustar
      `sync-agents.ps1` más allá de los fixes ya aplicados (BOM, fusión de
      CLAUDE.md, escalera de delegación).

Detalle completo de las 3 sesiones en `HYBRIS.md`. **6/6 → pasa a Fase B2.**

## Fase B2 — Piloto extendido (NexoContable, orgánico, sin fecha de corte)

**INICIADA 2026-07-07.** `fw onboard` corrido en `Nexo/nexocontable`
(DECISIONS_LOG/INCIDENT_LOG nacieron limpios, confirmado). A diferencia de
sesión 1 en Engram, esta vez la fusión manual del CLAUDE.md se hizo en el
mismo onboard, sin dejarla pendiente — incluye una nota de dominio propia:
en este repo, clase crítica cubre explícitamente `organization_id`,
asientos contables (partida doble) y todo lo que toque DIAN/invoicing/
payroll/sync con NexoPos, alineado con las 3 reglas "DO NOT BYPASS" que el
propio CLAUDE.md de NexoContable ya tenía. `fw doctor` 6/6, DB fresca
(`fw status`: 0 tareas, 0 lecciones) lista para acumular con el trabajo
real que Justin va a hacer ahí. Sin sesiones scriptadas — la telemetría se
acumula sola, al ritmo del trabajo normal.

- **H1** (lecciones reducen rechazos) y **H3** (F/tier-report da señal útil)
  se evalúan cuando `fw.db` de NexoContable acumule ≥10 tareas por grupo —
  sin fecha objetivo, ocurre al ritmo real del trabajo.
- Cuando `fw tier-report` deje de decir "sin evidencia" por primera vez en un
  proyecto real: es el primer dato genuino sobre si la escalera de
  delegación ahorra algo de verdad. Documentarlo en `HYBRIS.md`.
- Criterio de éxito, sin fecha: al menos 1 intervención (lección o sugerencia
  de tier-report) que Justin confirme como útil en retrospectiva.

## Fase OSS — Publicable opensource (activa 2026-07-19)

Paralela a B2/C: no reescribe el CLI. Objetivo = happy path en máquina limpia +
LICENSE + docs verdaderos. Detalle: `docs/SPEC_OSS_V01.md`, épicas
`docs/specs/OSS-0*.md`, contraste `docs/CONTRAST_MATRIX.md`.

## Fase C — Rollout

Orden por valor: Aiva (ya es spec-driven) → NexoContable → Nexopos → Propiedad Moderna
→ resto. En cada uno: init + sync-agents + fusión manual de CLAUDE.md (las reglas
DO-NOT-REVERT existentes se conservan intactas).

## Fase D — v1.1 / v2

- Hook de Claude Code que ejecute `sync-agents.ps1` al editar CLAUDE.md.
- Job de consolidación de memoria (sleep-cycle de proyecto).
- Daemon de regulación automática reutilizando `FreeEnergyCoordinator`,
  `HiveCriticalityEngine` y `AgentQualityTracker` de HiveMind (ya testeados: 321 tests)
  leyendo `fw.db` (tabla tasks).
- `cetro providers refresh` + `cetro mcp` (SPEC-ONLY hoy; `docs/specs/OSS-05-*.md`).

## Registro de decisiones del framework

El framework se gobierna a sí mismo: sus propios cambios de umbrales/plantillas van a
`docs/DECISIONS_LOG.md` de este repo, con la regla SPRT
simplificada: ≥10 casos de telemetría antes de cambiar un parámetro.
