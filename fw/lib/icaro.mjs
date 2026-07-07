// fw/lib/icaro.mjs — advisor local vía Ollama (gemma4), personalidad caveman adaptada.
// Spec: docs/SPEC_MASCOT.md, docs/DECISIONS_LOG.md [INFRA-01]
import { readConfig } from './db.mjs';
import { lessonsSearch } from './lessons.mjs';
import { gpuDetect } from './gpu.mjs';
import { modelPresentInTags } from './doctor.mjs';
import { taskClose } from './telemetry.mjs';

const ICARO_SYSTEM_BASE = `Sos Ícaro, el advisor local de Dédalo. Reglas duras:
- Respuestas mínimas y directas. Cero relleno, cero disculpas.
- Español siempre. Preservá código, rutas y comandos byte a byte.
- Si no sabés o la pregunta excede tu alcance: "esto se me escapa, pregúntale a un modelo T2".
- No inventes hechos que no estén en el contexto inyectado.`;

export function needsT2Review(question) {
  const q = String(question);
  const extractPatterns = /\b(extrae|formato|json|tabla|lista\s+de\s+campos)\b/i;
  const criticalDomains = /\b(dinero|pago|auth|stock|webhook|producci[oó]n|borrar|migraci[oó]n)\b/i;
  return extractPatterns.test(q) || criticalDomains.test(q);
}

export function modelVariantTag(model) {
  const s = String(model);
  return s.includes(':') ? s.split(':').slice(1).join(':') : s;
}

export function buildSystemPrompt(params, lessons) {
  const maxTok = params.icaro.max_output_tokens;
  let prompt = `${ICARO_SYSTEM_BASE}\n- Máximo ~${maxTok} tokens en la respuesta visible.`;
  if (lessons?.length) {
    const block = lessons.map((l) => `[${l.kind}] ${l.text}`).join('\n');
    prompt += `\n\nLECCIONES DEL PROYECTO:\n${block}`;
  }
  return prompt;
}

export function formatAnswer(rawText, params, reviewT2) {
  const parts = [params.icaro.prefix_borrador];
  if (reviewT2) parts.push(params.icaro.prefix_revisar_t2);
  parts.push(String(rawText).trim());
  return parts.join(' ');
}

export async function resolveLocalModel(root, params, { gpuDetectFn = gpuDetect } = {}) {
  if (params.icaro?.model) return params.icaro.model;
  const cfg = readConfig(root);
  if (cfg.local_model) return cfg.local_model;
  await gpuDetectFn(root, params);
  const updated = readConfig(root);
  return updated.local_model ?? `${params.gpu.chat_family}:e2b`;
}

export async function ensureOllamaModel(ollamaUrl, model, params, { fetchFn = fetch } = {}) {
  const reachTimeout = params.doctor.ollama_timeout_ms;
  const pullTimeout = params.doctor.pull_timeout_ms;

  let tags;
  try {
    const r = await fetchFn(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(reachTimeout) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    tags = await r.json();
  } catch {
    return { ok: false, reason: 'no_ollama' };
  }

  if (modelPresentInTags(tags, model)) return { ok: true };

  try {
    const r = await fetchFn(`${ollamaUrl}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: model, stream: false }),
      signal: AbortSignal.timeout(pullTimeout),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const body = await r.json();
    if (body?.error) throw new Error(body.error);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'no_model', model };
  }
}

export function buildChatPayload(model, system, user, params) {
  return {
    model,
    think: params.icaro.think,
    stream: false,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    options: { num_predict: params.icaro.max_output_tokens },
  };
}

export async function callOllamaChat(ollamaUrl, payload, timeoutMs, { fetchFn = fetch } = {}) {
  const t0 = Date.now();
  const r = await fetchFn(`${ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`Ollama HTTP ${r.status}`);
  const body = await r.json();
  if (body?.error) throw new Error(body.error);
  return {
    content: body.message?.content ?? '',
    eval_count: body.eval_count ?? 0,
    dur_ms: Date.now() - t0,
  };
}

function recordTelemetry(db, root, params, model, durMs) {
  const variant = modelVariantTag(model);
  taskClose(db, root, params, {
    task: 'icaro-query',
    tipo: 'advisor',
    clase: 'mecanica',
    ejecutor: 'icaro',
    modelo: `icaro-${variant}`,
    resultado: 'aprobado',
    intentos: '1',
    dur: String(durMs / 60000),
  });
}

export async function icaro(root, db, params, { question, noLessons = false }, deps = {}) {
  if (!question?.trim()) {
    return {
      exitCode: 1,
      human: 'uso: fw icaro [--json] [--no-lessons] "tu pregunta"',
      json: { error: 'pregunta requerida', code: 'usage_error' },
    };
  }

  const {
    resolveModelFn = () => resolveLocalModel(root, params, deps),
    ensureModelFn = (url, model) => ensureOllamaModel(url, model, params, deps),
    searchFn = (q) => lessonsSearch(db, params, {
      query: q,
      k: params.icaro.lessons_top_k,
      noBoost: true,
    }),
    chatFn = (url, payload) => callOllamaChat(url, payload, params.icaro.timeout_ms, deps),
  } = deps;

  const ollamaUrl = params.embed.ollama_url;
  const model = await resolveModelFn();
  const reviewT2 = needsT2Review(question);

  const ready = await ensureModelFn(ollamaUrl, model);
  if (!ready.ok) {
    if (ready.reason === 'no_ollama') {
      return {
        exitCode: 2,
        human: 'Ícaro necesita Ollama corriendo — ollama serve',
        json: { error: 'Ollama no disponible', code: 'no_ollama' },
      };
    }
    return {
      exitCode: 2,
      human: `Modelo ${ready.model} no descargado — ollama pull ${ready.model}`,
      json: { error: 'modelo no disponible', code: 'no_model', model: ready.model },
    };
  }

  let lessonsUsed = [];
  if (!noLessons) {
    const search = await searchFn(question);
    lessonsUsed = search.json.results ?? [];
  }

  const system = buildSystemPrompt(params, lessonsUsed);
  const payload = buildChatPayload(model, system, question, params);

  let chatResult;
  try {
    chatResult = await chatFn(ollamaUrl, payload);
  } catch {
    return {
      exitCode: 2,
      human: 'Ícaro necesita Ollama corriendo — ollama serve',
      json: { error: 'fallo en inferencia', code: 'inference_error' },
    };
  }

  const answer = formatAnswer(chatResult.content, params, reviewT2);
  recordTelemetry(db, root, params, model, chatResult.dur_ms);

  return {
    exitCode: 0,
    human: answer,
    json: {
      answer,
      prefix: params.icaro.prefix_borrador,
      lessons_used: lessonsUsed.map(({ id, kind, text, score }) => ({ id, kind, text, score })),
      model,
      eval_count: chatResult.eval_count,
      dur_ms: chatResult.dur_ms,
      revisar_t2: reviewT2,
    },
  };
}
