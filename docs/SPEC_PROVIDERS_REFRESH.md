# SPEC — `cetro providers refresh`

> Implementado 2026-07-19 (TKT-144 / OSS-05). Complementa `SPEC_MODEL_ROUTING.md` §3.

## Comando

```
cetro providers refresh [--apply] [--json]
```

- Sin `--apply`: dry-run. Muestra diff de tamaños `gemma4:*` desde Ollama `/api/tags`.
- Con `--apply`: escribe `fw/models.json` (renombra clave
  `chat_variants_gb_verificado_YYYY-MM-DD`, actualiza `_updated`).
- **Nunca toca** `prices_per_M_usd` ni `cost_per_M_usd` ([DATA-04]).
- Sin Ollama: exit 2, sin escribir.
- Solo variantes presentes en Ollama se actualizan/añaden; el resto se conserva.

## Verificación

```
node fw/fw.mjs providers refresh --json   # prices_touched:false
node --test fw/test/providers.test.mjs
```
