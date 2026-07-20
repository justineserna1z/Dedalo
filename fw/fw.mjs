#!/usr/bin/env node
// fw — capa de datos de aprendizaje de Dédalo.
// Dispatcher delgado: parseo de args + switch que importa fw/lib/*.mjs.
// Cero dependencias: node:sqlite (Node >= 22.5) + Ollama local para embeddings.
// Fuente de verdad = markdown en git; esta DB es derivada y reconstruible.
// Spec: docs/SPEC_CLI_CONTRACT.md
import { loadParams, openDb } from './lib/db.mjs';
import { lessonAdd, lessonsSearch, embedPending } from './lib/lessons.mjs';
import { configCmd, taskStart, taskClose, reviewAdd, status } from './lib/telemetry.mjs';
import { gpuDetect } from './lib/gpu.mjs';
import { migrate } from './lib/migrate.mjs';
import { doctor } from './lib/doctor.mjs';
import { exportCmd, rebuildCmd } from './lib/export.mjs';
import { onboard, onboardVerify } from './lib/onboard.mjs';
import { graphRender } from './lib/graph.mjs';
import { icaro } from './lib/icaro.mjs';
import { prodUnlock, prodStatus, prodLock } from './lib/prod.mjs';
import { sleep } from './lib/sleep.mjs';
import { tierReport } from './lib/tier-report.mjs';
import { providersRefresh } from './lib/providers.mjs';
import { runMcpServer, mcpHelp, mcpListJson } from './lib/mcp-server.mjs';
import { handoffWrite, handoffShow, handoffClear } from './lib/handoff.mjs';

// Flags booleanos: NUNCA consumen el token siguiente como valor.
// Sin esta lista, `icaro --json "pregunta"` se tragaba la pregunta
// (CLI orden-dependiente = footgun para agentes; contrato §5).
const BOOLEAN_FLAGS = new Set(['json', 'quiet', 'verify', 'open', 'force', 'no-lessons', 'no-boost', 'dry-run', 'apply', 'help', 'auto', 'show', 'clear']);

function parseArgs(argv) {
  const flags = {}; const pos = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--') { pos.push(...argv.slice(i + 1)); break; }
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const next = argv[i + 1];
      if (!BOOLEAN_FLAGS.has(key) && next !== undefined && !String(next).startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      pos.push(argv[i]);
    }
  }
  return { flags, pos };
}

function emit({ exitCode, human, json }, flags) {
  if (flags.json) {
    console.log(JSON.stringify(json));
  } else if (!flags.quiet) {
    console.log(human);
  }
  process.exitCode = exitCode;
}

