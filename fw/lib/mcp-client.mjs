// fw/lib/mcp-client.mjs — cliente JSON-RPC 2.0 stdio mínimo para servidores MCP.
// Spec: docs/SPEC_MEMORY_GRAPH.md §"Esfuerzo y secuencia", docs/SPEC_CLI_CONTRACT.md
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadParams } from './db.mjs';

export class McpClientError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'McpClientError';
    this.code = code;
  }
}

function readMcpServers(root) {
  const cfgPath = join(root, '.mcp.json');
  if (!existsSync(cfgPath)) return null;
  try {
    const raw = JSON.parse(readFileSync(cfgPath, 'utf8'));
    return raw.mcpServers ?? raw;
  } catch (err) {
    throw new McpClientError(`.mcp.json ilegible: ${err.message}`, 'mcp_config_invalid');
  }
}

function substituteProjectPath(value, root) {
  return String(value).replace(/__PROJECT_PATH__/g, resolve(root));
}

export function resolveMcpServer(root, serverName) {
  const servers = readMcpServers(root);
  if (!servers) {
    throw new McpClientError(`no existe .mcp.json en ${resolve(root)}`, 'mcp_config_missing');
  }
  const cfg = servers[serverName];
  if (!cfg) {
    throw new McpClientError(`servidor MCP "${serverName}" no encontrado en .mcp.json`, 'server_not_found');
  }
  if (cfg.type === 'http' || (cfg.url && !cfg.command)) {
    throw new McpClientError(
      `servidor MCP "${serverName}" usa transporte HTTP — solo stdio soportado en v1`,
      'http_not_supported',
    );
  }
  if (!cfg.command) {
    throw new McpClientError(`servidor MCP "${serverName}" no tiene "command" stdio`, 'invalid_server');
  }
  return cfg;
}

function mergeMcpTimeouts(opts = {}, params = {}) {
  const mcp = params.mcp ?? {};
  return {
    connect_timeout_ms: opts.connect_timeout_ms ?? mcp.connect_timeout_ms ?? 10_000,
    call_timeout_ms: opts.call_timeout_ms ?? mcp.call_timeout_ms ?? 30_000,
    kill_timeout_ms: opts.kill_timeout_ms ?? mcp.kill_timeout_ms ?? 2_000,
  };
}

class McpSession {
  constructor(proc, timeouts) {
    this.proc = proc;
    this.timeouts = timeouts;
    this.buffer = '';
    this.pending = new Map();
    this.nextId = 1;
    this.stderr = '';
    this.closed = false;

    proc.stdout.on('data', (chunk) => this._onStdout(chunk));
    proc.stderr.on('data', (chunk) => { this.stderr += chunk.toString(); });
    proc.on('error', (err) => this._failAll(new McpClientError(err.message, 'spawn_error')));
  }

  _onStdout(chunk) {
    this.buffer += chunk.toString();
    let idx;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.id === undefined || !this.pending.has(msg.id)) continue;
      const entry = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) {
        entry.reject(new McpClientError(msg.error.message ?? 'error MCP', 'mcp_rpc_error'));
      } else {
        entry.resolve(msg.result);
      }
    }
  }

  _failAll(err) {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }

  request(method, params, timeoutMs) {
    if (this.closed) {
      return Promise.reject(new McpClientError('sesión MCP cerrada', 'closed'));
    }
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new McpClientError(`timeout en ${method} (${timeoutMs}ms)`, 'timeout'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new McpClientError(err.message, 'stdio_error'));
      }
    });
  }

  notify(method, params = {}) {
    if (this.closed) return;
    try {
      this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
    } catch {
      // proceso ya cerrado
    }
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    this._failAll(new McpClientError('sesión MCP cerrada', 'closed'));

    try {
      this.proc.stdin.end();
    } catch {
      // ignore
    }

    if (this.proc.exitCode !== null || this.proc.killed) return;

    this.proc.kill('SIGTERM');
    await new Promise((resolve) => {
      const killTimer = setTimeout(() => {
        if (this.proc.exitCode === null && !this.proc.killed) {
          this.proc.kill('SIGKILL');
        }
        resolve();
      }, this.timeouts.kill_timeout_ms);
      this.proc.once('exit', () => {
        clearTimeout(killTimer);
        resolve();
      });
    });
  }
}

async function withMcpSession(root, serverName, fn, opts = {}) {
  const params = opts.params ?? loadParams(root);
  const timeouts = mergeMcpTimeouts(opts, params);
  const cfg = resolveMcpServer(root, serverName);

  const env = { ...process.env };
  for (const [key, value] of Object.entries(cfg.env ?? {})) {
    env[key] = substituteProjectPath(value, root);
  }

  const args = (cfg.args ?? []).map((arg) => substituteProjectPath(arg, root));
  const proc = spawn(cfg.command, args, {
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const session = new McpSession(proc, timeouts);

  try {
    const initResult = await session.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'dedalo-fw', version: '1.0.0' },
    }, timeouts.connect_timeout_ms);

    session.notify('notifications/initialized', {});

    return await fn(session, initResult, timeouts);
  } finally {
    await session.close();
  }
}

export async function mcpListTools(root, serverName, opts = {}) {
  const params = opts.params ?? loadParams(root);
  const timeouts = mergeMcpTimeouts(opts, params);

  return withMcpSession(root, serverName, async (session) => {
    return session.request('tools/list', {}, timeouts.call_timeout_ms);
  }, { ...opts, params });
}

export async function mcpCall(root, serverName, toolName, args = {}, opts = {}) {
  const params = opts.params ?? loadParams(root);
  const timeouts = mergeMcpTimeouts(opts, params);

  return withMcpSession(root, serverName, async (session) => {
    return session.request('tools/call', {
      name: toolName,
      arguments: args,
    }, timeouts.call_timeout_ms);
  }, { ...opts, params });
}
