# SPEC — Onboarding

> Qué pasa exactamente, comando por comando, cuando alguien (un miembro del equipo,
> un junior, Justin en máquina nueva) recibe un proyecto con Dédalo instalado.
> Detallado antes de implementar — v2 de esta spec, 2026-07-07.

## Separación de responsabilidad (la confusión que esta versión corrige)

La v1 de esta spec mezclaba "instalar el software" con "recibir a la persona". Se
separan en dos momentos con dueños distintos:

| Momento | Comando | Qué es | Cuándo corre |
|---|---|---|---|
| **Instalación** | `init-project.ps1` | Mecánico, idempotente, silencioso — copia plantillas/skills/`.mcp.json` | Una vez por proyecto (lo corre el orquestador al adoptar Dédalo) |
| **Ceremonia** | `fw onboard` | La experiencia humana — preflight, calibración, el mapa, checklist | Una vez por persona/máquina nueva |

`fw onboard` **detecta si falta la instalación** (no existe `.framework/`) y la
corre automáticamente como primer paso — así una persona nueva solo necesita
memorizar un comando, aunque por debajo sean dos sistemas distintos.

## 0. Preflight (`fw doctor`, corre siempre primero, silencioso si todo bien)

Chequeos, en este orden, con degradación explícita (nunca un crash sin explicación):

| Chequeo | Si falla |
|---|---|
| Node ≥ 22.5 (requiere `node:sqlite`) | **Fatal** — no hay forma de continuar, mensaje con link de descarga |
| Git presente y repo inicializado en el proyecto | Advertencia — `fw` funciona pero sin versionado de `export/*.jsonl` |
| Ollama alcanzable en `localhost:11434` | Advertencia — lecciones se guardan sin embedding (fallback FTS), `gemma4:auto` no se puede calibrar |
| `embeddinggemma` descargado en Ollama | Si Ollama sí responde pero falta el modelo: lo descarga automático (igual que se hizo manualmente en esta sesión) |
| PowerShell puede ejecutar scripts (`Get-ExecutionPolicy`) | Advertencia con el comando exacto para habilitarlo (`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`) |
| `nvidia-smi` o WMI disponible | Advertencia — sin GPU detectable, `fw gpu-detect` cae a la variante más chica |

Salida cuando todo está bien: una sola línea, `✓ preflight OK (6/6)`. Cuando algo
falta: tabla con ✓/✗ y la acción concreta para arreglarlo — **el onboarding sigue
adelante con lo que sí funciona**, nunca se detiene por un chequeo no-fatal.

## 1. Los 4 escenarios (se bifurca aquí, no después)

`fw onboard` detecta el escenario automáticamente (¿existe `.framework/config.json`
en el proyecto? ¿existe `docs/DECISIONS_LOG.md` con entradas? ¿el usuario del SO es
el mismo que aparece en el último commit?) y no pide elegir a mano:

| Escenario | Señal de detección | Qué cambia |
|---|---|---|
| **A — Persona nueva, proyecto con historia** | Hay `export/*.jsonl` con datos, no hay `.framework/config.json` local | Flujo completo: mapa real + checklist de día 1 |
| **B — Proyecto nuevo, cero historia** | No hay `DECISIONS_LOG.md` con entradas ni `export/*.jsonl` | Mapa "cold-start" (§6) en vez de vacío |
| **C — Justin, máquina nueva, proyecto conocido** | `git config user.email` coincide con el autor de commits previos | Flujo corto: sin checklist ni prompt de bienvenida, prioriza `gpu-detect` + `rebuild` |
| **D — Ejecutor delegado (subagente/junior en una tarea)** | N/A — no aplica | `fw onboard` **no es para esto**: un ejecutor recibe su spec con scope negativo, no corre la ceremonia. Aclarado para no confundir "onboarding de persona" con "delegar una tarea" |

## 2. Transcript detallado — Escenario A (el caso completo)

