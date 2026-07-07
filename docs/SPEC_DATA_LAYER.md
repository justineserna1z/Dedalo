# SPEC — Capa de datos de aprendizaje (fw.db)

> Qué datos guarda el framework para mejorar, dónde y cómo se consultan en ejecución.
> Implementación de referencia: `fw/fw.mjs` (Node ≥22, `node:sqlite`, cero dependencias).

## Principio

Los archivos markdown (specs, DECISIONS_LOG, INCIDENT_LOG, CLAUDE.md) siguen siendo la
**fuente de verdad legible y versionada en git**. La base SQLite es la **capa de consulta
y aprendizaje**: derivada, reconstruible, y optimizada para que un agente recupere en
milisegundos "¿qué aprendimos que aplique a ESTA tarea?".

```
por proyecto:  <repo>/.framework/fw.db        (telemetría + lecciones locales)
global:        ~/.framework/global.db          (lecciones transferibles entre proyectos)
```

## 1. Qué se guarda (y qué mejora cada dato)

| Dato | Tabla | Qué mejora |
|---|---|---|
| Resultado de cada delegación (modelo, tipo, tier, aprobado/rechazado, duración vs estimado) | `tasks` | Ruteo por historial (Thompson v2), calibración del complexity tiering |
| Motivo de cada rechazo de review, categorizado | `reviews` | Detectar categorías de error por modelo/tipo → subir rigor donde duele |
| Lecciones destiladas (de incidentes, rechazos, descubrimientos) **con embedding** | `lessons` | Recuperación semántica en Fase 0: inyectar lecciones relevantes al prompt ANTES de ejecutar |
| Intervenciones de regulación (F, modo, acción, resultado) | `interventions` | Validar que la capa 3 sirve; calibrar pesos con evidencia (SPRT) |
| Propuestas de cambio de parámetros + evidencia acumulada | `params` | Auto-tuning honesto: nada cambia sin ≥10 casos |
| Digest de specs (id, iteraciones hasta aprobación, bugs post-merge) | `specs` | Medir el hallazgo #1 de HiveMind: calidad de spec ↔ bugs evitados |

## 2. Schema (DDL)

```sql
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY, ts TEXT NOT NULL, project TEXT NOT NULL,
  task TEXT, tipo TEXT, clase TEXT, tier_score REAL,
  ejecutor TEXT, modelo TEXT,
  resultado TEXT CHECK(resultado IN ('aprobado','rechazado','escalado','abandonado')),
  intentos INTEGER DEFAULT 1, dur_min REAL, est_min REAL,
  archivos TEXT  -- JSON array
);
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY, ts TEXT, task_id INTEGER REFERENCES tasks(id),
  severidad TEXT, categoria TEXT,   -- ej: tenant-leak, tipo-incorrecto, scope-violado
  detalle TEXT
);
CREATE TABLE lessons (
  id INTEGER PRIMARY KEY, ts TEXT, project TEXT,
  kind TEXT CHECK(kind IN ('constraint','incident','pattern','preference')),
  text TEXT NOT NULL,
  source TEXT,                       -- INCIDENT_LOG#fecha, review#id, manual
  floor REAL DEFAULT 0.1,           -- constraints: 0.45+, nunca se archivan
  weight REAL DEFAULT 1.0,          -- decae con el tiempo, sube con cada uso
  last_used TEXT,
  embedding BLOB                     -- Float32Array; NULL hasta que haya embedder
);
CREATE VIRTUAL TABLE lessons_fts USING fts5(text, content=lessons, content_rowid=id);
CREATE TABLE interventions (
  id INTEGER PRIMARY KEY, ts TEXT, f_score REAL, modo TEXT,
  accion TEXT, f_after REAL, util INTEGER  -- ¿evitó un problema? 1/0/NULL
);
CREATE TABLE params (
  id INTEGER PRIMARY KEY, nombre TEXT, valor_actual TEXT, valor_propuesto TEXT,
  evidencia INTEGER DEFAULT 0, estado TEXT DEFAULT 'abierta'
);
CREATE TABLE specs (
  id TEXT PRIMARY KEY, ts TEXT, iteraciones INTEGER, bugs_post_merge INTEGER
);
```

## 3. Embeddings

- **Modelo:** `embeddinggemma` (Google, 300M, 768 dims) servido por **Ollama local**
  (`POST /api/embed`) — misma infraestructura que ya usa el TTS/Engram. Configurable
  vía `FW_EMBED_MODEL` / `FW_OLLAMA_URL`.
- **Almacenamiento:** BLOB Float32 en la fila (768×4 bytes ≈ 3 KB/lección). A la escala
  de un framework personal (10²–10⁴ lecciones) **la búsqueda por coseno en fuerza bruta
  es < 5 ms** — no se necesita índice vectorial ni extensión (sqlite-vec queda como
  optimización futura si se superan ~50k lecciones).
- **Degradación elegante:** sin Ollama disponible, las lecciones se guardan con
  `embedding=NULL` y la búsqueda cae a **FTS5** (keyword, siempre disponible).
  `fw embed-pending` completa los embeddings faltantes cuando el servidor vuelve.
- **Búsqueda híbrida:** score final = coseno × weight (con decay y floor). Las
  `constraint` con floor alto siempre compiten aunque sean viejas — una regla
  DO-NOT-REVERT de hace un año sigue apareciendo si es relevante.

## 4. Flujo en ejecución (cómo lo usa el agente)

```
INICIO de tarea (Fase 0 del flujo):
  fw lessons-search "<descripción de la tarea + archivos>"
    → top-K lecciones relevantes (constraints primero)
    → se inyectan en el spec/prompt como sección "LECCIONES APLICABLES"

CIERRE de tarea (Etapa 7):
  fw task-close --task T3.2 --tipo feature --clase critica --modelo sonnet
                --resultado aprobado --dur 38 --est 45 --archivos "a.ts,b.ts"
  (si hubo rechazo)  fw review-add --categoria tenant-leak --detalle "..."
  (si hubo lección)  fw lesson-add --kind incident "El pooler de Supabase..."

PERIÓDICO (sleep-cycle de proyecto, v1.1):
  - dedup: coseno ≥ 0.88 entre lecciones → fusionar y reforzar weight
  - decay: weight *= e^(-Δt/τ) con piso = floor; lo no usado se hunde, nunca las constraints
  - promoción: lección local usada en ≥2 proyectos → copiar a global.db
```

## 5. Sincronización con los archivos fuente

`fw ingest` parsea `docs/INCIDENT_LOG.md` y las reglas DO-NOT-REVERT del CLAUDE.md y
las convierte en `lessons(kind=constraint|incident)` — así la base siempre puede
reconstruirse desde git (`fw rebuild`). La flecha va de markdown → DB; nunca al revés
sin revisión humana.
