---
name: module-audit
description: |
  Auditoría profunda de un módulo o dominio con subagentes en paralelo, informe
  consolidado, plan spec-driven en fases atómicas y checklist QA. Usar cuando el
  usuario diga "revisemos el módulo de X", "auditar X", "gaps en X", "explorar a fondo X",
  o quiera rehacer/revisar un dominio entero antes de codear. Complementa la skill flow —
  no reemplaza commit/verificación/documentación.
---

# Module Audit — subagentes por arista + plan atómico

Patrón probado en Engram (auditoría de Proyectos, 2026-06-29). Rentable solo para
trabajo que abarca un módulo entero — para tareas puntuales usar flow directamente
(hallazgo HiveMind H3: multi-agente en tareas simples = misma calidad, 30× el tiempo).

## 1. AUDITAR — 3 a 5 subagentes Explore en paralelo, uno por arista

| Arista | Pregunta guía |
|---|---|
| UI/UX | Flujos, estados vacío/error/carga, mobile, permisos en pantalla |
| Backend API | Endpoints, DTOs, validaciones, reglas de negocio |
| Datos/Memoria | Schema, migraciones, embeddings/RAG, side effects de editar/borrar |
| Seguridad/tenant | Aislamiento por tenant, IDOR, roles, feature gates |
| Integraciones | Módulos que consumen o emiten eventos hacia este dominio |

Cada subagente reporta hallazgos con **archivo:línea** (bugs CONFIRMADOS vs sospechas).
**La consolidación no se delega** — la hace el agente principal.

## 2. CONSOLIDAR

Informe único: estado verificado, bugs confirmados, gaps priorizados por
impacto/esfuerzo, decisiones de producto que requieren al humano (tabla para
confirmar antes de planear).

## 3. PLANEAR — fases atómicas

Plan spec-driven: tareas de ≤2 h con criterio de aceptación verificable, clasificadas
por la escalera de delegación (mecánica/estándar/crítica), con orden y dependencias.
1 fase = 1 commit; typecheck + tests verdes entre fases.

## 4. EJECUTAR — secuencial supervisado

Cada fase con su spec Localiza/Cambio/Verificación. Aplicar regulación: si F sube
(rechazos, desvíos >2× estimado), subir tier o congelar (SPEC_REGULATION.md).

## 5. QA — checklist final

Verificación de comportamiento extremo a extremo (incluye caso de tenant cruzado →
403), typecheck y suite completa del área, telemetría registrada, y documentación
(DECISIONS_LOG/INCIDENT_LOG/CLAUDE.md) actualizada.
