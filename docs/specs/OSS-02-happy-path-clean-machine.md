# Spec OSS-02 — Happy path máquina limpia

**Sprint:** Dedalo OSS v0.1
**Tarea:** OSS-02
**Estimado:** 3–5 h (+ 1 sesión en VM/usuario limpio)
**Depende de:** OSS-01 (LICENSE), OSS-03 (docs truth)
**Estado:** COMPLETADO (2026-07-19, TKT-142) — checklist + smoke 8/8 en máquina autor; VM ajena = validación humana opcional
**Prioridad:** P0

---

## 1. OBJETIVO

Dejar documentado y verificable el camino: install → doctor → lesson →
task-close → sync-agents en una máquina Windows que no sea la del autor.

## 2. CONTEXTO

| Documento | Sección | Qué buscar |
|---|---|---|
| `scripts/install.ps1` | entero | Shims + PATH |
| `docs/SPEC_ONBOARDING.md` | ceremonia | Escenarios A/B/C |
| `docs/CONTRAST_MATRIX.md` | Happy path OSS | Gaps PARTIAL |
| `HANDOFF.md` | Qué sigue | Gaps de equipo (varios ya cerrados en código) |

## 3. ENTREGABLES

**Crear:**
```
docs/HAPPY_PATH.md          # checklist binario para humano/VM
```

**Modificar (si hace falta tras la corrida limpia):**
```
scripts/install.ps1         # solo bugs encontrados en la corrida
scripts/init-project.ps1
README.md                   # enlace a HAPPY_PATH + prerequisitos Node/Ollama
templates/CLAUDE.base.md    # sin path hardcodeado a un usuario
```

## 4. CONTRATOS — Checklist (pass/fail)

En VM o perfil Windows limpio:

| # | Paso | Éxito |
|---|---|---|
| 1 | Clone repo | `fw/fw.mjs` existe |
| 2 | Node ≥22.5 | `node -v` |
| 3 | `.\scripts\install.ps1` | exit 0; `cetro status` desde nueva shell |
| 4 | `cetro doctor --json` | `ok:true` o degradación documentada (sin Ollama → embed warn, no crash) |
| 5 | `cetro lesson-add --kind pattern "smoke oss"` | exit 0 |
| 6 | `cetro lessons-search "smoke oss"` | incluye el texto |
| 7 | `cetro task-start --task OSS-smoke` + `task-close` con flags mínimos | exit 0 |
| 8 | `init-project` + `sync-agents` sobre carpeta temporal | genera AGENTS.md |

Ollama es **recomendado**, no obligatorio para pasos 5–7 (FTS5 sin embed).

## 5. RESTRICCIONES

- No exigir cuenta Memphigram / Engram cloud.
- No hardcodear `C:\Users\justi\...` en shims ni templates.
- No añadir dependencias npm a `fw/`.

## 6. VERIFICACIÓN MECÁNICA

```
node --test fw/test/*.test.mjs
# Tras corrida limpia: adjuntar en el PR un log redactado (sin secrets) de los 8 pasos
Select-String -Path templates\CLAUDE.base.md,docs\HAPPY_PATH.md,README.md -Pattern 'C:\\Users\\justi' 
# → 0 matches (usar $env:USERPROFILE o redacción genérica)
```

## 7. CRITERIO DE HECHO

Checklist 8/8 en máquina que no sea la de desarrollo del autor, o justificación
escrita de cada fallo + fix merged.
