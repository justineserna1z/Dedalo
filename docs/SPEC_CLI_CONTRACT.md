# SPEC — Contrato del CLI `fw`

> Reglas que TODO comando de `fw` cumple, existente o futuro. Sin esto, cada
> agente que implemente un comando inventaría su propia convención y el CLI se
> volvería impredecible para automatización. Escrito 2026-07-07, antes de delegar
> la implementación pendiente.

## 1. Estructura del código ([ARCH-03])

```
fw/
├── fw.mjs           dispatcher delgado: parseo de args + switch de comandos
├── defaults.json    parámetros del framework ([DATA-03])
├── models.json      registro de proveedores/tiers
└── lib/
    ├── db.mjs       apertura, schema, resolución de ruta de datos, loadParams()
    ├── embed.mjs    embeddings (Ollama) + cosine + MRL
    ├── lessons.mjs  add/search/dedup/decay
    ├── telemetry.mjs task-start/close, review-add, status, tier-report
    ├── gpu.mjs      gpu-detect
    ├── doctor.mjs   preflight (SPEC_ONBOARDING §0)
    ├── onboard.mjs  ceremonia (SPEC_ONBOARDING)
    ├── icaro.mjs    advisor local (SPEC_MASCOT)
    ├── mcp-client.mjs cliente JSON-RPC stdio (SPEC_MEMORY_GRAPH)
    └── graph.mjs    graph-render (SPEC_MEMORY_GRAPH)
```

La refactorización de `fw.mjs` actual a esta estructura es la **tarea 0** del
HANDOFF (antes que cualquier comando nuevo): módulos con funciones puras
exportadas, el dispatcher solo enruta.

## 2. Parámetros: defaults + overrides ([DATA-03])

`lib/db.mjs` exporta `loadParams(root)`:
1. Lee `fw/defaults.json` (relativo al framework, no al proyecto).
2. Hace merge profundo con `.framework/config.json` → clave `"overrides"`.
3. Las env vars puntuales (`FW_OLLAMA_URL`, `FW_EMBED_MODEL`, `FW_EMBED_DIMS`,
   `FW_DATA_DIR`) ganan sobre todo — son el escape hatch de sesión.

**Ningún número de comportamiento se escribe literal en el código.** Si al
implementar encuentras uno que falta en defaults.json: agrégalo ahí con su valor
actual y documenta la clave — no lo dejes inline.

## 3. Salida: humana por defecto, `--json` para máquinas

- Todo comando acepta `--json`: imprime **solo** un objeto JSON válido en stdout
  (sin decoración, sin warnings mezclados). Es la interfaz para agentes y scripts.
- Sin `--json`: salida humana en español, concisa, con tildes correctas.
- Los warnings de Node (ExperimentalWarning de sqlite) van a stderr y no
  contaminan stdout — no hace falta filtrarlos con grep.
- Errores: mensaje a stderr, JSON de error a stdout solo si se pidió `--json`
  (`{"error": "...", "code": "..."}`).

## 4. Exit codes (estables, para automatización)

| Código | Significado |
|---|---|
| 0 | Éxito |
| 1 | Error de uso (argumentos inválidos, comando desconocido) |
| 2 | Precondición faltante no-fatal (sin Ollama, sin GPU) — el comando degradó o informó |
| 3 | Error de datos (DB corrupta, integrity_check fallido, config ilegible) |
| 4 | Bloqueado por política (prod-unlock requerido, telemetry sin configurar donde se exige) |

`fw doctor --json` retorna 0 si todo OK, 2 si hay degradaciones, 3+ si hay fatales.

## 5. Flags globales (todos los comandos)

- `--root <path>` — proyecto objetivo (default: cwd). Ya existe, se mantiene.
- `--json` — ver §3.
- `--quiet` — suprime todo excepto errores.

## 6. Tests (`node:test`, cero dependencias)

- `fw/test/*.test.mjs`, corridos con `node --test fw/test/*.test.mjs` (glob explícito — en Node 24/Windows la forma con directorio falla).
- Cada módulo de `lib/` tiene al menos: 1 test del camino feliz, 1 de degradación
  (sin Ollama / sin GPU / DB vacía).
- Los tests usan una DB temporal (`FW_DATA_DIR` a un tmpdir) — jamás tocan la DB
  real del repo ni la de un proyecto.
- **Gate de commit para fw/:** `node --check` de cada archivo tocado +
  `node --test fw/test/*.test.mjs` en verde + el comando nuevo ejecutado en
  vivo una vez.

## 7. Compatibilidad

- Los comandos y flags existentes no se renombran ni cambian semántica sin entrada
  REVISADO en DECISIONS_LOG. Agregar flags nuevos es libre.
- `config.json` lleva `"config_version": 1`; cualquier cambio de estructura
  incrementa la versión e incluye migración automática al leer.
