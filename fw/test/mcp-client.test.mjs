import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mcpCall,
  mcpListTools,
  McpClientError,
  resolveMcpServer,
} from '../lib/mcp-client.mjs';
import { makeTmpRoot, cleanupRoot, makeTestParams } from '../test-utils/helpers.mjs';

const FIXTURE_DIR = dirname(fileURLToPath(import.meta.url));
const FAKE_SERVER = join(FIXTURE_DIR, '..', 'fixtures', 'fake-mcp-server.mjs');

function writeStdioMcp(root, serverName = 'fake', extra = {}) {
  writeFileSync(join(root, '.mcp.json'), JSON.stringify({
    mcpServers: {
      [serverName]: {
        command: process.execPath,
        args: [FAKE_SERVER],
        ...extra,
      },
    },
  }, null, 2), 'utf8');
}

function writeHttpMcp(root) {
  writeFileSync(join(root, '.mcp.json'), JSON.stringify({
    mcpServers: {
      supabase: {
        type: 'http',
        url: 'https://mcp.supabase.com/mcp',
      },
    },
  }, null, 2), 'utf8');
}

function writeSilentServer(root) {
  writeFileSync(join(root, '.mcp.json'), JSON.stringify({
    mcpServers: {
      silent: {
        command: process.execPath,
        args: ['-e', 'process.stdin.resume()'],
      },
    },
  }, null, 2), 'utf8');
}

test('mcpListTools + mcpCall: camino feliz con fake-mcp-server', async () => {
  const root = makeTmpRoot();
  try {
    writeStdioMcp(root);
    const params = makeTestParams(root);

    const tools = await mcpListTools(root, 'fake', { params });
    assert.ok(Array.isArray(tools.tools));
    assert.ok(tools.tools.some((t) => t.name === 'echo'));

    const result = await mcpCall(root, 'fake', 'echo', { hola: 'mundo' }, { params });
    const text = result.content[0].text;
    assert.deepEqual(JSON.parse(text), { hola: 'mundo' });
  } finally {
    cleanupRoot(root);
  }
});

test('mcpCall: tool inexistente → error MCP limpio', async () => {
  const root = makeTmpRoot();
  try {
    writeStdioMcp(root);
    const params = makeTestParams(root);

    await assert.rejects(
      () => mcpCall(root, 'fake', 'no_existe', {}, { params }),
      (err) => {
        assert.ok(err instanceof McpClientError);
        assert.equal(err.code, 'mcp_rpc_error');
        assert.match(err.message, /desconocida/);
        return true;
      },
    );
  } finally {
    cleanupRoot(root);
  }
});

test('resolveMcpServer: servidor HTTP rechazado', () => {
  const root = makeTmpRoot();
  try {
    writeHttpMcp(root);
    assert.throws(
      () => resolveMcpServer(root, 'supabase'),
      (err) => {
        assert.ok(err instanceof McpClientError);
        assert.equal(err.code, 'http_not_supported');
        return true;
      },
    );
  } finally {
    cleanupRoot(root);
  }
});

test('mcpCall: servidor que no responde → timeout sin colgar', async () => {
  const root = makeTmpRoot();
  try {
    writeSilentServer(root);
    const params = makeTestParams(root, {
      mcp: { connect_timeout_ms: 500, call_timeout_ms: 500, kill_timeout_ms: 500 },
    });

    const t0 = Date.now();
    await assert.rejects(
      () => mcpListTools(root, 'silent', { params }),
      (err) => {
        assert.ok(err instanceof McpClientError);
        assert.equal(err.code, 'timeout');
        return true;
      },
    );
    const elapsed = Date.now() - t0;
    assert.ok(elapsed < 8000, `no debería colgar (tomó ${elapsed}ms)`);
  } finally {
    cleanupRoot(root);
  }
});

test('resolveMcpServer: servidor no encontrado', () => {
  const root = makeTmpRoot();
  try {
    mkdirSync(root, { recursive: true });
    writeStdioMcp(root, 'fake');
    assert.throws(
      () => resolveMcpServer(root, 'ausente'),
      (err) => err.code === 'server_not_found',
    );
  } finally {
    cleanupRoot(root);
  }
});
