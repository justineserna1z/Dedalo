# Dédalo

**AI agent work framework** — proceso, memoria institucional y cierre verificable
en tu máquina, sin SaaS obligatorio. CLI: `cetro`.

Hoy los agentes improvisan entre editores y se pierde el aprendizaje. Dédalo te
da el marco y el CLI para que lo que aprendés **quede** y lo crítico no se
delegue a ciegas.

> **Not affiliated with [dedalo.dev](https://dedalo.dev/)** (Cultural Heritage CMS).
> Este proyecto es un framework de trabajo con agentes de IA; aquel es un CMS OSS
> de patrimonio cultural. Productos distintos, mismo nombre mitológico.

## En 60 segundos

```powershell
git clone https://github.com/andrewcorpdesing-coder/Dedalo.git
cd Dedalo\scripts
.\install.ps1
# Abrí una terminal nueva:
cetro doctor
cetro lesson-add --kind pattern "mi primera leccion"
cetro lessons-search "primera leccion"
```

Resultado esperado: `cetro` en el PATH, doctor en verde (o degradación clara sin
Ollama), y la lección aparece en la búsqueda.

## Requisitos

| | |
|---|---|
| SO | **Windows 10/11** (v1; PowerShell) |
| Runtime | **Node.js ≥ 22.5** (ideal 24) |
| Opcional | [Ollama](https://ollama.com) + `embeddinggemma` (mejor búsqueda semántica; sin él hay FTS5) |
| No hace falta | cuenta Memphigram, API keys de cloud |

## Instalar en un proyecto tuyo

```powershell
cd Dedalo\scripts
.\init-project.ps1 -ProjectPath "C:\path\to\MiProyecto"
.\sync-agents.ps1  -ProjectPath "C:\path\to\MiProyecto"
```

Eso deja templates, skills del flujo de 7 etapas y genera `AGENTS.md` /
reglas de Cursor desde `CLAUDE.md`.

## Qué podés hacer solo con Dédalo

- Guardar y recuperar **lecciones** entre sesiones y editores  
- Cerrar tareas con **telemetría** (`task-start` / `task-close`)  
- Preflight (`doctor`), ceremonia (`onboard`), export/rebuild vía git  
- Advisor local (`icaro`), mapa (`graph-render`), MCP stdio (`cetro mcp`)  
- Proceso: explorar → decidir → especificar → ejecutar → verificar → documentar  

Tutorial 5–10 min: **[`docs/GETTING_STARTED.md`](docs/GETTING_STARTED.md)**

Checklist máquina limpia / VM: [`docs/HAPPY_PATH.md`](docs/HAPPY_PATH.md) · plan VM: [`docs/VM_TEST_PLAN.md`](docs/VM_TEST_PLAN.md)

## Principios (no negociables)

1. Sin spec aprobado no se codea una tarea no trivial.  
2. Decisiones CERRADAS son vinculantes — conflicto = reportar y detenerse.  
3. Todo prompt delegado lleva scope negativo y verificación mecánica.  
4. Lo crítico (dinero / auth / seguridad) no se delega.  
5. Los incidentes se destilan hacia arriba (INCIDENT_LOG → regla DO NOT REVERT).

## Documentación

| Empezá por | |
|---|---|
| [`docs/HAPPY_PATH.md`](docs/HAPPY_PATH.md) | 8 pasos install → sync-agents |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Diseño (3 capas) y nombres (Ícaro, Cetro, …) |
| [`docs/STATUS.md`](docs/STATUS.md) | Qué está construido / estado interno del repo |
| [`HANDOFF.md`](HANDOFF.md) | Continuidad para agentes que trabajan *en* Dédalo |

## Licencia

[Apache License 2.0](LICENSE) — ver también [`NOTICE`](NOTICE).

## Relación con Memphigram

**Memphigram** es un producto comercial aparte (tickets, sprints, decisiones).
Dédalo OSS no incluye su código ni API keys; el happy path de arriba **no**
requiere cuenta Memphigram. Usar el MCP de Memphigram es opcional y externo a
este repo.
