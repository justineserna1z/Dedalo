# INCIDENT LOG — [PROYECTO]

> Post-mortems de incidentes en producción o bugs graves. Cada incidente debe destilar
> una **regla preventiva**; si la regla es arquitectónica, se promueve al CLAUDE.md como
> regla **DO NOT REVERT/BYPASS** (formato al final).

---

## YYYY-MM-DD — Título del incidente

**Síntoma:** Qué se observó (mensaje de error, comportamiento, quién lo reportó).

**Causa raíz:** La causa real, no el síntoma intermedio. Archivo:línea si aplica.

**Fix:** Qué se cambió (commit).

**Regla preventiva:** La lección transferible, redactada como regla verificable.

**¿Promovida a CLAUDE.md?** Sí → [nombre de la regla] | No → por qué.

---

## Formato de regla promovida (en CLAUDE.md)

```markdown
### ⚠️ DO NOT REVERT: [Título]
**Why** (YYYY-MM-DD): resumen del incidente que originó la regla.
**Rules:**
- ✅ Hacer siempre X
- ❌ Nunca hacer Y
**See:** ruta/al/archivo.ts, docs/INCIDENT_LOG.md#YYYY-MM-DD
```
