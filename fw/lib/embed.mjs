// fw/lib/embed.mjs — embeddings vía Ollama + cosine + truncado MRL.
// Degradación elegante: si Ollama no responde, embed() devuelve null (FTS/LIKE).
// Spec: docs/DECISIONS_LOG.md [INFRA-01]

export async function embed(text, params) {
  const { model, ollama_url, dims, timeout_ms } = params.embed;
  try {
    const r = await fetch(`${ollama_url}/api/embed`, {
      method: 'POST',
      body: JSON.stringify({ model, input: text }),
      signal: AbortSignal.timeout(timeout_ms),
    });
    if (!r.ok) return null;
    const full = (await r.json()).embeddings?.[0];
    if (!full) return null;
    // MRL: truncar y renormalizar
    const v = full.slice(0, dims);
    const norm = Math.hypot(...v);
    return Float32Array.from(v, (x) => x / norm);
  } catch {
    return null;
  }
}

export const toBlob = (f32) => Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
export const fromBlob = (buf) => new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
/**
 * Coseno de dos vectores ya normalizados.
 * Devuelve `null` —nunca NaN— si las dimensiones no coinciden: NaN se propaga
 * en silencio (`NaN > 0.15` es `false`) y vaciaría la memoria sin señal alguna.
 * AUDIT-01 F1.3.
 */
export const cosine = (a, b) => {
  if (!a || !b || a.length !== b.length) return null;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
