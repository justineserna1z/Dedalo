// fw/lib/providers.mjs — `providers refresh`: tamaños Ollama → models.json.
// Spec: docs/SPEC_MODEL_ROUTING.md §3, docs/SPEC_PROVIDERS_REFRESH.md
// NUNCA inventa precios ([DATA-04]). Solo actualiza chat_variants de ollama_local.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FW_ROOT } from './db.mjs';

const VARIANT_KEY_PREFIX = 'chat_variants_gb_verificado_';

export function modelsJsonPath() {
  return join(FW_ROOT, 'models.json');
}

export function findVariantsKey(ollamaLocal) {
  return Object.keys(ollamaLocal).find((k) => k.startsWith(VARIANT_KEY_PREFIX)) ?? null;
}

/** GB con 2 decimales a partir de bytes (Ollama `size`). */
export function bytesToGb(bytes) {
  return Number((Number(bytes) / (1024 ** 3)).toFixed(2));
}

/**
 * Extrae tamaños gemma4:<tag> del payload /api/tags.
 * @returns {Record<string, number>} tag → GB
 */
export function extractGemma4Sizes(tagsPayload) {
  const out = {};
  const models = tagsPayload?.models ?? [];
  for (const m of models) {
    const name = m.name ?? m.model ?? '';
    const match = /^gemma4:([a-z0-9]+)$/i.exec(name);
    if (!match) continue;
    if (m.size == null || Number(m.size) <= 0) continue;
    out[match[1].toLowerCase()] = bytesToGb(m.size);
  }
  return out;
}

export function proposeVariantUpdate(currentVariants, measured) {
  const next = { ...currentVariants };
  const changes = [];
  for (const [tag, gb] of Object.entries(measured)) {
    const prev = currentVariants[tag];
    if (prev === undefined) {
      next[tag] = gb;
      changes.push({ tag, from: null, to: gb, action: 'add' });
    } else if (prev !== gb) {
      next[tag] = gb;
      changes.push({ tag, from: prev, to: gb, action: 'update' });
    }
  }
  return { next, changes };
}

async function defaultFetchTags(ollamaUrl) {
  const base = (ollamaUrl ?? 'http://localhost:11434').replace(/\/$/, '');
  const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`Ollama /api/tags HTTP ${res.status}`);
  return res.json();
}

/**
 * @param {object} params loadParams()
 * @param {{ apply?: boolean, modelsPath?: string, fetchTags?: Function }} opts
 */
export async function providersRefresh(params, opts = {}) {
  const apply = Boolean(opts.apply);
  const path = opts.modelsPath ?? modelsJsonPath();
  const fetchTags = opts.fetchTags ?? defaultFetchTags;

  let registry;
  try {
    registry = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    return {
      exitCode: 3,
      human: `models.json ilegible: ${err.message}`,
      json: { error: err.message, code: 'data_error' },
    };
  }

  const ollamaLocal = registry.providers?.ollama_local;
  if (!ollamaLocal) {
    return {
      exitCode: 3,
      human: 'models.json sin providers.ollama_local',
      json: { error: 'sin ollama_local', code: 'data_error' },
    };
  }

  const oldKey = findVariantsKey(ollamaLocal);
  if (!oldKey) {
    return {
      exitCode: 3,
      human: 'models.json sin clave chat_variants_gb_verificado_*',
      json: { error: 'sin variants key', code: 'data_error' },
    };
  }

  let tags;
  try {
    tags = await fetchTags(params.embed?.ollama_url ?? process.env.FW_OLLAMA_URL);
  } catch (err) {
    return {
      exitCode: 2,
      human: `Ollama no disponible — no se actualizan tamaños (${err.message})`,
      json: { error: err.message, code: 'ollama_unavailable', applied: false, changes: [] },
    };
  }

  const measured = extractGemma4Sizes(tags);
  if (Object.keys(measured).length === 0) {
    return {
      exitCode: 2,
      human: 'Ollama OK pero no hay modelos gemma4:* con size — sin cambios',
      json: { ok: true, applied: false, changes: [], measured: {}, note: 'no_gemma4_tags' },
    };
  }

  const current = ollamaLocal[oldKey];
  const { next, changes } = proposeVariantUpdate(current, measured);
  const date = new Date().toISOString().slice(0, 10);
  const newKey = `${VARIANT_KEY_PREFIX}${date}`;

  const keyRename = oldKey !== newKey;
  if (changes.length === 0 && !keyRename) {
    return {
      exitCode: 0,
      human: 'providers refresh: tamaños gemma4 ya al día (sin cambios)',
      json: { ok: true, applied: false, changes: [], measured, key: oldKey },
    };
  }

  const lines = [
    `providers refresh — ${changes.length} cambio(s) en ollama_local (precios NO se tocan)`,
    ...changes.map((c) =>
      c.action === 'add'
        ? `  + ${c.tag}: ${c.to} GB (nuevo)`
        : `  ~ ${c.tag}: ${c.from} → ${c.to} GB`),
    keyRename ? `  clave: ${oldKey} → ${newKey}` : null,
    apply ? 'escrito en models.json' : 'dry-run (pasar --apply para escribir models.json)',
  ].filter(Boolean);

  if (apply) {
    delete ollamaLocal[oldKey];
    ollamaLocal[newKey] = next;
    registry._updated = date;
    writeFileSync(path, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
  }

  return {
    exitCode: 0,
    human: lines.join('\n'),
    json: {
      ok: true,
      applied: apply,
      changes,
      measured,
      key_from: oldKey,
      key_to: apply ? newKey : oldKey,
      prices_touched: false,
    },
  };
}
