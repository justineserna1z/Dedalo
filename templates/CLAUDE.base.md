# CLAUDE.md — [PROYECTO]

> **Fuente única de instrucciones para agentes.** `AGENTS.md` se genera desde este
> archivo con `scripts/sync-agents.ps1` — nunca editarlo a mano.
> Este proyecto sigue el Framework (ver `Desktop/Framework/ARCHITECTURE.md`).

## Proyecto

[Descripción en 2-3 líneas: qué es, stack, dónde se despliega.]

## Comandos

```bash
# dev / build / typecheck / test — los reales del proyecto
```

## Flujo de trabajo (obligatorio)

Sigue el flujo de 7 etapas: **explorar → decidir → especificar → ejecutar →
commit/push → verificar → documentar** (skill `flow`).

- No proponer soluciones sin leer el código involucrado.
- Sin spec aprobado en `docs/specs/` no se implementa (tareas no triviales).
- Las decisiones CERRADAS de `docs/DECISIONS_LOG.md` son vinculantes: ante conflicto,
  reportar y detenerse.
- Todo prompt delegado sigue `docs/codex-prompts/` (plantilla del framework) y se archiva.
- **Gate pre-commit:** typecheck en verde + greps de confirmación + prueba de
  comportamiento + tests del área.
- Al cerrar cada tarea delegada, registrar la línea de telemetría en
  `.framework/telemetry.jsonl` (formato en `Framework/regulation/SPEC_REGULATION.md`).

## Escalera de delegación

Mecánica → Haiku · Estándar → Sonnet · **Crítica (dinero/auth/seguridad/stock/webhooks)
→ agente principal, nunca delegada.** La clase de riesgo pone techo; el complexity
score solo puede subir el tier.

## Convenciones del dominio

- [Multi-tenancy: toda query filtra por `tenantId`/`organizationId`.]
- [Idioma: español UTF-8 — nunca corromper tildes (á é í ó ú ñ).]
- [Dinero: enteros/Decimal, nunca float.]

## Reglas críticas (DO NOT REVERT)

<!-- Promovidas desde docs/INCIDENT_LOG.md. Formato: -->

### ⚠️ DO NOT REVERT: [Título]
**Why** (YYYY-MM-DD): incidente que la originó.
**Rules:**
- ✅ ...
- ❌ ...
**See:** archivo, docs/INCIDENT_LOG.md#fecha
