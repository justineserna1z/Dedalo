// fw/lib/tier-report.mjs — sugerencias de tier basadas en evidencia.
// Spec: docs/SPEC_MODEL_ROUTING.md §4, docs/SPEC_DATA_LAYER.md §6
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FW_ROOT } from './db.mjs';

function tierRank(modelo, tierMap) {
  for (const [tier, name] of Object.entries(tierMap)) {
    if (name === modelo) return Number(tier.slice(1));
  }
  return 99;
}

function buildTierMap() {
  const models = JSON.parse(readFileSync(join(FW_ROOT, 'models.json'), 'utf8'));
  const map = {};
  for (const prov of Object.values(models.providers ?? {})) {
    for (const [tier, name] of Object.entries(prov.models ?? {})) {
      map[name] = tier;
    }
  }
  return map;
}

export function analyzeGroups(rows, params) {
  const minN = params.evidence.min_cases_param_change;
  const underThreshold = params.evidence.approval_underprovisioned;
  const overDelta = params.evidence.approval_overprovisioned_delta;
  const tierMap = buildTierMap();

  const byTipo = new Map();
  for (const r of rows) {
    const key = r.tipo ?? '(sin tipo)';
    if (!byTipo.has(key)) byTipo.set(key, []);
    byTipo.get(key).push(r);
  }

  const groups = [];
  const suggestions = [];

  for (const [tipo, tipoRows] of byTipo) {
    const byModelo = new Map();
    for (const r of tipoRows) {
      const m = r.modelo ?? '(sin modelo)';
      if (!byModelo.has(m)) byModelo.set(m, []);
      byModelo.get(m).push(r);
    }

    for (const [modelo, modelRows] of byModelo) {
      const n = modelRows.length;
      const approved = modelRows.filter((r) => r.resultado === 'aprobado').length;
      const rate = n > 0 ? approved / n : 0;
      const approvedRows = modelRows.filter((r) => r.resultado === 'aprobado');
      const realCosts = approvedRows.filter((r) => !r.costo_estimado && r.costo_usd != null);
      const estCosts = approvedRows.filter((r) => r.costo_estimado && r.costo_usd != null);
      const avgCostReal = realCosts.length
        ? realCosts.reduce((s, r) => s + r.costo_usd, 0) / realCosts.length
        : null;
      const avgCostEst = estCosts.length
        ? estCosts.reduce((s, r) => s + r.costo_usd, 0) / estCosts.length
        : null;
      const avgDur = modelRows.filter((r) => r.dur_min != null).reduce((s, r) => s + r.dur_min, 0)
        / (modelRows.filter((r) => r.dur_min != null).length || 1);

      const g = {
        tipo, modelo, n, approved, approval_rate: rate,
        avg_cost_real: avgCostReal, avg_cost_est: avgCostEst,
        avg_dur_min: avgDur || null,
        sufficient_evidence: n >= minN,
      };
      groups.push(g);

      if (n < minN) continue;

      if (rate < underThreshold) {
        suggestions.push({
          type: 'subir',
          tipo, modelo, n, rate,
          message: `considera subir tier para ${tipo} con ${modelo} (aprobación ${(rate * 100).toFixed(0)}%, n=${n})`,
        });
      }
    }

    const modelEntries = [...byModelo.entries()].map(([modelo, modelRows]) => ({
      modelo,
      n: modelRows.length,
      rate: modelRows.filter((r) => r.resultado === 'aprobado').length / modelRows.length,
      tierRank: tierRank(modelo, tierMap),
    })).filter((e) => e.n >= minN);

    modelEntries.sort((a, b) => a.tierRank - b.tierRank);
    for (let i = 0; i < modelEntries.length; i++) {
      for (let j = i + 1; j < modelEntries.length; j++) {
        const cheap = modelEntries[i];
        const expensive = modelEntries[j];
        if (expensive.rate <= cheap.rate + overDelta) {
          suggestions.push({
            type: 'bajar',
            tipo, modelo: expensive.modelo, n: expensive.n, rate: expensive.rate,
            message: `considera bajar tier para ${tipo}: ${expensive.modelo} (${(expensive.rate * 100).toFixed(0)}%) vs ${cheap.modelo} (${(cheap.rate * 100).toFixed(0)}%) con n≥${minN}`,
          });
        }
      }
    }
  }

  return { groups, suggestions, minN };
}

export function tierReport(db, params) {
  const rows = db.prepare(`
    SELECT tipo, modelo, resultado, dur_min, est_min, costo_usd, costo_estimado
    FROM tasks WHERE modelo IS NOT NULL
  `).all();

  const { groups, suggestions, minN } = analyzeGroups(rows, params);
  const lines = ['— tier-report por (tipo × modelo):'];

  for (const g of groups.sort((a, b) => a.tipo.localeCompare(b.tipo) || a.modelo.localeCompare(b.modelo))) {
    let line = `  ${g.modelo} × ${g.tipo}: n=${g.n}, aprobación ${(g.approval_rate * 100).toFixed(0)}%`;
    if (g.avg_dur_min != null) line += `, dur media ${g.avg_dur_min.toFixed(1)} min`;
    if (g.avg_cost_real != null) line += `, costo medio $${g.avg_cost_real.toFixed(4)} (real)`;
    if (g.avg_cost_est != null) line += `, costo medio $${g.avg_cost_est.toFixed(4)} (estimado)`;
    if (!g.sufficient_evidence) line += ' — sin evidencia suficiente para sugerir';
    lines.push(line);
  }

  if (suggestions.length) {
    lines.push('— sugerencias:');
    for (const s of suggestions) lines.push(`  ${s.message}`);
  } else if (groups.every((g) => !g.sufficient_evidence)) {
    lines.push('— sin evidencia suficiente para sugerir (todos los grupos con n<' + minN + ')');
  }

  return {
    exitCode: 0,
    human: lines.join('\n'),
    json: { groups, suggestions, min_cases: minN },
  };
}
