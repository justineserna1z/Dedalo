# Spec OSS-04 — Sanitizar paths personales y copy de máquina única

**Sprint:** Dedalo OSS v0.1
**Tarea:** OSS-04
**Estimado:** 1–2 h
**Depende de:** OSS-03
**Estado:** COMPLETADO (2026-07-19, TKT-143)
**Prioridad:** P1

---

## 1. OBJETIVO

Quitar de templates y docs orientados a terceros las rutas
`C:\Users\justi\...` y cualquier copy que asuma una sola máquina.

## 2. ENTREGABLES

**Modificar (lista mínima a grepear):**
```
templates/CLAUDE.base.md
docs/SPEC_PORTABILITY.md
README.md                    # ejemplos con <ProjectPath> genérico
HANDOFF.md                   # puede conservar rutas históricas en narración;
                             # separar “histórico” vs “instrucciones actuales”
```

Sustituir por: `%USERPROFILE%\bin`, `$env:USERPROFILE\bin`, o
“el directorio bin del instalador (`install.ps1 -BinDir`)”.

## 3. RESTRICCIONES

- No reescribir DECISIONS_LOG histórico (append-only; las rutas en decisiones
  CERRADAS son evidencia, no instrucciones de install).
- No tocar `docs/export/*.jsonl` en esta tarea (contenido de lecciones OK).

## 4. VERIFICACIÓN MECÁNICA

```
rg -n "C:\\\\Users\\\\justi" templates README.md docs/SPEC_PORTABILITY.md docs/HAPPY_PATH.md docs/SPEC_OSS_V01.md
# → 0 hits en archivos de instrucción pública
```

## 5. CRITERIO DE HECHO

Un clon en otra cuenta Windows no encuentra su username hardcodeado en
templates generados por `init-project` / `sync-agents`.
