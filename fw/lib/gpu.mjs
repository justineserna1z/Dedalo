// fw/lib/gpu.mjs — detección de VRAM y elección de variante Gemma4 local.
// Spec: docs/DECISIONS_LOG.md [INFRA-01], fw/models.json
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { FW_ROOT, readConfig, writeConfig, now } from './db.mjs';

const execFileP = promisify(execFile);

// Lógica pura de elección: el mayor variant que quepa en el presupuesto de VRAM,
// o el más pequeño disponible si nada cabe (o no hay VRAM detectada).
export function chooseVariant(variants, vramGb, budgetRatio) {
  const budgetGb = vramGb ? vramGb * budgetRatio : 0;
  const sorted = Object.entries(variants).sort((a, b) => a[1] - b[1]);
  let choice = sorted[0][0];
  let fitsFully = false;
  for (const [tag, gb] of sorted) {
    if (gb <= budgetGb) { choice = tag; fitsFully = true; }
  }
  return { choice, fitsFully, budgetGb };
}

export async function gpuDetect(root, params) {
  const registry = JSON.parse(readFileSync(join(FW_ROOT, 'models.json'), 'utf8'));
  const variants = registry.providers.ollama_local[`chat_variants_gb_verificado_2026-07-07`];
  let vramGb = null, source = null;
  try {
    const { stdout } = await execFileP('nvidia-smi', ['--query-gpu=memory.total', '--format=csv,noheader,nounits']);
    vramGb = Number(stdout.trim().split('\n')[0]) / 1024;
    source = 'nvidia-smi';
  } catch {
    try {
      const { stdout } = await execFileP('powershell', ['-NoProfile', '-Command',
        "(Get-CimInstance Win32_VideoController | Sort-Object AdapterRAM -Descending | Select-Object -First 1).AdapterRAM"]);
      const bytes = Number(stdout.trim());
      if (bytes > 0) { vramGb = bytes / 1e9; source = 'wmi (aproximado)'; }
    } catch { /* sin GPU detectable */ }
  }
  const { choice, fitsFully, budgetGb } = chooseVariant(variants, vramGb, params.gpu.vram_budget_ratio);
  const cfg = readConfig(root);
  cfg.local_model = `${params.gpu.chat_family}:${choice}`;
  cfg.gpu_vram_gb = vramGb ? Number(vramGb.toFixed(1)) : null;
  cfg.gpu_detect_source = source;
  cfg.fits_fully_in_vram = fitsFully;
  cfg.gpu_detected_at = now();
  writeConfig(root, cfg);

  const lines = [
    `GPU: ${vramGb ? vramGb.toFixed(1) + ' GB VRAM (' + source + ')' : 'no detectada'}`,
    `Presupuesto (${Math.round(params.gpu.vram_budget_ratio * 100)}%): ${budgetGb.toFixed(1)} GB`,
    `Elegido: ${params.gpu.chat_family}:${choice} (${variants[choice]} GB) — ${fitsFully ? 'cabe completo en VRAM' : 'NO cabe completo, Ollama hará offload parcial a RAM/CPU'}`,
    `Guardado en .framework/config.json`,
  ];
  return {
    exitCode: vramGb === null ? 2 : 0,
    human: lines.join('\n'),
    json: {
      vram_gb: cfg.gpu_vram_gb, source, budget_gb: Number(budgetGb.toFixed(1)),
      choice: cfg.local_model, fits_fully: fitsFully,
    },
  };
}
