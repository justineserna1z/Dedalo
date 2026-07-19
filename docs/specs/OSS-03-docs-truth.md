# Spec OSS-03 — Docs truth (README / HANDOFF / CHANGELOG / ADOPTION)

**Sprint:** Dedalo OSS v0.1
**Tarea:** OSS-03
**Estimado:** 2–3 h
**Depende de:** `docs/CONTRAST_MATRIX.md` (ya generada)
**Estado:** COMPLETADO (2026-07-19, TKT-145)
**Prioridad:** P0

---

## 1. OBJETIVO

Eliminar la mentira estructural: README/CHANGELOG listan como “pendiente”
comandos que ya están implementados y testeados (100/100).

## 2. CONTEXTO

| Documento | Problema |
|---|---|
| `README.md` | Estado “pendiente”: onboard, doctor, rebuild, graph, icaro, prod, tier-report |
| `CHANGELOG.md` 0.1.0 | Dice “9 specs de diseño para lo pendiente” |
| `HANDOFF.md` | Dice `install.ps1` no existe; el archivo sí existe |
| `ADOPTION.md` | Algunos ítems Fase A ya resueltos en código |

Fuente: `docs/CONTRAST_MATRIX.md`.

## 3. ENTREGABLES

**Modificar:**
```
README.md           # Estado real + matriz resumida + roadmap OSS corto
HANDOFF.md          # Fecha + gaps reales OSS (no backlog CLI fantasma)
CHANGELOG.md        # Entrada 0.1.x o nota “docs sync 2026-07-19”
ADOPTION.md         # Marcar deudas cerradas; apuntar a OSS v0.1
```

**No crear** features nuevas en esta tarea.

## 4. RESTRICCIONES

- No inventar comandos no presentes en `fw/fw.mjs` usage().
- No borrar HANDOFF histórico; añadir sección “Estado 2026-07-19”.

## 5. VERIFICACIÓN MECÁNICA

```
# Ningún "pendiente de implementar" en README para comandos que existen:
node -e "const u=require('fs').readFileSync('fw/fw.mjs','utf8'); const cmds=[...u.matchAll(/case '([^']+)'/g)].map(m=>m[1]); console.log(cmds.join(','))"
Select-String -Path README.md -Pattern 'pendiente de implementar'   # 0 o texto que no liste doctor/onboard/...
node --test fw/test/*.test.mjs
```

## 6. CRITERIO DE HECHO

Un lector nuevo entiende en ≤2 minutos: qué está built, qué falta solo para OSS.
