# SPEC — Grafo de memoria unificado (v1.1/v2)

> Cómo se aprovechan los MCP de grafo que ya tienes (`codebase-memory-mcp`,
> `mcp-memgraph`, ambos open source) para el efecto wow del onboarding y para
> "impact analysis" durante specs. No se reemplazan — se **unifican**.

## Qué existe hoy

- **`codebase-memory-mcp`** (ya instalado, global + por proyecto): grafo estructural
  del código — funciones, llamadas, dependencias, impacto, dead code. Tools:
  `search_graph`, `query_graph`, `get_architecture`, `trace_path`.
- **`mcp-memgraph`** (por proyecto, read-only): backend Cypher genérico sobre
  Memgraph — motor de grafo de propósito general, hoy subutilizado (solo consultas
  read-only puntuales).

Ambos son código abierto — se puede forkear/extender sin depender del mantenedor.

## Qué falta: un tercer tipo de nodo

Hoy el grafo de código no sabe nada de `DECISIONS_LOG.md`, `INCIDENT_LOG.md`, ni de
las `lessons` de `fw.db`. Son dos mundos separados: "qué es el código" y "por qué es
así". El efecto wow nace de unirlos en un solo grafo consultable.

## Diseño: `fw-graph` (fork dirigido, no reinvención)

1. **Motor:** usar `mcp-memgraph` (ya corre Cypher) como backend único. Se retira
   `codebase-memory-mcp` como servidor aparte y se **reimplementa su capa de
   extracción de código como un importador hacia Memgraph** — mismo análisis
   estructural, un solo grafo de destino en vez de dos.
2. **Nodos nuevos:** `Decision(id, area, estado)`, `Incident(fecha, sintoma)`,
   `Lesson(kind, text, floor)`, `Task(id, resultado)` — poblados desde `fw.db`
   (fuente ya estructurada, ver SPEC_DATA_LAYER) vía `fw graph-sync`.
3. **Aristas nuevas que no existen hoy:**
   - `(Decision)-[:RESTRINGE]->(Archivo|Módulo)`
   - `(Incident)-[:GENERO]->(Lesson {kind:'constraint'})`
   - `(Lesson)-[:APLICA_A]->(Archivo|Módulo)` (misma heurística de similitud de
     `fw lessons-search`, pero materializada como arista en vez de calculada al vuelo)
   - `(Task)-[:TOCO]->(Archivo)` (de la columna `archivos` de telemetría)
4. **Consultas que antes eran imposibles:**
   - "¿Qué decisiones y lecciones aplican a este archivo antes de tocarlo?"
     (Fase 0 del flujo, hoy manual → se vuelve una query)
   - "¿Qué archivos tienen alta densidad de incidentes?" (candidatos a
     `module-audit` prioritario)
   - "¿Qué decisión quedaría huérfana si borro este módulo?"

## El artefacto de onboarding

`fw graph-render` genera una vista HTML autocontenida (sin dependencias externas,
mismo estándar que los Artifacts: todo inline) con el grafo consolidado del
proyecto, coloreado por tipo de nodo (código / decisión / incidente / lección),
con las `constraint` resaltadas. Es lo que abre `fw onboard` en el paso 5.

## Esfuerzo y secuencia

Esto es la pieza de mayor esfuerzo de ingeniería del framework (fork real de un MCP)
— **v1.1/v2, no v1**. En v1, el sustituto barato: `fw graph-render --lite` genera el
mismo HTML pero con datos ya disponibles hoy sin forkear nada — `query_graph` de
`codebase-memory-mcp` para nodos de código + lectura directa de `fw.db` para
decisiones/lecciones, unidos en el render aunque vivan en motores distintos. El
fork a Memgraph unificado se hace cuando el `.lite` demuestre que el efecto wow
vale la inversión (criterio: un piloto de onboarding real, no solo intuición —
mismo principio de evidencia del resto del framework).
