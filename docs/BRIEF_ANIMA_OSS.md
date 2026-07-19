# Brief de arranque — Dedalo OSS v0.1 (para Anima / agente siguiente)

> 2026-07-19. Leé esto **antes** de tocar código o abrir tickets.
> Repo: `Desktop/Dedalo`. Flujo: explorar → decidir → especificar → ejecutar.
> Esta sesión previa ya hizo explorar + contrastar + specs; tu trabajo es
> **cerrar orientación + scaffolding Memphigram + implementar P0**, no reabrir diseño.

---

## 1. Problema (1 línea)

Gobernar el trabajo con agentes de IA (specs, memoria, verificación) para que no sea improvisación sin rastro ni control.

## 2. Resultado concreto esperado

En máquina Windows limpia: `install.ps1` → `cetro doctor` → `lesson-add`/`lessons-search` → `task-close` → `sync-agents` en un proyecto de prueba — **sin** keys ni código de Memphigram.

## 3. Cerrado — NO reabrir

| Hecho | Implicación |
|---|---|
| Dedalo = proyecto propio en Memphigram (dogfooding), **separado** del backlog producto Memphigram/Engram | Tickets solo en proyecto **Dedalo**; nunca en "Memphigram" |
| Meta = OSS publicable; Memphigram sigue comercial | Boundary legal/docs obligatorio (OSS-01) |
| Backlog CLI v1 **10/10 hecho** | doctor/onboard/export/graph/icaro/prod/sleep/tier-report ya existen |
| Tests `node --test fw/test/*.test.mjs` → **100/100** | No “arreglar” el CLI inventando deuda falsa |
| `install.ps1` **existe** | HANDOFF viejo que decía lo contrario está obsoleto |
| `[ARCH-02]` cero deps en `fw/` | No `npm install` dentro de `fw/` |
| `[ARCH-01]` Windows-first v1 | No portar macOS/Linux en v0.1 |
| `[ARCH-06]` no `.exe` sin firmar | No SEA/Authenticode en este sprint |
| Agente **nunca** aprueba reviews ni cierra a CERRADO; **nunca** `resolve_ticket` de trabajo no hecho | Dogfooding honesto |
| Assign a sprint **solo** tras “súbelo” del humano | DOGFOODING §4 |

## 4. Mentira que ya corregimos (no la repitas)

El README decía que onboard/doctor/export/graph/icaro/prod/tier estaban “pendientes”.
**Falso.** Están en `fw/lib/*.mjs` + tests. Lo pendiente es **publicación OSS**, no re-implementar comandos.

Fuente: `docs/CONTRAST_MATRIX.md`.

## 5. Decisión pendiente (tu criterio)

`[PRODUCT-01]` en `docs/DECISIONS_LOG.md` está en **PROPUESTA**:

| Alt | Qué es | Criterio para elegir |
|---|---|---|
| **A (recomendada)** | Framework completo OSS (proceso + cetro + templates) | Cumple meta estratégica; audiencia = devs que gobiernan agentes |
| B | Solo CLI `fw/` público | Solo si Justin quiere minimizar superficie de soporte |
| C | Reference dump sin LICENSE/happy-path | **Rechazar** — no cumple “publicable” |

Licencia sugerida en A: **Apache-2.0** (MIT aceptable si pide simplicidad).

Si hay proyecto Dedalo en Memphigram y Justin dice OK → `create_decision` MDT (consume cuota; no inventes el cierre).
Si no hay MDT → pedí cierre humano y pasá `[PRODUCT-01]` a CERRADA en el log.

## 6. Orden de ejecución (no saltees)

```
0. cetro lessons-search "Dedalo OSS LICENSE happy-path sanitize"
1. MCP list_projects → ¿existe "Dedalo"?
   - NO → pedir UI create (nature PRODUCT). MCP no tiene create_project.
   - SÍ → list_documents / list_tickets; no duplicar.
2. Sprint "Dedalo OSS v0.1" → UI si no existe (MCP no tiene create_sprint).
3. Cerrar PRODUCT-01 (MDT o humano).
4. Implementar / documentar P0 en orden:
   OSS-03 docs truth (casi hecho) → OSS-01 LICENSE → OSS-04 sanitize → OSS-02 happy path
5. Subir SPECs grandes a Memphigram (type SPEC) + create_ticket 1 por épica.
6. Assign sprint SOLO con "súbelo".
7. Al cerrar sesión: task-close si hay task id; lesson-add si hay patrón transferible.
```

## 7. Qué implementar vs qué NO

| Hacé | No hagas |
|---|---|
| LICENSE + párrafo boundary Memphigram | Meter código/API Memphigram en el repo |
| `docs/HAPPY_PATH.md` + corrida en VM/usuario limpio | Reescribir doctor/onboard “porque el README viejo…” |
| Quitar `C:\Users\justi\...` de templates/instrucciones | Reescribir DECISIONS_LOG histórico (append-only) |
| Espejo SPEC + tickets en proyecto Dedalo | Tickets en proyecto Memphigram |
| Mantener 100/100 tests | `providers refresh` / `fw mcp` (post v0.1, OSS-05) |
| Fixes docs/contraste | Features grandes fuera de OSS-01…04 |