function usage() {
  return `fw — capa de datos de Dédalo
uso:
  fw init
  fw gpu-detect                    detecta VRAM y elige variante Gemma4 local (models.json)
  fw config telemetry [off|local-only|aggregate]
  fw lesson-add [--kind constraint|incident|pattern|preference] [--source X] "texto"
  fw lessons-search [--k 5] "descripción de la tarea"
  fw embed-pending
  fw task-start --task T1.2
  fw task-close --task T1.2 --tipo feature --clase critica --modelo sonnet --resultado aprobado --dur 38 --est 45 [--archivos "a.ts,b.ts"]
  fw review-add --task 3 --severidad critica --categoria tenant-leak "detalle"
  fw status
  fw migrate                       mueve fw.db legacy de .framework/ a %LOCALAPPDATA%\\fw\\<slug>
  fw doctor                        preflight del entorno (Node, Git, Ollama, GPU…)
  fw export                        vuelca fw.db a docs/export/*.jsonl (sin embeddings)
  fw rebuild [--force]             reconstruye fw.db desde docs/export/
  fw onboard [--verify] [--telemetry off|local-only|aggregate]
                                   ceremonia de onboarding (SPEC_ONBOARDING.md)
  fw graph-render [--open]         mapa HTML autocontenido (SPEC_MEMORY_GRAPH.md)
  fw icaro [--json] [--no-lessons] "pregunta al advisor local"
  fw prod-unlock --reason "motivo" [--ttl 30m]   ventana temporal de acceso a producción
  fw prod-status                                 estado de la ventana prod
  fw prod-lock                                   cierra la ventana antes del TTL
  fw sleep [--dry-run]                           ciclo nocturno: embed, dedup, decay, export
  fw tier-report                                 sugerencias de tier con evidencia
  fw providers refresh [--apply]                 tamaños gemma4 desde Ollama (no toca precios)
  fw mcp [--help]                                servidor MCP stdio (tools fw_*)
  fw handoff --next "..." [--plan "..."] [--nota "..."] [--ticket "..."]
                                   guarda snapshot de sesion en caliente (SPEC_HANDOFF.md)
  fw handoff --show               muestra el ultimo snapshot guardado
  fw handoff --clear              borra el snapshot guardado
flags globales: --root <path>, --json, --quiet
env: FW_OLLAMA_URL, FW_EMBED_MODEL (embeddinggemma), FW_EMBED_DIMS (256), FW_DATA_DIR`;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { flags, pos } = parseArgs(rest);
  const root = flags.root ?? process.cwd();

  if (!cmd) {
    if (flags.json) console.log(JSON.stringify({ error: 'comando requerido', code: 'usage_error' }));
    else console.log(usage());
    process.exitCode = 0;
    return;
  }

  let params;
  try {
    params = loadParams(root);
  } catch (err) {
    if (flags.json) console.log(JSON.stringify({ error: err.message, code: err.code ?? 'data_error' }));
    else console.error(err.message);
    process.exitCode = 3;
    return;
  }

  const dbCommands = new Set(['lesson-add', 'lessons-search', 'embed-pending', 'task-close', 'review-add', 'status', 'export', 'icaro', 'sleep', 'tier-report']);
  let db = null;
  try {
    if (dbCommands.has(cmd)) db = openDb(params);

    switch (cmd) {
      case 'init': {
        openDb(params).close();
        emit({ exitCode: 0, human: 'fw.db inicializada en .framework/', json: { ok: true, dir: params.dataDir } }, flags);
        break;
      }
      case 'lesson-add': {
        const text = pos.join(' ');
        const result = await lessonAdd(db, params, { text, kind: flags.kind, source: flags.source });
        emit(result, flags);
        break;
      }
      case 'lessons-search': {
        const result = await lessonsSearch(db, params, { query: pos.join(' '), k: flags.k ? Number(flags.k) : undefined });
        emit(result, flags);
        break;
      }
      case 'embed-pending': {
        emit(await embedPending(db, params), flags);
        break;
      }
      case 'config': {
        emit(configCmd(root, pos), flags);
        break;
      }
      case 'task-start': {
        emit(taskStart(root, flags), flags);
        break;
      }
      case 'task-close': {
        emit(taskClose(db, root, params, flags), flags);
        break;
      }
      case 'review-add': {
        emit(reviewAdd(db, flags, pos.join(' ')), flags);
        break;
      }
      case 'gpu-detect': {
        emit(await gpuDetect(root, params), flags);
        break;
      }
      case 'status': {
        emit(status(db), flags);
        break;
      }
      case 'migrate': {
        emit(migrate(root), flags);
        break;
      }
      case 'doctor': {
        emit(await doctor(root, params), flags);
        break;
      }
      case 'export': {
        emit(await exportCmd(root, params, db), flags);
        break;
      }
      case 'rebuild': {
        emit(await rebuildCmd(root, params, { force: Boolean(flags.force) }), flags);
        break;
      }
      case 'onboard': {
        if (flags.telemetry && !['off', 'local-only', 'aggregate'].includes(flags.telemetry)) {
          emit({
            exitCode: 1,
            human: 'valor inválido para --telemetry. Usa: off | local-only | aggregate',
            json: { error: 'valor inválido', code: 'usage_error' },
          }, flags);
          break;
        }
        if (flags.verify) {
          emit(onboardVerify(root, params), flags);
        } else {
          emit(await onboard(root, params, {
            telemetryFlag: typeof flags.telemetry === 'string' ? flags.telemetry : undefined,
            jsonMode: Boolean(flags.json),
          }), flags);
        }
        break;
      }
      case 'graph-render': {
        emit(await graphRender(root, params, {
          open: Boolean(flags.open),
          jsonMode: Boolean(flags.json),
        }), flags);
        break;
      }
      case 'icaro': {
        const result = await icaro(root, db, params, {
          question: pos.join(' '),
          noLessons: Boolean(flags['no-lessons']),
        });
        emit(result, flags);
        break;
      }
      case 'prod-unlock': {
        emit(prodUnlock(root, params, flags), flags);
        break;
      }
      case 'prod-status': {
        emit(prodStatus(root, flags), flags);
        break;
      }
      case 'prod-lock': {
        emit(prodLock(root, flags), flags);
        break;
      }
      case 'sleep': {
        emit(await sleep(root, params, db, { dryRun: Boolean(flags['dry-run']) }), flags);
        break;
      }
      case 'tier-report': {
        emit(tierReport(db, params), flags);
        break;
      }
      case 'providers': {
        const sub = pos[0];
        if (sub !== 'refresh') {
          emit({
            exitCode: 1,
            human: 'uso: fw providers refresh [--apply] [--json]',
            json: { error: 'subcommand requerido: refresh', code: 'usage_error' },
          }, flags);
          break;
        }
        emit(await providersRefresh(params, { apply: Boolean(flags.apply) }), flags);
        break;
      }
      case 'mcp': {
        if (flags.help || pos[0] === 'help') {
          emit(mcpHelp(), flags);
          break;
        }
        if (flags.json) {
          // Lista tools y sale — no bloquea stdin (útil para agentes/CI)
          emit(mcpListJson(root), flags);
          break;
        }
        const result = await runMcpServer({ root, params });
        process.exitCode = result.exitCode;
        break;
      }
      case 'handoff': {
        if (flags.show) {
          emit(handoffShow(root), flags);
          break;
        }
        if (flags.clear) {
          emit(handoffClear(root), flags);
          break;
        }
        emit(handoffWrite(root, flags), flags);
        break;
      }
      default: {
        if (flags.json) console.log(JSON.stringify({ error: `comando desconocido: ${cmd}`, code: 'usage_error' }));
        else { console.error(`comando desconocido: ${cmd}`); console.error(usage()); }
        process.exitCode = 1;
      }
    }
  } catch (err) {
    const code = err.code === 'DATA_ERROR' ? 3 : 3;
    if (flags.json) console.log(JSON.stringify({ error: err.message, code: err.code ?? 'data_error' }));
    else console.error(err.message);
    process.exitCode = code;
  } finally {
    if (db) db.close();
  }
}

await main();
