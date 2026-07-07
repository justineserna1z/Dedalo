# HYBRIS — Log de experimentos de Dédalo

> El framework audita su propia soberbia. Formato heredado del EXPERIMENT_LOG de
> HiveMind (el artefacto más valioso de esa investigación): hipótesis falsable →
> método → n → resultado → veredicto. Una hipótesis sin método de medición no se
> anota — se reformula hasta que sea falsable.
>
> Regla: los veredictos pueden ser incómodos. H3 de HiveMind ("multi-agente
> siempre ayuda") resultó FALSA en tareas simples y esa falsificación vale más
> que diez confirmaciones.

---

## Hipótesis abiertas (v1 — definidas 2026-07-07, sin datos aún)

### H5 — El boost por uso infla scores con búsquedas de verificación (n=4, señal real)

**Observación que la origina:** la misma query de verificación ("streaming de
chat" → constraint SSE/Coolify) ha devuelto scores crecientes en cada gate:
0.629 → 0.738 → 0.768 → 0.856. La causa es conocida: `lessons-search` aplica
`use_boost` (+0.05) a todo resultado devuelto, y las búsquedas de verificación
post-tarea cuentan como "uso" aunque nadie consumió la lección para trabajar.
**Por qué importa:** con suficientes verificaciones, las lecciones-canario
dominarán el ranking por peso acumulado artificial, desplazando lecciones
relevantes de menor historial — el retrieval se degrada precisamente por medirlo.
**Predicción falsable:** si se distingue búsqueda de trabajo vs verificación
(flag `--no-boost` en los gates), los scores de canario se estabilizan y el
top-K para queries nuevas no pierde diversidad.
**Método propuesto:** agregar `--no-boost` a `lessons-search` (cambio de
parámetro → requiere esta entrada como evidencia inicial + decisión en
DECISIONS_LOG cuando n≥10 casos); mientras tanto, registrar el score de la
query canaria en cada gate para acumular la serie.
**Estado:** ABIERTA, n=4. No se cambia nada aún — [PROCESS-03] exige ≥10 casos.

### H1 — Las lecciones inyectadas en Fase 0 reducen la tasa de rechazo

**Predicción falsable:** las tareas cuyo prompt incluyó resultados de
`fw lessons-search` tendrán una tasa de rechazo de review menor que las que no,
a igual clase y tipo.
**Método:** registrar en telemetría el flag `con_lecciones` (pendiente de agregar
a `fw task-close`); comparar tasas cuando n≥20 (≥10 por grupo).
**Estado:** SIN DATOS.

### H2 — La escalera de delegación reduce costo sin subir rechazos

**Predicción falsable:** el costo por tarea *aprobada* con tiering (T1 para
mecánica, T2 estándar) es menor que ejecutarlo todo en T3, sin que la tasa de
rechazo suba más de 5 puntos.
**Método:** requiere captura de costo (SPEC_DATA_LAYER §6). Comparar
`costo_usd/aprobada` por clase cuando n≥20.
**Estado:** SIN DATOS (bloqueada por implementación de costos).

### H3 — El checklist F evita sesiones desbocadas sin frenar de más

**Predicción falsable:** las intervenciones en modo active/critical evitarán al
menos 1 problema real (medido con el campo `util` de `interventions`) por cada
falso positivo que frene trabajo sano.
**Método:** registrar cada intervención con `util` 1/0 al cierre del bloque;
evaluar el ratio cuando n≥10 intervenciones.
**Estado:** SIN DATOS.

### H4 — Ícaro con think:false mantiene exactitud en sus casos validados

**Predicción falsable:** en clasificación de 1 etiqueta y resúmenes ≤15 palabras,
`gemma4:e2b` con `think:false` acierta ≥90% contra el juicio del orquestador.
**Método:** los usos de `fw icaro` se registran (`modelo:"icaro-e2b"`); muestrear
20 y calificarlos.
**Estado:** benchmark inicial 2026-07-07 (4 casos: 3 ✅, 1 ❌ extracción
multi-campo — excluida del alcance por diseño). Muestra en uso real (n=3,
2026-07-07, con personalidad caveman activa): pregunta SSE → ✅ citó la
constraint textual; "float o entero para dinero" → ✅ "Entero." con
[revisar en T2] correcto; clasificación mecanica/estandar/critica →
❌ respondió "Renombramiento." en vez de la etiqueta (el system prompt
caveman puede estar comprimiendo de más la instrucción de formato).
Parcial: 5/7 aciertos. Seguir muestreando hasta n=20.

---

## Falsificaciones heredadas (de HiveMind, base empírica del diseño)

| Hipótesis | Veredicto | Consecuencia en Dédalo |
|---|---|---|
| "Multi-agente mejora toda tarea" | **FALSA** en tareas simples (10/10 vs 10/10 de calidad, 45 min vs 82 s) | `module-audit` solo para módulos enteros; árbol de decisión en ARCHITECTURE |
| "Un reviewer con evidencia ejecutable detecta más que 'revisa que funcione'" | VERDADERA (7/7 vs 37.5%) | Gate de verificación no negociable |
| "La calidad del spec previene bugs mejor que el QA los detecta" | VERDADERA | Todo el peso del framework en la fase de especificación |

---

<!-- Nuevos experimentos se agregan arriba de "Falsificaciones heredadas". -->