## 8. Criterios de calidad (Anima: usá esto como scorecard)

Antes de dar por bueno un paso:

1. **Verdad:** el README no promete comandos que no estén en `fw/fw.mjs` `usage()`.
2. **Boundary:** grep de keys/URLs Memphigram/secrets en docs públicos → 0.
3. **Portabilidad de install:** shims generados por `install.ps1` sin path de un solo usuario hardcodeado a mano.
4. **Happy path:** checklist OSS-02 8/8 o fallos documentados + fix.
5. **Tests:** `node --test fw/test/*.test.mjs` sigue 100/100.
6. **Español UTF-8:** no corromper tildes/ñ.
7. **Scripts `.ps1`:** ASCII puro en código del script (comentario ya documentado).

## 9. Memphigram — IDs reales (2026-07-19)

| Item | ID |
|---|---|
| Proyecto **Dedalo** | `0e3515ff-8ae9-4bd5-9be7-7fa79a718320` |
| Sprint **Dedalo OSS v0.1** | `da23a55a-7fcd-4cc4-8638-478c619a7214` (PLANIFICACION, 0→tickets pending assign) |
| No usar | Sprint Fase 2 dogfooding · Aiva S1 |

### Documentos subidos

| Doc | id |
|---|---|
| SPEC OSS v0.1 | `5ffdf4d5-c75e-49c5-8763-fce7ba28bede` |
| Matriz contraste | `d60de858-3310-409d-abfd-14a0f92d5dc3` |
| SPEC OSS-01 | `59449241-8fab-4636-bbd6-d937cf928d80` |
| SPEC OSS-02 | `8bccbd59-5275-4998-a45e-345cd2631ec1` |
| SPEC OSS-03 | `bd179f1c-9a0a-4a58-9753-4baa5b2266f8` |
| SPEC OSS-04 | `096cadd6-9a7c-495f-9a69-f52a057ad7c0` |
| Brief Anima | `db9f796c-9cb6-46b1-a1a9-9f167d3fd65e` |

### Tickets abiertos (listos; assign solo con «súbelo»)

| Ticket | Título | Prioridad | uuid |
|---|---|---|---|
| TKT-141 | [OSS-01] LICENSE + boundary | ALTA | `175ebf3d-0aab-452a-9c63-c92ac3ff9fb4` |
| TKT-142 | [OSS-02] Happy path máquina limpia | ALTA | `4f357b38-6338-4047-9274-227fb01c7345` |
| TKT-145 | [OSS-03] Docs truth | MEDIA | `d7e1de11-407c-4f68-b5ac-1696e0e73365` |
| TKT-143 | [OSS-04] Sanitize paths | MEDIA | `25ee1bd2-781f-4ccc-8973-d844f4febf9a` |
| TKT-144 | [OSS-05] Post-v0.1 providers+mcp | BAJA | `53983426-95b0-4852-bfaa-a8e4251ac948` |

**Al sprint:** OSS-01…05 ya RESUELTOS. Backlog adopción (2026-07-19, sin assign aún):

| Ticket | Título | uuid |
|---|---|---|
| TKT-146 | ADOPT-01 README landing | `cf001134-b18e-418b-ba05-039f2edb0536` |
| TKT-147 | ADOPT-02 GETTING_STARTED ES | `7e4138a1-1d4f-4b31-8f17-37d9c1bb59e0` |
| TKT-148 | ADOPT-03 VM happy path 8/8 | `e8945b64-bcb6-4fd5-bd8f-ec504b034946` |
| TKT-149 | ADOPT-04 docs EN | `65a3f52f-eee0-4d6c-8a05-b6664889f8f8` |
| TKT-150 | ADOPT-05 STATUS fuera del README | `6bde8c53-a61a-446b-be5c-0b6495ea7352` |

## 10. Lectura mínima (en este orden)

1. Este brief  
2. `docs/CONTRAST_MATRIX.md`  
3. `docs/SPEC_OSS_V01.md`  
4. `docs/specs/OSS-01` … `OSS-04`  
5. `docs/DECISIONS_LOG.md` — sobre todo ARCH-01/02/05/06 + PRODUCT-01  
6. `README.md` (ya sync 2026-07-19)  
7. `fw/fw.mjs` `usage()` — contrato real de comandos  

No hace falta releer todos los `docs/codex-prompts/` ni re-auditar el backlog 0–9.

## 11. One-liners para no perder el norte

- **Problema:** gobernar agentes, no autocompletar sin memoria.  
- **Resultado:** happy path limpio publicable.  
- **Trampa:** creer que falta implementar el CLI.  
- **Producto hermano:** Memphigram = comercial; Dedalo OSS = sin ese código.  
- **Permiso humano:** MDT, “súbelo”, create proyecto/sprint en UI.
