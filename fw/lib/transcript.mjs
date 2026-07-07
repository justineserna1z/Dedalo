// fw/lib/transcript.mjs — auto-import de tokens desde transcripts de Claude Code.
// Spec: docs/SPEC_DATA_LAYER.md §6
// Convención de slug: ruta absoluta del proyecto con ':' → '-' y '\' → '-'
// Ej: C:\Users\...\Dedalo → C--Users-...-Dedalo
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export function claudeProjectSlug(root) {
  return resolve(root).replace(/:/g, '-').replace(/\\/g, '-');
}

export function getClaudeProjectsDir() {
  return join(homedir(), '.claude', 'projects');
}

export function getClaudeProjectDir(root) {
  return join(getClaudeProjectsDir(), claudeProjectSlug(root));
}

/**
 * Parsea líneas JSONL de Claude Code y suma tokens de mensajes assistant
 * dentro de [windowStart, windowEnd], deduplicando por message.id.
 */
export function parseTranscriptTokens(jsonlContent, windowStart, windowEnd) {
  const seen = new Set();
  let tokensIn = 0;
  let tokensOut = 0;
  const startMs = new Date(windowStart).getTime();
  const endMs = new Date(windowEnd).getTime();

  for (const line of jsonlContent.split('\n')) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }

    if (row.type !== 'assistant' || !row.message) continue;
    if (row.message.role !== 'assistant') continue;

    const ts = row.timestamp;
    if (!ts) continue;
    const tms = new Date(ts).getTime();
    if (tms < startMs || tms > endMs) continue;

    const msgId = row.message.id;
    if (msgId && seen.has(msgId)) continue;
    if (msgId) seen.add(msgId);

    const usage = row.message.usage;
    if (!usage) continue;
    tokensIn += (usage.input_tokens ?? 0)
      + (usage.cache_creation_input_tokens ?? 0)
      + (usage.cache_read_input_tokens ?? 0);
    tokensOut += usage.output_tokens ?? 0;
  }

  return { tokensIn, tokensOut, messages: seen.size };
}

/** Importa tokens desde todos los .jsonl del proyecto Claude en la ventana dada. */
export function importClaudeTranscriptTokens(root, windowStart, windowEnd) {
  const projectDir = getClaudeProjectDir(root);
  if (!existsSync(projectDir)) {
    return { tokensIn: 0, tokensOut: 0, source: null, reason: 'sin directorio de transcripts Claude' };
  }

  const files = readdirSync(projectDir).filter((f) => f.endsWith('.jsonl'));
  if (!files.length) {
    return { tokensIn: 0, tokensOut: 0, source: null, reason: 'sin archivos .jsonl' };
  }

  let totalIn = 0;
  let totalOut = 0;
  let totalMsgs = 0;
  for (const file of files) {
    const content = readFileSync(join(projectDir, file), 'utf8');
    const { tokensIn, tokensOut, messages } = parseTranscriptTokens(content, windowStart, windowEnd);
    totalIn += tokensIn;
    totalOut += tokensOut;
    totalMsgs += messages;
  }

  if (totalIn === 0 && totalOut === 0) {
    return { tokensIn: 0, tokensOut: 0, source: 'claude', reason: 'sin tokens en ventana' };
  }

  return { tokensIn: totalIn, tokensOut: totalOut, source: 'claude', messages: totalMsgs };
}
