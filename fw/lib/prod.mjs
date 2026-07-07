// fw/lib/prod.mjs — ventana temporal de acceso a producción.
// Spec: docs/SPEC_SECURITY.md §4
//
// NOTA: la detección pasiva de entorno prod (.mcp.prod.json cargado, DATABASE_URL
// sin localhost, FW_ENV=production, etc.) NO es responsabilidad de este módulo —
// corresponde a los CLAUDE.md / AGENTS.md de cada proyecto. Aquí solo gestionamos
// la ventana explícita prod_unlock en .framework/config.json.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readConfig, writeConfig, now } from './db.mjs';

const LOG_HEADER = `# PROD_ACCESS_LOG

| fecha | motivo | ttl | estado |
|-------|--------|-----|--------|
`;

export function getProdLogPath(root) {
  return join(root, 'PROD_ACCESS_LOG.md');
}

/** Parsea TTL: "30m", "2h". Default en minutos si no se pasa string. */
export function parseTtl(ttlStr, defaultMinutes) {
  if (!ttlStr) return defaultMinutes;
  const m = String(ttlStr).trim().match(/^(\d+(?:\.\d+)?)\s*([mMhH])$/);
  if (!m) throw Object.assign(new Error(`TTL inválido: "${ttlStr}". Usa formato "30m" o "2h"`), { code: 'usage_error' });
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  return unit === 'h' ? n * 60 : n;
}

function ensureLogHeader(root) {
  const logPath = getProdLogPath(root);
  if (!existsSync(logPath)) {
    writeFileSync(logPath, LOG_HEADER, 'utf8');
  }
}

function appendLogRow(root, { fecha, motivo, ttl, estado }) {
  ensureLogHeader(root);
  const logPath = getProdLogPath(root);
  const safe = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const row = `| ${safe(fecha)} | ${safe(motivo)} | ${safe(ttl)} | ${safe(estado)} |\n`;
  writeFileSync(logPath, readFileSync(logPath, 'utf8') + row, 'utf8');
}

/** Actualiza la última fila con estado "activa" al nuevo estado. */
export function updateLastActiveLogRow(root, newStatus) {
  const logPath = getProdLogPath(root);
  if (!existsSync(logPath)) return false;
  const lines = readFileSync(logPath, 'utf8').split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].includes('| activa |')) {
      lines[i] = lines[i].replace('| activa |', `| ${newStatus} |`);
      writeFileSync(logPath, lines.join('\n'), 'utf8');
      return true;
    }
  }
  return false;
}

function addMinutes(isoStr, minutes) {
  return new Date(new Date(isoStr).getTime() + minutes * 60_000).toISOString();
}

function remainingMinutes(expiresAt, clock = Date.now) {
  const ms = new Date(expiresAt).getTime() - clock();
  return Math.max(0, Math.ceil(ms / 60_000));
}

function isExpired(unlock, clock = Date.now) {
  return new Date(unlock.expires_at).getTime() <= clock();
}

function clearUnlock(root, cfg) {
  const next = { ...cfg };
  delete next.prod_unlock;
  writeConfig(root, next);
  return next;
}

/**
 * API exportada para futuras integraciones (agentes, hooks).
 * Devuelve true solo si hay ventana activa y no expirada.
 */
export function isProdUnlocked(root, { clock = Date.now } = {}) {
  const cfg = readConfig(root);
  const unlock = cfg.prod_unlock;
  if (!unlock?.expires_at) return false;
  if (isExpired(unlock, clock)) {
    clearUnlock(root, cfg);
    updateLastActiveLogRow(root, 'expirada');
    return false;
  }
  return true;
}

export function prodUnlock(root, params, flags) {
  if (!flags.reason) {
    return {
      exitCode: 1,
      human: 'uso: fw prod-unlock --reason "motivo" [--ttl 30m]',
      json: { error: '--reason es obligatorio', code: 'usage_error' },
    };
  }

  let ttlMinutes;
  try {
    ttlMinutes = parseTtl(flags.ttl, params.prod.default_ttl_minutes);
  } catch (err) {
    return {
      exitCode: 1,
      human: err.message,
      json: { error: err.message, code: 'usage_error' },
    };
  }

  const grantedAt = now();
  const expiresAt = addMinutes(grantedAt, ttlMinutes);
  const ttlLabel = flags.ttl ?? `${params.prod.default_ttl_minutes}m`;

  const cfg = readConfig(root);
  cfg.prod_unlock = { reason: flags.reason, granted_at: grantedAt, expires_at: expiresAt };
  writeConfig(root, cfg);
  appendLogRow(root, { fecha: grantedAt, motivo: flags.reason, ttl: ttlLabel, estado: 'activa' });

  return {
    exitCode: 0,
    human: `producción desbloqueada hasta ${expiresAt} (${ttlMinutes} min) — motivo: ${flags.reason}`,
    json: { reason: flags.reason, granted_at: grantedAt, expires_at: expiresAt, ttl_minutes: ttlMinutes },
  };
}

export function prodStatus(root, flags, { clock = Date.now } = {}) {
  const cfg = readConfig(root);
  const unlock = cfg.prod_unlock;

  if (!unlock?.expires_at) {
    return {
      exitCode: 0,
      human: 'sin ventana de producción activa',
      json: { active: false, reason: null, expires_at: null, remaining_min: 0 },
    };
  }

  if (isExpired(unlock, clock)) {
    clearUnlock(root, cfg);
    updateLastActiveLogRow(root, 'expirada');
    return {
      exitCode: 0,
      human: 'ventana expirada — limpiada de config y marcada en PROD_ACCESS_LOG.md',
      json: { active: false, reason: unlock.reason, expires_at: unlock.expires_at, remaining_min: 0, expired: true },
    };
  }

  const remaining = remainingMinutes(unlock.expires_at, clock);
  return {
    exitCode: 0,
    human: `ventana activa — ${remaining} min restantes\nmotivo: ${unlock.reason}\nexpira: ${unlock.expires_at}`,
    json: { active: true, reason: unlock.reason, expires_at: unlock.expires_at, remaining_min: remaining },
  };
}

export function prodLock(root, flags) {
  const cfg = readConfig(root);
  const unlock = cfg.prod_unlock;

  if (!unlock?.expires_at) {
    return {
      exitCode: 0,
      human: 'no había ventana activa',
      json: { locked: false, had_active: false },
    };
  }

  clearUnlock(root, cfg);
  updateLastActiveLogRow(root, 'cerrada manualmente');

  return {
    exitCode: 0,
    human: 'ventana de producción cerrada manualmente',
    json: { locked: true, had_active: true, reason: unlock.reason },
  };
}
