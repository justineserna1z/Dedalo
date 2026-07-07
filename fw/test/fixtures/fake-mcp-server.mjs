#!/usr/bin/env node
// Mini servidor MCP stdio para tests — initialize, tools/list, tools/call (echo + arquitectura).
import process from 'node:process';

let buffer = '';

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function handle(msg) {
  if (msg.method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'fake-mcp-server', version: '1.0.0' },
      },
    });
    return;
  }

  if (msg.method === 'notifications/initialized') {
    return;
  }

  if (msg.method === 'tools/list') {
    send({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        tools: [
          {
            name: 'echo',
            description: 'Devuelve los argumentos recibidos',
            inputSchema: { type: 'object' },
          },
          {
            name: 'get_architecture',
            description: 'Devuelve módulos/archivos de prueba',
            inputSchema: { type: 'object' },
          },
        ],
      },
    });
    return;
  }

  if (msg.method === 'tools/call') {
    const toolName = msg.params?.name;
    if (toolName === 'echo') {
      send({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(msg.params.arguments ?? {}) }],
        },
      });
      return;
    }

    if (toolName === 'get_architecture') {
      const payload = {
        modules: [
          { name: 'lib/db.mjs', path: 'lib/db.mjs' },
          { name: 'lib/onboard.mjs', path: 'lib/onboard.mjs' },
          { name: 'fw.mjs', path: 'fw.mjs' },
        ],
      };
      send({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload) }],
        },
      });
      return;
    }

    send({
      jsonrpc: '2.0',
      id: msg.id,
      error: { code: -32601, message: `tool desconocida: ${toolName}` },
    });
  }
}

process.stdin.on('data', (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    try {
      handle(JSON.parse(line));
    } catch {
      // ignorar líneas inválidas
    }
  }
});
