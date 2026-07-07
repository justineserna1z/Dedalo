# Prompt archivado — Tareas 7, 8, 9 (prod-unlock, costos, sleep, tier-report)

> Fecha: 2026-07-07 · Ejecutor: Cursor

## TAREA 7 — fw prod-unlock (spec: docs/SPEC_SECURITY.md §4)

fw/lib/prod.mjs + case en dispatcher.

- fw prod-unlock --reason "..." [--ttl 30m]: --reason OBLIGATORIO (sin él: exit 1). TTL parsea "30m"/"2h" (default params.prod.default_ttl_minutes=30 → defaults.json). Escribe en .framework/config.json: prod_unlock:{reason, granted_at, expires_at} y agrega fila a <root>/PROD_ACCESS_LOG.md (crearlo con header si falta): | fecha | motivo | ttl | estado |. El log SÍ se versiona en git; las credenciales jamás.
- fw prod-status: muestra si hay ventana activa (y minutos restantes) o no. --json: {active, reason, expires_at, remaining_min}. Expirada → la limpia de config y la marca "expirada" en el log al consultar.
- fw prod-lock: cierra la ventana antes del TTL, anota "cerrada manualmente".
- API exportada isProdUnlocked(root) → para que futuras integraciones (agentes, hooks) consulten antes de operaciones de prod.
- La DETECCIÓN pasiva de entorno prod (spec §4) NO es de esta tarea — es responsabilidad de los CLAUDE.md de cada proyecto; documenta eso en un comentario del módulo.

COMMIT 1: "fw prod-unlock/status/lock: ventana de prod, TTL y log auditable"

## TAREA 8 — Captura de costos (spec: docs/SPEC_DATA_LAYER.md §6)

Extiende fw/lib/telemetry.mjs (sin comando nuevo):

- Schema: tasks gana columnas tokens_in, tokens_out, costo_usd, costo_estimado (INTEGER 0/1). Migración idempotente ALTER TABLE.
- fw task-close auto-importa desde ~/.claude/projects/<slug>/*.jsonl en ventana task-start.
- costo_usd desde fw/models.json prices_per_M_usd (null salvo zhipu/glm-5.2).
- Estimación por duración×clase solo si params.cost.estimate_enabled (default false).

COMMIT 2: "telemetría de costos: tokens/costo_usd con auto-import de transcripts Claude Code, precios editables, estimación opt-in"

## TAREA 9 — fw sleep + fw tier-report

- fw sleep [--dry-run]: embed-pending, dedup, decay, export, integrity_check. Log en sleep.log.
- scripts/register-sleep-task.ps1 — Task Scheduler 4:00am, idempotente /f.
- Promoción global.db FUERA de v1.
- fw tier-report: sugerencias solo con n >= 10.

COMMIT 3: "fw sleep (dedup+decay+export con dry-run) + fw tier-report (sugerencias solo con evidencia) + registro opcional en Task Scheduler"
