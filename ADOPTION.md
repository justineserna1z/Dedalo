# Plan de adopción

> Orden recomendado. Cada paso es reversible y no rompe lo existente.

## Fase A — Deudas urgentes (antes de migrar nada)

1. **Regenerar los AGENTS.md desviados** con `sync-agents.ps1`:
   - `Aiva/Aiva` (contradice la arquitectura v2 actual — riesgo activo)
   - `Sistemas/Engram` (le faltan las decisiones críticas 3–8)
   - `Nexo/Nexopos` (corrupción "Codex API")
2. **Localizar y versionar el fuente de `engram.exe`** (hoy solo binario en
   `C:/Users/justi/bin/`). Es la pieza núcleo de memoria del framework.
3. Eliminar o documentar `Sistemas/MCP/Liin/` (vacía).
4. **Sacar las DBs de OneDrive** (`SPEC_DATA_LAYER.md` §1): script que mueve
   `.engram/` y cualquier `.framework/fw.db` existente a `%LOCALAPPDATA%\fw\`,
   reescribe los `.mcp.json`/`config.json` afectados, y corre
   `PRAGMA integrity_check` antes de dar por buena la migración. **Nota de
   implementación pendiente:** `fw.mjs` hoy escribe en `<root>/.framework/fw.db`
   (dentro de OneDrive) — falta el `FW_DATA_DIR` real en el código, hoy solo
   especificado. Hacerlo antes del piloto (Fase B), no después.
5. Perfiles de entorno y `prod-unlock` (`SPEC_SECURITY.md`) — sin esto, el piloto
   en Engram correría con el `.mcp.json` de siempre, que no distingue dev de prod.

## Fase B — Piloto (1 proyecto, 1–2 semanas)

Candidato recomendado: **Sistemas/Engram** (ya tiene el flujo, los codex-prompts y el
INCIDENT_LOG — la migración es mínima y el contraste con la telemetría será visible).

1. `init-project.ps1` (no sobreescribe lo existente).
2. Reemplazar las skills locales por las del framework (unificar las 3 copias del flujo).
3. Empezar a registrar telemetría en cada tarea delegada.
4. Aplicar la regulación manual (checklist F, backpressure) del SPEC_REGULATION.

**Criterio de éxito del piloto:** 2 semanas de telemetría + al menos 1 intervención de
regulación que haya evitado un problema real (documentarla en el INCIDENT_LOG del framework).

## Fase C — Rollout

Orden por valor: Aiva (ya es spec-driven) → NexoContable → Nexopos → Propiedad Moderna
→ resto. En cada uno: init + sync-agents + fusión manual de CLAUDE.md (las reglas
DO-NOT-REVERT existentes se conservan intactas).

## Fase D — v1.1 / v2

- Hook de Claude Code que ejecute `sync-agents.ps1` al editar CLAUDE.md.
- Job de consolidación de memoria (sleep-cycle de proyecto).
- Daemon de regulación automática reutilizando `FreeEnergyCoordinator`,
  `HiveCriticalityEngine` y `AgentQualityTracker` de HiveMind (ya testeados: 321 tests)
  leyendo `.framework/telemetry.jsonl`.

## Registro de decisiones del framework

El framework se gobierna a sí mismo: sus propios cambios de umbrales/plantillas van a
`docs/DECISIONS_LOG.md` de este repo (crear al primer cambio), con la regla SPRT
simplificada: ≥10 casos de telemetría antes de cambiar un parámetro.
