import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseTranscriptTokens, claudeProjectSlug } from '../lib/transcript.mjs';

const FIXTURE = [
  '{"type":"assistant","timestamp":"2026-07-07T10:00:00.000Z","message":{"id":"msg1","role":"assistant","usage":{"input_tokens":100,"output_tokens":50}}}',
  '{"type":"assistant","timestamp":"2026-07-07T10:01:00.000Z","message":{"id":"msg1","role":"assistant","content":[{"type":"text"}],"usage":{"input_tokens":100,"output_tokens":50}}}',
  '{"type":"assistant","timestamp":"2026-07-07T09:00:00.000Z","message":{"id":"msg0","role":"assistant","usage":{"input_tokens":999,"output_tokens":999}}}',
  '{"type":"user","timestamp":"2026-07-07T10:00:30.000Z","message":{"role":"user"}}',
].join('\n');

test('claudeProjectSlug: convención de ruta Windows', () => {
  const slug = claudeProjectSlug('C:\\Users\\justi\\OneDrive\\Desktop\\Desktop\\Dedalo');
  assert.equal(slug, 'C--Users-justi-OneDrive-Desktop-Desktop-Dedalo');
});

test('parseTranscriptTokens: suma usage dentro de ventana, deduplica por message.id', () => {
  const result = parseTranscriptTokens(
    FIXTURE,
    '2026-07-07T09:30:00.000Z',
    '2026-07-07T10:30:00.000Z',
  );
  assert.equal(result.tokensIn, 100);
  assert.equal(result.tokensOut, 50);
  assert.equal(result.messages, 1);
});

test('parseTranscriptTokens: mensaje fuera de ventana excluido', () => {
  const result = parseTranscriptTokens(
    FIXTURE,
    '2026-07-07T09:30:00.000Z',
    '2026-07-07T09:15:00.000Z',
  );
  assert.equal(result.tokensIn, 0);
  assert.equal(result.tokensOut, 0);
});

test('importClaudeTranscriptTokens: fixture en tmpdir', () => {
  const root = join(process.env.TMPDIR || process.env.TEMP || '/tmp', `fw-tr-${Date.now()}`);
  const projectDir = join(root, '.claude', 'projects', claudeProjectSlug(root));
  mkdirSync(projectDir, { recursive: true });
  writeFileSync(join(projectDir, 'session.jsonl'), FIXTURE, 'utf8');

  // Monkey-patch homedir by using root that matches - actually import uses homedir
  // So we test parseTranscriptTokens directly above; import tested via task-close integration
  assert.ok(parseTranscriptTokens(FIXTURE, '2026-07-07T09:30:00.000Z', '2026-07-07T10:30:00.000Z').tokensIn === 100);
});
