# CLAUDE.md — [PROYECTO]

> **Fuente única de instrucciones para agentes.** `AGENTS.md` se genera desde este
> archivo con `scripts/sync-agents.ps1` — nunca editarlo a mano.
> Este proyecto sigue Dédalo (ver `ARCHITECTURE.md` en el clon del framework).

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
- **Al empezar cualquier tarea no trivial, correr `cetro lessons-search
  "<descripción + archivos>"` e incluir las lecciones relevantes en el
  plan** — esto es automático, no esperar a que el usuario lo pida.
  (`cetro` es el comando global de Dédalo — `scripts/install.ps1` lo deja en
  `%USERPROFILE%\bin` por defecto, en el PATH de usuario; funciona desde
  cualquier carpeta, no depende de rutas relativas al clon.)
- **Antes de arrancar, revisar si existe `HANDOFF_SESSION.md`** en la raíz del
  proyecto — es el snapshot de la última sesión interrumpida (plan, próximo
  paso, ticket activo, estado de git). Si existe, leerlo primero en vez de
  preguntar "¿en qué estábamos?". Al terminar de absorberlo (o cerrar la
  tarea), correr `cetro handoff --clear`.
- Sin spec aprobado en `docs/specs/` no se implementa (tareas no triviales).
- Las decisiones CERRADAS de `docs/DECISIONS_LOG.md` son vinculantes: ante conflicto,
  reportar y detenerse.
- Todo prompt delegado sigue `docs/codex-prompts/` (plantilla del framework) y se archiva.
- **Gate pre-commit:** typecheck en verde + greps de confirmación + prueba de
  comportamiento + tests del área.
- **Al cerrar cada tarea, correr `cetro task-close --task ID --tipo ... --clase ...
  --modelo ... --resultado ... --dur N --est N`** (Etapa 7 del flujo). Si hubo
  rechazo de review: `cetro review-add`. Si se aprendió algo transferible:
  `cetro lesson-add --kind incident|pattern "..."`. Estos comandos los ejecuta el
  agente, no el usuario — no preguntar, simplemente correrlos al terminar.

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