```
$ fw onboard
✓ preflight OK (6/6)

No se encontró instalación previa — corriendo init-project.ps1...
  + docs/DECISIONS_LOG.md
  + docs/INCIDENT_LOG.md
  + docs/specs/SPEC_TEMPLATE.md
  + docs/codex-prompts/TEMPLATE.md
  = CLAUDE.md ya existe — fusionar a mano las secciones del framework
  + .mcp.json
  + skills: flow, module-audit, spec-dev
  + .framework/ (config del proyecto; fw.db se crea fuera de OneDrive)
Dédalo instalado en Engram.

Calibrando GPU local...
GPU: 6.0 GB VRAM (nvidia-smi)
Elegido: gemma4:e2b — offload parcial (ver docs/SPEC_MASCOT.md)

Restaurando memoria institucional desde docs/export/...
  147 lecciones recuperadas (23 constraints, 41 incidents, 83 patterns)
  312 tareas de telemetría histórica
  Reconstruido en 2.1s — sin esperar, ya está disponible.

¿Compartir telemetría para mejorar Dédalo? [off/local-only/aggregate] (default: off):
> local-only

Generando el mapa del proyecto...
  Código: 340 archivos, 1,204 funciones (vía codebase-memory-mcp)
  Conocimiento: 23 constraints, 12 incidentes, 8 decisiones CERRADAS
  Aristas: 67 (decisión→archivo, incidente→regla, lección→módulo)
  → docs/.framework/mapa-2026-07-07.html generado y abierto en el navegador.

═══════════════════════════════════════════════════
  CHECKLIST DE DÍA 1 — Engram
═══════════════════════════════════════════════════
  [ ] Leer docs/DECISIONS_LOG.md (8 decisiones CERRADAS, son vinculantes)
  [ ] Leer el flujo de 7 etapas (skill `flow`)
  [ ] Leer la sección "NO TOCAR" de CLAUDE.md
  [ ] Tu rol: Ejecutor — recibes specs, no decides el plan
  [ ] Producción: SIN acceso. Pide a Justin `fw prod-unlock` si lo necesitas.

  Ícaro está disponible localmente y gratis: fw icaro "tu pregunta"
  (propone, no decide — ver docs/SPEC_MASCOT.md)
═══════════════════════════════════════════════════
```

Tiempo total estimado: 30-90 s (dominado por la calibración de GPU y el render del
mapa; la restauración de memoria es casi instantánea porque el export ya viene sin
embeddings — se re-embeben en segundo plano después, no bloquean el onboarding).

## 3. El cliente MCP embebido (resuelve el gap de portabilidad)

Detalle técnico completo en `SPEC_MEMORY_GRAPH.md` §"Esfuerzo y secuencia". Resumen
para esta spec: sin un cliente MCP propio, "Generando el mapa..." solo podría
ejecutarse dentro de una sesión de Claude Code — rompiendo la promesa de que `fw`
funciona standalone. Se construye un cliente stdio mínimo (~60-80 líneas) en
`fw/mcp-client.mjs`, decisión tomada 2026-07-07 (se adelanta de v1.1 a v1).

## 4. Contenido exacto del mapa (`docs/.framework/mapa-*.html`)

Un solo archivo HTML autocontenido (mismo estándar que los Artifacts: CSS/JS
inline, sin CDN, funciona offline):

1. **Header**: nombre del proyecto, fecha de generación, contadores (N decisiones,
   N incidentes, N lecciones, N archivos analizados).
2. **Grafo central**: nodos coloreados por tipo (código / decisión / incidente /
   lección), con las `constraint` resaltadas con borde distinto. Click en un nodo
   → panel lateral con su detalle y las aristas que lo tocan.
3. **Panel "Las reglas que no puedes romper"**: top-5 constraints por
   `weight × floor`, con su fuente (qué incidente la generó).
4. **Panel "Últimos 3 incidentes"**: resumen síntoma→causa→regla.
5. **Footer**: "Esto se generó de tu propio repo, no es una plantilla" + comando
   para regenerarlo (`fw graph-render`) cuando el código o la memoria cambien.

## 5. Escenario B — Proyecto nuevo, cero historia (cold-start honesto)

Mostrar un grafo vacío es peor que no mostrar nada — se siente como un error, no
como un "todavía no hay nada aquí". En vez de eso, el mapa cold-start:

- Muestra el esqueleto instalado (specs/DECISIONS_LOG/INCIDENT_LOG con sus
  plantillas) en vez de nodos reales.
- Mensaje explícito: *"Este proyecto no tiene historia todavía — tu primera
  decisión real va a aparecer aquí."*
