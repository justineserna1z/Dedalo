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

**Ubicación real, fuera de OneDrive:** el Desktop está sincronizado por OneDrive;
SQLite escribiéndose en una carpeta sincronizada es un riesgo de corrupción conocido.
La DB vive en `%LOCALAPPDATA%\fw\<slug-proyecto>\fw.db` (slug = nombre + hash corto
de la ruta). El repo solo guarda `.framework/config.json` con el puntero. Resolución
en `fw.mjs`: `FW_DATA_DIR` (env) → `config.json` → default en LOCALAPPDATA.

Esto significa que la DB **no viaja** entre máquinas con OneDrive — es intencional
(es derivada, no fuente de verdad). El puente entre máquinas es `fw export` (JSONL
sin embeddings, liviano, sí versionado en git) + `fw rebuild` en la máquina nueva
(re-embebe localmente). Se ejecuta en el ciclo nocturno (§4) y en onboarding
(`SPEC_ONBOARDING.md`).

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

`tasks` incluye además `tokens_in INTEGER, tokens_out INTEGER, costo_usd REAL,
costo_estimado INTEGER DEFAULT 0` (ver §4).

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
  - promoción: lección local usada en ≥2 proyectos → copiar a global.db **(pendiente v1 — no implementado)**
```

## 5. Sincronización con los archivos fuente

`fw ingest` parsea `docs/INCIDENT_LOG.md` y las reglas DO-NOT-REVERT del CLAUDE.md y
las convierte en `lessons(kind=constraint|incident)` — así la base siempre puede
reconstruirse desde git (`fw rebuild`). La flecha va de markdown → DB; nunca al revés
sin revisión humana.

## 6. Costos — captura automática de tokens

Manual desde el día 1 ya no es la meta: **medir costo por tarea es lo que valida o
refuta la escalera de delegación** (¿de verdad Haiku ahorra? ¿GLM-5.2 compensa el
riesgo de privacidad con el ahorro?). Diseño de captura automática:

- `fw task-start --task T3.2` marca el inicio (ya implementado) — abre la ventana
  de tiempo de la tarea en `.framework/config.json`.
- Al cerrar (`fw task-close`), si no se pasan `--tokens-in/--tokens-out` a mano, `fw`
  intenta **auto-importar** desde la fuente del editor activo, vía un adaptador:
  - **Claude Code:** parsea `~/.claude/projects/<proyecto>/*.jsonl` (los transcripts
    ya incluyen tokens de entrada/salida/caché por mensaje) y suma lo que cae dentro
    de la ventana `[started_at, ahora]`.
  - **Otros editores** (Codex, Cursor, opencode): adaptador propio por formato de
    transcript, agregado bajo demanda cuando se usen en la práctica
    (`fw/parsers/<editor>.mjs`, seleccionado por `FW_EDITOR` o autodetección).
  - Si no hay transcript localizable: cae a estimación por clase de modelo × duración,
    marcada `costo_estimado:1` para no contaminar el análisis de costo real.
- `costo_usd` se calcula con la tabla de precios de `fw/models.json` (por modelo,
  con fecha — los precios cambian; se recalcula histórico si se actualiza la tabla).
- `fw status`/`fw tier-report` (SPEC_MODEL_ROUTING §4) usan `costo_usd` real primero,
  estimado solo si no hay otra opción, y siempre distinguen cuál es cuál en el output.

## 7. Participación opcional — compartir datos para mejorar el framework

Justin puede querer que la telemetría de varios proyectos (o, a futuro, de otros
usuarios del framework) alimente un aprendizaje agregado. Esto **nunca es silencioso**:

- `.framework/config.json` → `telemetry_sharing`: `off` (nada sale del proyecto,
  default hasta que se elija) | `local-only` (se consolida en `~/.framework/global.db`
  de esta máquina, nunca sale de ella) | `aggregate` (se sincroniza a un almacén
  central, cuando exista, para mejorar tiering/ruteo entre proyectos/usuarios).
- Primer uso de `fw` en un proyecto pregunta una vez (patrón conocido: npm, gh,
  VS Code) — `fw config telemetry <modo>` cambia la elección cuando sea.
- **Frontera dura en modo `aggregate`:** solo viajan campos no sensibles y sin texto
  libre — `tipo, clase, tier_score, modelo, resultado, dur_min, est_min, costo_usd`.
  **Nunca** el `text` de lecciones/specs, nombres de archivo, ni nada que pueda
  identificar cliente o negocio. Esta frontera es la misma que ya rige para
  proveedores externos de baja confianza (SPEC_MODEL_ROUTING §2, GLM-5.2).
- v2: el ruteo por historial (Thompson Sampling, SPEC_REGULATION §3) usa
  `aggregate` como prior entre proyectos cuando un proyecto nuevo no tiene
  telemetría propia todavía — arranca informado en vez de uniforme.
