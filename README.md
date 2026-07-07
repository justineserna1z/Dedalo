# Dédalo — framework de trabajo con IA

> Sistema replicable de trabajo con agentes, destilado de los proyectos del workspace
> (Aiva, Engram, NexoContable, HiveMind, Anima). Ver `ARCHITECTURE.md` §Naming para
> la convención de nombres (Ícaro, Cetro, Trono, Hybris). Auditoría de origen: 2026-07-06.

## Mapa

| Ruta | Qué es |
|---|---|
| `ARCHITECTURE.md` | El diseño completo: 3 capas (proceso, memoria, regulación) |
| `ADOPTION.md` | Cómo migrar los proyectos existentes |
| `templates/` | SPEC_TEMPLATE, DECISIONS_LOG, INCIDENT_LOG, codex-prompt, CLAUDE.base, mcp.base |
| `skills/` | flow (7 etapas), module-audit (subagentes por arista), spec-dev (gobernanza) |
| `regulation/SPEC_REGULATION.md` | Capa adaptativa: tiering, índice F, backpressure, telemetría |
| `docs/SPEC_DATA_LAYER.md` | fw.db: lecciones+embeddings, costos, telemetría, opt-in de datos |
| `docs/SPEC_MODEL_ROUTING.md` | GPU-detección local, GLM-5.2, registro de proveedores, tiers |
| `docs/SPEC_SECURITY.md` | Perfiles dev/prod, `prod-unlock`, escaneo de secrets |
| `docs/SPEC_ONBOARDING.md` | Qué pasa al instalar en máquina/persona nueva |
| `docs/SPEC_MEMORY_GRAPH.md` | Grafo unificado código+conocimiento (efecto wow) |
| `docs/SPEC_PORTABILITY.md` | Cómo sobrevive a cambiar de editor de código |
| `fw/fw.mjs` | CLI funcional: lecciones+embeddings, telemetría, gpu-detect, config |
| `fw/models.json` | Registro de proveedores/tiers (editable, gobernado por evidencia) |
| `scripts/init-project.ps1` | Instala el framework en un proyecto |
| `scripts/sync-agents.ps1` | Genera AGENTS.md desde CLAUDE.md (fuente única) |

## Estado — construido vs. especificado

**Construido y probado en vivo:** `fw gpu-detect`, `fw config`, `fw task-start`,
`fw lesson-add`/`lessons-search`/`embed-pending` (con embeddings reales), `fw
task-close`/`review-add`/`status`, `init-project.ps1`, `sync-agents.ps1`.

**Especificado, pendiente de implementar** (siguiente fase de trabajo): `fw
onboard`, `fw doctor`, `fw rebuild`/`fw export`, `fw graph-render` + cliente MCP
embebido (`fw/mcp-client.mjs`), `fw icaro`, `fw prod-unlock`, `fw providers
refresh`, `fw tier-report`. Detalle de cada uno en su spec correspondiente (tabla
de arriba).

## Instalar en un proyecto

```powershell
cd Dedalo\scripts
.\init-project.ps1 -ProjectPath "C:\Users\justi\OneDrive\Desktop\Desktop\MiProyecto"
.\sync-agents.ps1  -ProjectPath "C:\Users\justi\OneDrive\Desktop\Desktop\MiProyecto"
```

## Principios (los 5 que no se negocian)

1. **Sin spec aprobado no se codea** una tarea no trivial.
2. **Decisiones CERRADAS son vinculantes** — conflicto = reportar y detenerse.
3. **Todo prompt delegado lleva scope negativo y verificación mecánica.**
4. **Lo crítico (dinero/auth/seguridad) no se delega.**
5. **Los incidentes se destilan hacia arriba**: INCIDENT_LOG → regla DO NOT REVERT.
