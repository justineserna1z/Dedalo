# [YYYY-MM-DD] — [Descripción corta de la tarea]

> Plantilla de prompt autocontenido para ejecutores sin contexto (Codex, `claude -p`,
> Cursor, subagente). Convención de nombre: `YYYY-MM-DD-descripcion.md`; sufijos:
> `-N-fases` (plan multi-fase), `-cursor-parallel`, `-test-battery`.
> Reglas: **autocontenido, exacto, restrictivo, verificable. Un dominio por prompt.**

## CONTEXTO

- Proyecto: [nombre, stack, cómo correr typecheck/tests]
- Comportamiento actual: [qué hace hoy el código relevante]
- Objetivo: [qué debe hacer después del cambio, en una oración]
- Decisiones vinculantes que aplican: [ARCH-03], [DATA-01] — no contradecirlas.

## CAMBIOS

### ━━━ CAMBIO 1 — [archivo exacto]

**Localiza:**
```ts
// código actual EXACTO (copiado del archivo, no aproximado)
```

**Reemplazar por:**
```ts
// código nuevo EXACTO
```

### ━━━ CAMBIO 2 — ...

## RESTRICCIONES (scope negativo)

- NO tocar [archivos/funciones/dominios explícitos].
- NO agregar dependencias nuevas.
- NO "mejorar" código adyacente aunque parezca obvio.

## VERIFICACIÓN

1. `npx tsc --noEmit` en verde. Errores pre-existentes esperados: [lista o "ninguno"].
2. Greps de confirmación:
   - `grep "nuevoSimbolo" src/...` → debe existir.
   - `grep "viejoSimbolo" src/...` → NO debe existir.
3. Prueba de comportamiento: [input concreto → output esperado, ej. "CLIENTE de org A
   → GET recurso de org B → 403"].
4. Tests del área: `npm run test -- [patrón]`.

## COMMIT

```
tipo(área): mensaje exacto del commit
```

## PROTOCOLO DE ERROR

3 intentos máximo. Si al tercer intento la verificación no pasa: detenerse, reportar
qué se intentó y qué falló. No improvisar soluciones fuera del scope.
