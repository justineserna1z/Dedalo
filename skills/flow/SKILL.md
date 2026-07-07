---
name: flow
description: |
  Flujo de trabajo estándar del framework para cualquier proyecto. Usar SIEMPRE que el
  usuario inicie trabajo en un módulo, feature, bug o mejora: "vamos con X", "empecemos Y",
  "siguiente feature", "hay un bug en", "revisemos Z", "implementa", "desarrolla".
  También cuando pregunte cómo funciona algo del sistema o pida una mejora.
  Guía el ciclo completo: explorar → decidir → especificar → ejecutar → commit/push →
  verificar → documentar.
---

# Flow — flujo de 7 etapas

Generalización de engram-workflow / nexocontable-workflow / spec-dev, probado en
Engram, NexoContable y Aiva.

## 1. EXPLORAR

Leer el código relevante antes de proponer nada: controller/service/componente,
estado actual, gaps. Consultar memoria en este orden: **`fw lessons-search
"<descripción + archivos>"`** (lecciones estructuradas del framework — constraints
primero, obligatorio, sin esperar a que el usuario lo pida), luego `mem_search` de
Engram y `claude-mem` si el MCP está disponible (memoria de sesión/observaciones).
El DECISIONS_LOG del proyecto se lee siempre, con o sin MCP. **No proponer
soluciones sin haber leído el código.**
Los documentos describen intención; el repo describe realidad — si difieren, la
realidad manda y se reporta.

## 2. DECIDIR

Cambios con tradeoffs o impacto arquitectónico: presentar opciones con pros/contras
concretos y riesgos reales; esperar confirmación. Fixes obvios: pasar directo a 3.
Si la decisión contradice una entrada CERRADA del DECISIONS_LOG: **reportar y detenerse.**

## 3. ESPECIFICAR

Tarea no trivial → spec (`templates/SPEC_TEMPLATE.md`) o codex-prompt
(`templates/codex-prompt-template.md`): autocontenido, exacto,
con RESTRICCIONES (scope negativo) y VERIFICACIÓN mecánica. Archivar en
`docs/codex-prompts/YYYY-MM-DD-*.md`. Clasificar por la escalera de delegación:
mecánica→Haiku, estándar→Sonnet, **crítica (dinero/auth/seguridad)→agente principal**.

## 4. EJECUTAR

Según el tier. Protocolo de error del ejecutor: 3 intentos → detenerse y reportar.
Si la sesión acumula fallos (2 rechazos o errores seguidos): backpressure —
consolidar lo verificado antes de aceptar más trabajo.

## 5. COMMIT / PUSH

Un commit por unidad verificable, mensaje prescrito en el spec. Nunca mezclar dominios.

## 6. VERIFICAR

Gate no negociable: typecheck en verde (anotando pre-existentes) + greps de
confirmación (existe lo nuevo, no existe lo viejo) + **prueba de comportamiento**
(input concreto → output esperado) + tests del área.

## 7. DOCUMENTAR

- **`fw task-close --task ID --tipo ... --clase ... --modelo ... --resultado ...
  --dur N --est N`** — siempre, sin que el usuario lo pida.
- Rechazo de review → `fw review-add --task ID --categoria ... "detalle"`.
- Lección transferible → `fw lesson-add --kind incident|pattern|constraint "..."`.
- Decisión nueva → entrada en DECISIONS_LOG.
- Incidente/bug grave → INCIDENT_LOG; si la lección es arquitectónica, promover
  regla DO NOT REVERT al CLAUDE.md.
- Guardar en memoria de sesión (`mem_save` de Engram) lo no derivable del código.
