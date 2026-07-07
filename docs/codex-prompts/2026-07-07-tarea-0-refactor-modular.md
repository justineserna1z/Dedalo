# 2026-07-07 — Tarea 0: refactor modular de fw.mjs

> Primer codex-prompt archivado del propio framework, estrenando la convención
> `docs/codex-prompts/<fecha>-<slug>.md`.

## Prompt original

Trabajas en Dédalo, un framework de trabajo con agentes IA. Antes de escribir
una sola línea de código, lee en este orden:
1. HANDOFF.md (raíz) — estado completo: qué está construido, qué falta.
2. docs/DECISIONS_LOG.md — 7 decisiones CERRADAS, son vinculantes.
3. docs/SPEC_CLI_CONTRACT.md — el contrato que vas a implementar.

TU TAREA (tarea 0 del HANDOFF): refactorizar fw/fw.mjs a la estructura modular
del SPEC_CLI_CONTRACT §1:

- fw.mjs queda como dispatcher delgado (parseo de args + switch que importa).
- La lógica migra a fw/lib/: db.mjs (apertura, schema, loadParams()),
  embed.mjs (Ollama + cosine + MRL), lessons.mjs (add/search/embed-pending),
  telemetry.mjs (task-start/close, review-add, status), gpu.mjs (gpu-detect).
- loadParams(): merge de fw/defaults.json (ya existe) + overrides de
  .framework/config.json + env vars (FW_OLLAMA_URL, FW_EMBED_MODEL,
  FW_EMBED_DIMS, FW_DATA_DIR). NINGÚN número de comportamiento queda inline —
  si encuentras uno que no está en defaults.json, agrégalo ahí (§2).
- Todo comando soporta --json (JSON puro en stdout, §3) y --root; exit codes
  estables 0/1/2/3/4 (§4).
- Harness de tests: fw/test/*.test.mjs con node:test, DB temporal vía
  FW_DATA_DIR a un tmpdir — JAMÁS la DB real (§6). Mínimo por módulo: 1 test
  de camino feliz + 1 de degradación (sin Ollama / DB vacía).

RESTRICCIONES (NO negociables):
- Cero dependencias [ARCH-02]: solo Node stdlib (node:sqlite, fetch,
  node:test, node:crypto, node:fs, node:path).
- Comportamiento existente intacto: los comandos actuales deben producir el
  mismo resultado que antes del refactor.
- NO implementes comandos nuevos (doctor, onboard, migrate, icaro...) — son
  las tareas 1-9, vienen después. Solo la estructura.
- No toques scripts/*.ps1 ni assets/ ni las specs.
- Español UTF-8 en salidas humanas; nunca corromper tildes.

VERIFICACIÓN OBLIGATORIA antes de commitear:
1. node --check de cada archivo nuevo/modificado.
2. node --test fw/test/ en verde.
3. node fw/fw.mjs status → lista las 7 lecciones existentes (una está firmada
   "Fable 5, despedida" — si desaparece, rompiste la DB).
4. node fw/fw.mjs lessons-search "streaming de chat" → devuelve la constraint
   de SSE/Coolify con score ~0.6 (prueba de que embeddings siguen vivos).
5. node fw/fw.mjs status --json → JSON válido puro en stdout (validar con
   node -e "JSON.parse(...)").

COMMIT: "refactor: fw modular (dispatcher + lib/) con defaults.json, --json y tests"

PROTOCOLO: si una spec resulta ambigua, detente y pregunta — no improvises.
Si crees que un umbral o diseño está mal: anótalo como hipótesis en HYBRIS.md,
no lo cambies. 3 intentos fallidos en algo → reporta qué intentaste y detente.

## Notas de ejecución (2026-07-07)

- `node --test fw/test/` (con barra final, tal como está escrito en la
  verificación) falla en esta máquina (Node v24.14.0, Windows) con
  `MODULE_NOT_FOUND` — un quirk del test runner de Node al recibir un
  directorio explícito como argumento posicional (intenta resolverlo como
  módulo CJS en vez de recorrerlo). Reproducido igual en Git Bash y en
  PowerShell. Invocaciones equivalentes que sí funcionan y sí corren los 19
  tests en verde: `node --test fw/test/*.test.mjs` (glob expandido por el
  shell a rutas de archivo explícitas) o `cd fw && node --test` (auto-discovery
  sin argumento, cwd dentro de `fw/`). No se tocó ningún umbral ni diseño del
  framework por esto — es una nota de entorno, no una hipótesis de HYBRIS.
- El score de la búsqueda "streaming de chat" salió en 0.709 (no ~0.6 como dice
  el punto 4) porque `weight` de esa lección ya había subido con usos previos
  de la demo (+0.05 por búsqueda, tope 2.0) — comportamiento esperado del
  mecanismo de refuerzo, no una regresión del refactor.
