// fw/lib/mcp-server.mjs — servidor MCP stdio de Dedalo (`cetro mcp`).
// Spec: docs/SPEC_PORTABILITY.md Capa C, docs/SPEC_MCP_SERVER.md
// Cero deps: JSON-RPC 2.0 por líneas en stdin/stdout.
import { openDb, loadParams } from './db.mjs';
import { lessonAdd, lessonsSearch } from './lessons.mjs';
import { taskClose, status } from './telemetry.mjs';

export const MCP_SERVER_INFO = {
  name: 'dedalo-fw',
  version: '0.1.0',
};

export const MCP_TOOLS = [
  {
    name: 'fw_lessons_search',
    description: 'Busca lecciones relevantes en fw.db (embeddings o FTS degradado)',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Descripción de la tarea o pregunta' },
        k: { type: 'number', description: 'Top-K (opcional)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'fw_lesson_add',
    description: 'Guarda una lección transferible',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        kind: { type: 'string', enum: ['constraint', 'incident', 'pattern', 'preference'] },
        source: { type: 'string' },
      },
      required: ['text'],
    },
  },
  {
    name: 'fw_task_close',
    description: 'Cierra una tarea y registra telemetría',
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string' },
        tipo: { type: 'string' },
        clase: { type: 'string' },
        modelo: { type: 'string' },
        resultado: { type: 'string' },
        dur: { type: 'number' },
        est: { type: 'number' },
        archivos: { type: 'string' },
      },
      required: ['task', 'tipo', 'clase', 'modelo', 'resultado', 'dur', 'est'],
    },
  },
  {
    name: 'fw_status',
    description: 'Resumen de tareas y lecciones en fw.db',
    inputSchema: { type: 'object', properties: {} },
  },
];

function textResult(payload, isError = false) {
  return {
    content: [{ type: 'text', text: typeof payload === 'string' ? payload : JSON.stringify(payload) }],
    isError,
  };
}

export async function dispatchTool(name, args, ctx) {
  const { db, params, root } = ctx;
  switch (name) {
    case 'fw_lessons_search': {
      const r = await lessonsSearch(db, params, {
        query: args.query ?? '',
        k: args.k != null ? Number(args.k) : undefined,
      });
      return textResult(r.json, r.exitCode === 1);
    }
    case 'fw_lesson_add': {
      const r = await lessonAdd(db, params, {
        text: args.text ?? '',
        kind: args.kind,
        source: args.source ?? 'mcp',
      });
      return textResult(r.json, r.exitCode === 1);
    }
    case 'fw_task_close': {
      const flags = {
        task: args.task,
        tipo: args.tipo,
        clase: args.clase,
        modelo: args.modelo,
        resultado: args.resultado,
        dur: args.dur,
        est: args.est,
        archivos: args.archivos,
      };
      const r = taskClose(db, root, params, flags);
      return textResult(r.json, r.exitCode === 1 || r.exitCode === 3);
    }
    case 'fw_status': {
      const r = status(db);
      return textResult(r.json, r.exitCode === 1);
    }
    default:
      return null;
  }
}

/**
 * Maneja un mensaje JSON-RPC. Retorna respuesta a enviar, o null si notification.
 */
export async function handleMcpMessage(msg, ctx) {
  if (msg.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: MCP_SERVER_INFO,
      },
    };
  }

  if (msg.method === 'notifications/initialized' || msg.method === 'initialized') {
    return null;
  }

  if (msg.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: { tools: MCP_TOOLS },
    };
  }

  if (msg.method === 'tools/call') {
    const toolName = msg.params?.name;
    const args = msg.params?.arguments ?? {};
    const result = await dispatchTool(toolName, args, ctx);
    if (!result) {
      return {
        jsonrpc: '2.0',
        id: msg.id,
        error: { code: -32601, message: `tool desconocida: ${toolName}` },
      };
    }
    return { jsonrpc: '2.0', id: msg.id, result };
  }

  if (msg.id !== undefined) {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: { code: -32601, message: `método desconocido: ${msg.method}` },
    };
  }
  return null;
}

/**
 * Loop stdio. Bloquea hasta EOF en stdin.
 * @returns {Promise<{exitCode: number}>}
 */
export async function runMcpServer({ root, params, stdin = process.stdin, stdout = process.stdout }) {
  const db = openDb(params);
  const ctx = { db, params, root };
  let buffer = '';

  const send = (msg) => {
    stdout.write(`${JSON.stringify(msg)}\n`);
  };

  return new Promise((resolve) => {
    const onData = async (chunk) => {
      buffer += chunk.toString();
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        try {
          const reply = await handleMcpMessage(msg, ctx);
          if (reply) send(reply);
        } catch (err) {
          if (msg.id !== undefined) {
            send({
              jsonrpc: '2.0',
              id: msg.id,
              error: { code: -32000, message: err.message },
            });
          }
        }
      }
    };

    stdin.setEncoding('utf8');
    stdin.on('data', (c) => { void onData(c); });
    stdin.on('end', () => {
      try { db.close(); } catch { /* ignore */ }
      resolve({ exitCode: 0 });
    });
    stdin.on('error', () => {
      try { db.close(); } catch { /* ignore */ }
      resolve({ exitCode: 3 });
    });
  });
}

/** Uso humano / --help (no arranca el loop). */
export function mcpHelp() {
  return {
    exitCode: 0,
    human: `cetro mcp — servidor MCP stdio (Dedalo)
tools: ${MCP_TOOLS.map((t) => t.name).join(', ')}
uso: cetro mcp
     (JSON-RPC por stdin/stdout; para Cursor/Claude Code agregar en .mcp.json)
flags: --help, --root <path>, --json (imprime lista de tools y sale)`,
    json: { server: MCP_SERVER_INFO, tools: MCP_TOOLS.map((t) => t.name) },
  };
}

export function mcpListJson(root) {
  const params = loadParams(root);
  return {
    exitCode: 0,
    human: MCP_TOOLS.map((t) => t.name).join('\n'),
    json: { server: MCP_SERVER_INFO, tools: MCP_TOOLS, root, dataDir: params.dataDir },
  };
}