- En vez de omitir las secciones de constraints/incidentes, muestra **un ejemplo
  ilustrativo tomado de otro proyecto del workspace, anonimizado y marcado
  claramente como EJEMPLO** (nunca como si fuera dato real del proyecto) — enseña
  el formato sin fingir historia inexistente.
- Sin checklist de día 1 con reglas del proyecto (no existen aún) — en su lugar,
  un checklist de "cómo arrancar": primer spec, primera decisión, primer incidente
  cuando ocurra.

## 6. Escenario C — Justin, máquina nueva, proyecto conocido

Flujo corto, sin ceremonia de bienvenida (ya conoce el proyecto):

```
$ fw onboard
✓ preflight OK (5/6) — Ollama no detectado, corre `ollama serve`
Bienvenido de vuelta a Engram.
Calibrando GPU local... gemma4:auto → e4b (esta máquina tiene 12GB VRAM)
Restaurando memoria... 312 lecciones (embeddings pendientes, correr
  `fw embed-pending` cuando Ollama esté arriba).
Sin mapa nuevo (usa el último generado, `docs/.framework/mapa-2026-07-05.html`,
  o corre `fw graph-render` para uno actualizado).
```

Sin prompt de `telemetry_sharing` (se hereda del proyecto, ya está decidido). Sin
checklist de día 1. El único paso que de verdad importa aquí es `gpu-detect` — la
variante local cambia de laptop a desktop.

## 7. Idempotencia y fallas parciales

- **Seguro de re-correr.** Cada paso chequea su propia condición: `gpu-detect`
  siempre se re-ejecuta (es barato, ~1s, y la máquina pudo cambiar); `rebuild` solo
  corre si `fw.db` no existe o con `--force` explícito; el prompt de telemetría
  solo aparece si `telemetry_sharing` no está seteado.
- **Sin Ollama:** `rebuild` funciona igual (lecciones sin embedding, búsqueda cae a
  FTS5 — ya diseñado en `SPEC_DATA_LAYER.md` §3); el mensaje final indica
  `fw embed-pending` como paso pendiente, no bloquea nada.
- **Sin MCP de código configurado o el handshake falla:** el mapa se genera solo
  con nodos de `fw.db` (decisiones/incidentes/lecciones), con una nota visible
  explicando la ausencia de nodos de código — nunca un error fatal.
- **`init-project.ps1` a medias** (ej. se interrumpió una corrida anterior): la
  lógica de "no sobreescribir si existe" ya presente en el script hace que
  re-correrlo complete lo que falta sin tocar lo que ya se hizo.

## 8. Definición de éxito

`fw onboard` termina siempre con un resumen de estado, no con silencio:

```
✓ 6/6 pasos completos — Dédalo listo en Engram.
```
o, con degradaciones:
```
⚠ 4/6 pasos completos — faltan: Ollama (embeddings), MCP de código (mapa parcial)
```

`fw onboard --verify` (para automatizar el chequeo, ej. en CI o antes de un
piloto) corre solo las verificaciones sin repetir la ceremonia: `.framework/config.json`
existe con GPU detectada, `fw.db` existe (vacío es válido en escenario B),
`telemetry_sharing` seteado, mapa generado en los últimos N días.

## 9. Roles y expectativa de trabajo (sin cambios de la v1, aplican igual)

| Rol | Autonomía | Qué recibe |
|---|---|---|
| Orquestador | Decide, planea, ejecuta lo crítico | Acceso completo, incluida `prod-unlock` |
| Ejecutor (junior o modelo T1/T2) | Ejecuta specs/prompts ya escritos | Solo el spec de su tarea + scope negativo explícito |
| Revisor | Aprueba/rechaza con evidencia, nunca implementa lo que revisa | Acceso de lectura + `fw review-add` |

**Cómo se sentirá, honestamente:** menos ansiedad de "romper algo" (scope negativo
explícito + gate de verificación mecánico), menos "arqueología de contexto" (el
mapa + lecciones inyectadas en Fase 0 reemplazan el "pregúntale a fulano"). El
costo real: menos libertad de improvisar fuera del spec — intencional, misma
disciplina que ya usas con los juniors de Aiva.
