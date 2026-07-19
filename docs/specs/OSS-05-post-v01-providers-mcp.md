# Spec OSS-05 — Roadmap post-v0.1 (providers refresh + fw mcp)

**Sprint:** post OSS v0.1 (no bloquear release)
**Tarea:** OSS-05
**Estimado:** 1 día (providers) + 2–3 días (mcp server)
**Depende de:** v0.1 publicado
**Estado:** COMPLETADO (2026-07-19, TKT-144)
**Prioridad:** P2

---

## 1. OBJETIVO

Registrar como trabajo **explícitamente fuera de v0.1** dos promesas que hoy
existen solo en docs/`models.json`:

1. `cetro providers refresh` — actualizar tamaños/metadatos de `models.json`
   con evidencia, sin inventar precios.
2. `cetro mcp` — server stdio (`fw_lessons_search`, `fw_task_close`,
   `fw_lesson_add`, `fw_status`) según SPEC_PORTABILITY Capa C.

## 2. CONTEXTO

| Señal | Archivo |
|---|---|
| Comentario `_comment` menciona `fw providers refresh` | `fw/models.json` |
| Capa C MCP v1.1 | `docs/SPEC_PORTABILITY.md` |
| Matriz | `docs/CONTRAST_MATRIX.md` → SPEC-ONLY |

## 3. ENTREGABLES (cuando se abra el sprint)

- Specs de implementación separadas (no esta): `SPEC_PROVIDERS_REFRESH.md`,
  ampliación de SPEC_PORTABILITY o SPEC_CLI_CONTRACT.
- Tests + comando en `fw.mjs` usage().
- Actualizar CONTRAST_MATRIX a COVERED.

## 4. RESTRICCIONES

- No implementar en el sprint OSS v0.1.
- No añadir deps npm ([ARCH-02]).
- Precios: solo fuentes verificadas ([DATA-04]).

## 5. VERIFICACIÓN (futura)

```
node fw/fw.mjs providers refresh --json   # exit 0, diff models.json gobernado
node fw/fw.mjs mcp --help                 # o subcomando documentado
```
