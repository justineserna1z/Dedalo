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
con las `constraint` resaltadas. Contenido exacto y secuencia de uso:
`SPEC_ONBOARDING.md` §5.

## Esfuerzo y secuencia — DECISIÓN 2026-07-07: cliente MCP embebido en v1

El fork completo a un único motor Memgraph (nodos de código + conocimiento en el
mismo grafo, retirando `codebase-memory-mcp` como servidor aparte) **sigue siendo
v1.1/v2** — es la pieza de mayor esfuerzo de ingeniería del framework y no se
justifica sin antes probar que el efecto wow vale la inversión.

Lo que SÍ se adelanta a v1: **un cliente MCP stdio mínimo embebido en `fw.mjs`**
(~60-80 líneas, JSON-RPC sobre stdio, sin dependencias). Sin esto, `fw graph-render
--lite` solo podría llamar a `codebase-memory-mcp` si una sesión de Claude Code (u
otro cliente MCP) estuviera orquestando la llamada — lo cual rompe la promesa de
portabilidad (`SPEC_PORTABILITY.md`): `fw` debe funcionar standalone, desde
cualquier terminal, sin un agente LLM de por medio.

**Diseño del cliente (`fw/mcp-client.mjs`):**
1. Lee `.mcp.json` del proyecto, localiza el servidor por nombre (ej.
   `codebase-memory-mcp`), y solo soporta transporte **stdio** en v1 (es lo que usan
   `codebase-memory-mcp` y `engram`; los MCP `"type":"http"` como Supabase quedan
   fuera del cliente — no los necesita el grafo).
2. Lanza el proceso (`command` + `args` + `env` del JSON) vía `child_process.spawn`.
3. Handshake mínimo: envía `initialize` por stdin (JSON-RPC 2.0, un mensaje por
   línea), lee la respuesta de stdout.
4. Llama `tools/call` con el nombre de la tool (`get_architecture`, `query_graph`)
   y los argumentos; parsea la respuesta; cierra el proceso (`SIGTERM`).
5. Reutilizable más allá del grafo: cualquier comando futuro de `fw` que necesite
   hablar con un MCP stdio configurado usa el mismo cliente.

**Degradación si no hay MCP de código configurado o falla el handshake:** el mapa
se genera solo con los nodos de `fw.db` (decisiones, incidentes, lecciones) — sin
nodos de código, con una nota visible explicando por qué, nunca un error fatal.
