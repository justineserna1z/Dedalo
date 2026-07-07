// fw/lib/graph.mjs — graph-render: mapa HTML autocontenido código + conocimiento.
// Spec: docs/SPEC_MEMORY_GRAPH.md, docs/SPEC_ONBOARDING.md §4-5, docs/SPEC_BRAND.md §3
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { openDb } from './db.mjs';
import { mcpCall, mcpListTools } from './mcp-client.mjs';

const execFileP = promisify(execFile);

const COLORS = {
  tinta: '#16324F',
  marmol: '#F5F1E8',
  cera: '#E8A13D',
  sol: '#D4552A',
  pluma: '#8FA3B3',
};

const DECISION_HEADING_RE = /^###\s+\[([A-Z]+-\d+)\]\s+(.+)$/gm;
const INCIDENT_HEADING_RE = /^##\s+(\d{4}-\d{2}-\d{2})\s+—\s+(.+)$/gm;
const FIELD_RE = (label) => new RegExp(`\\*\\*${label}:\\*\\*\\s*(.+?)(?=\\n\\*\\*|\\n##|\\n###|$)`, 's');

function todayStamp() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function extractField(block, label) {
  const m = block.match(FIELD_RE(label));
  return m ? m[1].trim().replace(/\s+/g, ' ') : '';
}

function extractBlock(content, startIndex) {
  const rest = content.slice(startIndex);
  const next = rest.slice(1).search(/^##\s+\d{4}-\d{2}-\d{2}\s+—/m);
  return next >= 0 ? rest.slice(0, next + 1) : rest;
}

export function parseDecisions(root) {
  const logPath = join(root, 'docs', 'DECISIONS_LOG.md');
  if (!existsSync(logPath)) return [];
  const content = readFileSync(logPath, 'utf8');
  const entries = [];
  let match;
  DECISION_HEADING_RE.lastIndex = 0;
  while ((match = DECISION_HEADING_RE.exec(content)) !== null) {
    const block = extractBlock(content, match.index);
    const estadoMatch = block.match(/\*\*Estado:\*\*\s*(\S+)/);
    entries.push({
      id: match[1],
      title: match[2].trim(),
      estado: estadoMatch?.[1] ?? 'desconocido',
      area: match[1].split('-')[0],
    });
  }
  return entries;
}

export function parseIncidents(root) {
  const logPath = join(root, 'docs', 'INCIDENT_LOG.md');
  if (!existsSync(logPath)) return [];
  const content = readFileSync(logPath, 'utf8');
  const entries = [];
  let match;
  INCIDENT_HEADING_RE.lastIndex = 0;
  while ((match = INCIDENT_HEADING_RE.exec(content)) !== null) {
    const block = extractBlock(content, match.index);
    entries.push({
      fecha: match[1],
      title: match[2].trim(),
      sintoma: extractField(block, 'Síntoma'),
      causa: extractField(block, 'Causa raíz'),
      regla: extractField(block, 'Regla preventiva'),
    });
  }
  return entries;
}

export function loadLessons(db) {
  return db.prepare(
    'SELECT id, kind, text, floor, weight, source FROM lessons ORDER BY id',
  ).all();
}

export function loadTasks(db) {
  return db.prepare('SELECT id, task, archivos FROM tasks ORDER BY id').all();
}

function parseToolText(result) {
  const text = result?.content?.find((c) => c.type === 'text')?.text;
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

function normalizeCodeFiles(data) {
  const files = new Set();
  const add = (path) => {
    if (!path || typeof path !== 'string') return;
    const clean = path.replace(/\\/g, '/').replace(/^\.\//, '');
    if (clean && !clean.includes(' ')) files.add(clean);
  };

  if (!data) return [];

  if (Array.isArray(data)) {
    for (const item of data) {
      if (typeof item === 'string') add(item);
      else if (item?.path) add(item.path);
      else if (item?.name) add(item.name);
      else if (item?.file) add(item.file);
    }
    return [...files];
  }

  if (Array.isArray(data.modules)) {
    for (const mod of data.modules) {
      add(mod.path ?? mod.name ?? mod.file);
      if (Array.isArray(mod.files)) mod.files.forEach(add);
    }
  }
  if (Array.isArray(data.files)) data.files.forEach(add);
  if (Array.isArray(data.nodes)) {
    for (const n of data.nodes) {
      if (n?.type === 'file' || n?.label?.endsWith?.('.mjs') || n?.label?.endsWith?.('.ts')) {
        add(n.path ?? n.label ?? n.id);
      }
    }
  }
  if (data.raw && typeof data.raw === 'string') {
    const paths = data.raw.match(/[\w./-]+\.(mjs|ts|tsx|js|jsx|py|go|rs)/g);
    if (paths) paths.forEach(add);
  }

  return [...files];
}

export async function fetchCodeFiles(root, params, deps = {}) {
  const listFn = deps.mcpListTools ?? mcpListTools;
  const callFn = deps.mcpCall ?? mcpCall;

  try {
    const listed = await listFn(root, 'codebase-memory-mcp', { params });
    const names = new Set((listed.tools ?? []).map((t) => t.name));
    let tool = null;
    if (names.has('get_architecture')) tool = 'get_architecture';
    else if (names.has('query_graph')) tool = 'query_graph';
    else if (names.has('search_graph')) tool = 'search_graph';
    if (!tool) {
      return { files: [], degraded: true, reason: 'servidor sin tools de arquitectura' };
    }

    const args = tool === 'query_graph'
      ? { query: 'MATCH (n) RETURN n LIMIT 50' }
      : {};
    const result = await callFn(root, 'codebase-memory-mcp', tool, args, { params });
    const data = parseToolText(result);
    const files = normalizeCodeFiles(data);
    return { files, degraded: false, reason: null };
  } catch (err) {
    return {
      files: [],
      degraded: true,
      reason: err.message ?? String(err),
    };
  }
}

export function isColdStart(decisions, lessons, incidents) {
  const realDecisions = decisions.filter((d) => d.estado !== 'PLANTILLA');
  return realDecisions.length === 0 && lessons.length === 0 && incidents.length === 0;
}

export function buildGraphModel({
  project,
  date,
  codeFiles,
  codeDegraded,
  codeDegradeReason,
  decisions,
  incidents,
  lessons,
  tasks,
  coldStart,
  params,
}) {
  const nodes = [];
  const edges = [];
  const fileSet = new Set(codeFiles);

  for (const f of codeFiles) {
    nodes.push({
      id: `code:${f}`,
      type: 'codigo',
      label: f.split('/').pop(),
      detail: f,
    });
  }

  for (const d of decisions) {
    nodes.push({
      id: `decision:${d.id}`,
      type: 'decision',
      label: d.id,
      detail: `${d.title} — Estado: ${d.estado}`,
      estado: d.estado,
    });
  }

  for (const inc of incidents) {
    nodes.push({
      id: `incident:${inc.fecha}`,
      type: 'incidente',
      label: inc.fecha,
      detail: inc.title,
      sintoma: inc.sintoma,
      causa: inc.causa,
      regla: inc.regla,
    });
  }

  for (const les of lessons) {
    nodes.push({
      id: `lesson:${les.id}`,
      type: 'leccion',
      label: les.kind,
      detail: les.text,
      kind: les.kind,
      floor: les.floor,
      weight: les.weight,
      source: les.source,
      constraint: les.kind === 'constraint',
    });
  }

  if (coldStart) {
    nodes.push({
      id: 'ejemplo:constraint',
      type: 'leccion',
      label: 'EJEMPLO',
      detail: 'Nunca desplegar sin verificar que el tenantId filtra todas las queries — incidente anonimizado de otro proyecto.',
      kind: 'constraint',
      floor: 0.45,
      weight: 1,
      source: 'EJEMPLO (no es dato real de este proyecto)',
      constraint: true,
      ejemplo: true,
    });
  }

  for (const t of tasks) {
    if (!t.archivos) continue;
    const archivos = String(t.archivos).split(',').map((a) => a.trim()).filter(Boolean);
    nodes.push({
      id: `task:${t.id}`,
      type: 'tarea',
      label: t.task ?? `task-${t.id}`,
      detail: `Tarea ${t.task ?? t.id}`,
    });
    for (const archivo of archivos) {
      const normalized = archivo.replace(/\\/g, '/');
      let codePath = null;
      if (fileSet.has(normalized)) codePath = normalized;
      else codePath = [...fileSet].find((f) => f.endsWith(normalized) || normalized.endsWith(f));
      if (codePath) {
        edges.push({
          from: `task:${t.id}`,
          to: `code:${codePath}`,
          kind: 'TOCO',
        });
      }
    }
  }

  for (const inc of incidents) {
    for (const les of lessons) {
      const src = (les.source ?? '').toUpperCase();
      if (src.includes('INCIDENT_LOG') || src.includes(inc.fecha)) {
        edges.push({ from: `incident:${inc.fecha}`, to: `lesson:${les.id}`, kind: 'GENERO' });
      }
    }
  }

  for (const les of lessons) {
    for (const f of fileSet) {
      const base = f.split('/').pop();
      if (les.text.includes(base) || les.text.includes(f)) {
        edges.push({ from: `lesson:${les.id}`, to: `code:${f}`, kind: 'APLICA_A' });
      }
    }
  }

  const constraints = [...lessons.filter((l) => l.kind === 'constraint')]
    .sort((a, b) => (b.weight * b.floor) - (a.weight * a.floor))
    .slice(0, 5);

  if (coldStart && constraints.length === 0) {
    constraints.push({
      kind: 'constraint',
      text: 'Nunca desplegar sin verificar tenantId — EJEMPLO ilustrativo',
      source: 'EJEMPLO',
      floor: 0.45,
      weight: 1,
    });
  }

  const recentIncidents = [...incidents]
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .slice(0, 3);

  return {
    project,
    date,
    nodes,
    edges,
    coldStart,
    codeDegraded,
    codeDegradeReason,
    constraints,
    recentIncidents,
    counts: {
      codigo: codeFiles.length,
      decisiones: decisions.length,
      incidentes: incidents.length,
      lecciones: lessons.length,
    },
    iterations: params.graph?.force_iterations ?? 80,
  };
}

export function forceLayout(nodes, edges, iterations = 80, width = 800, height = 500) {
  const positioned = nodes.map((n, i) => ({
    ...n,
    x: width / 2 + (i % 7) * 18 - 60,
    y: height / 2 + Math.floor(i / 7) * 18 - 40,
    vx: 0,
    vy: 0,
  }));
  const byId = new Map(positioned.map((n) => [n.id, n]));
  const links = edges
    .map((e) => ({ ...e, source: byId.get(e.from), target: byId.get(e.to) }))
    .filter((e) => e.source && e.target);

  const repulsion = 2800;
  const attraction = 0.045;
  const damping = 0.85;
  const centerPull = 0.02;

  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 0; i < positioned.length; i++) {
      for (let j = i + 1; j < positioned.length; j++) {
        const a = positioned[i];
        const b = positioned[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = repulsion / (dist * dist);
        dx = (dx / dist) * force;
        dy = (dy / dist) * force;
        a.vx += dx;
        a.vy += dy;
        b.vx -= dx;
        b.vy -= dy;
      }
    }

    for (const link of links) {
      const { source: s, target: t } = link;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = dist * attraction;
      s.vx += (dx / dist) * force;
      s.vy += (dy / dist) * force;
      t.vx -= (dx / dist) * force;
      t.vy -= (dy / dist) * force;
    }

    for (const n of positioned) {
      n.vx += (width / 2 - n.x) * centerPull;
      n.vy += (height / 2 - n.y) * centerPull;
      n.vx *= damping;
      n.vy *= damping;
      n.x += n.vx * 0.04;
      n.y += n.vy * 0.04;
      n.x = Math.max(40, Math.min(width - 40, n.x));
      n.y = Math.max(40, Math.min(height - 40, n.y));
    }
  }

  return positioned;
}

function nodeColor(type) {
  switch (type) {
    case 'codigo': return COLORS.pluma;
    case 'decision': return COLORS.tinta;
    case 'incidente': return COLORS.sol;
    case 'leccion': return COLORS.cera;
    case 'tarea': return '#B8C5CE';
    default: return COLORS.pluma;
  }
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderMapHtml(model, layoutNodes) {
  const dataJson = JSON.stringify({
    nodes: layoutNodes,
    edges: model.edges,
  }).replace(/</g, '\\u003c');

  const degradeBanner = model.codeDegraded
    ? `<div class="degrade">Sin nodos de código: ${escapeHtml(model.codeDegradeReason ?? 'MCP no disponible')}. El mapa muestra solo conocimiento institucional.</div>`
    : '';

  const coldBanner = model.coldStart
    ? `<div class="cold">Este proyecto no tiene historia todavía — tu primera decisión real va a aparecer aquí.</div>`
    : '';

  const constraintRows = model.constraints.map((c) => (
    `<li><strong>${escapeHtml(c.kind)}</strong> (peso×floor ${(c.weight * c.floor).toFixed(2)}) — ${escapeHtml(c.text)}<br><span class="muted">Fuente: ${escapeHtml(c.source ?? 'desconocida')}</span></li>`
  )).join('');

  const incidentRows = model.recentIncidents.length
    ? model.recentIncidents.map((inc) => (
      `<li><strong>${escapeHtml(inc.fecha)}</strong> — ${escapeHtml(inc.title)}<br>`
      + `Síntoma: ${escapeHtml(inc.sintoma || '—')} → Causa: ${escapeHtml(inc.causa || '—')} → Regla: ${escapeHtml(inc.regla || '—')}</li>`
    )).join('')
    : '<li class="muted">Sin incidentes registrados todavía.</li>';

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Mapa — ${escapeHtml(model.project)} (${model.date})</title>
<style>
:root { --tinta:${COLORS.tinta}; --marmol:${COLORS.marmol}; --cera:${COLORS.cera}; --sol:${COLORS.sol}; --pluma:${COLORS.pluma}; }
* { box-sizing:border-box; }
body { margin:0; font-family:system-ui,Segoe UI,sans-serif; background:var(--marmol); color:var(--tinta); }
header { padding:1rem 1.5rem; border-bottom:2px solid var(--tinta); display:flex; justify-content:space-between; align-items:flex-start; gap:1rem; }
h1 { margin:0; font-size:1.4rem; }
.counts { font-size:0.9rem; color:var(--pluma); }
main { display:grid; grid-template-columns:1fr 280px; gap:0; min-height:70vh; }
#graph-wrap { position:relative; background:#fff; border-right:1px solid var(--pluma); }
svg { width:100%; height:100%; min-height:520px; display:block; }
aside { padding:1rem; overflow:auto; background:var(--marmol); }
.panel { margin-bottom:1.2rem; }
.panel h2 { font-size:0.95rem; margin:0 0 0.5rem; border-bottom:1px solid var(--pluma); padding-bottom:0.25rem; }
.panel ul { margin:0; padding-left:1.1rem; font-size:0.85rem; }
.panel li { margin-bottom:0.6rem; }
.muted { color:var(--pluma); font-size:0.8rem; }
.degrade, .cold { margin:0.75rem 1.5rem; padding:0.6rem 0.8rem; border-left:4px solid var(--cera); background:#fff; font-size:0.9rem; }
.degrade { border-color:var(--pluma); }
#detail { font-size:0.85rem; min-height:4rem; }
#detail h3 { margin:0 0 0.4rem; font-size:0.95rem; }
footer { padding:0.8rem 1.5rem; font-size:0.8rem; color:var(--pluma); border-top:1px solid var(--pluma); }
.icaro { font-size:0.75rem; color:var(--pluma); }
.node { cursor:pointer; }
.node.constraint circle { stroke:var(--tinta); stroke-width:3px; }
.node.ejemplo circle { stroke-dasharray:4 2; }
</style>
</head>
<body>
<header>
  <div>
    <h1>${escapeHtml(model.project)}</h1>
    <div class="counts">Generado ${model.date} — ${model.counts.decisiones} decisiones · ${model.counts.incidentes} incidentes · ${model.counts.lecciones} lecciones · ${model.counts.codigo} archivos</div>
  </div>
  <div class="icaro" title="Ícaro — estado del proyecto">[Ícaro · concentrado]</div>
</header>
${degradeBanner}
${coldBanner}
<main>
  <div id="graph-wrap"><svg id="graph" viewBox="0 0 800 520"></svg></div>
  <aside>
    <div class="panel" id="detail"><h3>Detalle</h3><p class="muted">Haz clic en un nodo del grafo.</p></div>
    <div class="panel">
      <h2>Las reglas que no puedes romper</h2>
      <ul>${constraintRows}</ul>
    </div>
    <div class="panel">
      <h2>Últimos 3 incidentes</h2>
      <ul>${incidentRows}</ul>
    </div>
  </aside>
</main>
<footer>
  Generado de tu propio repo, no es una plantilla — regenera con: <code>fw graph-render</code>
</footer>
<script>
const DATA = ${dataJson};
const COLORS = { codigo:'${COLORS.pluma}', decision:'${COLORS.tinta}', incidente:'${COLORS.sol}', leccion:'${COLORS.cera}', tarea:'#B8C5CE' };
const svg = document.getElementById('graph');
const ns = 'http://www.w3.org/2000/svg';
function el(name, attrs) {
  const e = document.createElementNS(ns, name);
  for (const [k,v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  return e;
}
const gEdges = el('g');
const gNodes = el('g');
svg.appendChild(gEdges);
svg.appendChild(gNodes);
for (const e of DATA.edges) {
  const s = DATA.nodes.find(n => n.id === e.from);
  const t = DATA.nodes.find(n => n.id === e.to);
  if (!s || !t) continue;
  gEdges.appendChild(el('line', { x1:s.x, y1:s.y, x2:t.x, y2:t.y, stroke:'#ccc', 'stroke-width':'1' }));
}
for (const n of DATA.nodes) {
  const g = el('g', { class:'node' + (n.constraint ? ' constraint' : '') + (n.ejemplo ? ' ejemplo' : ''), transform:'translate('+n.x+','+n.y+')' });
  const r = n.type==='decision' ? 10 : (n.type==='tarea' ? 6 : 8);
  g.appendChild(el('circle', { r: r, fill: COLORS[n.type] || COLORS.codigo }));
  const title = el('title');
  title.textContent = n.detail || n.label;
  g.appendChild(title);
  g.addEventListener('click', () => showDetail(n));
  gNodes.appendChild(g);
}
function showDetail(n) {
  const edges = DATA.edges.filter(e => e.from===n.id || e.to===n.id);
  const edgeTxt = edges.map(e => e.kind + ': ' + (e.from===n.id ? e.to : e.from)).join('<br>') || 'Sin aristas';
  document.getElementById('detail').innerHTML = '<h3>'+esc(n.label)+'</h3><p>'+esc(n.detail||'')+'</p><p class="muted">'+edgeTxt+'</p>';
}
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
</script>
</body>
</html>`;
}

export function getMapPath(root, date = todayStamp()) {
  return join(root, 'docs', '.framework', `mapa-${date}.html`);
}

export async function openMapHtml(htmlPath) {
  await execFileP('cmd', ['/c', 'start', '', resolve(htmlPath)], { windowsHide: true });
}

export async function graphRender(root, params, options = {}) {
  const {
    open = false,
    jsonMode = false,
    date = todayStamp(),
    deps = {},
  } = options;

  const project = basename(resolve(root));
  const db = (deps.openDb ?? openDb)(params);

  let lessons;
  let tasks;
  try {
    lessons = loadLessons(db);
    tasks = loadTasks(db);
  } finally {
    db.close();
  }

  const decisions = parseDecisions(root);
  const incidents = parseIncidents(root);
  const coldStart = isColdStart(decisions, lessons, incidents);

  const codeResult = await (deps.fetchCodeFiles ?? fetchCodeFiles)(root, params, deps);
  const model = buildGraphModel({
    project,
    date,
    codeFiles: codeResult.files,
    codeDegraded: codeResult.degraded,
    codeDegradeReason: codeResult.reason,
    decisions,
    incidents,
    lessons,
    tasks,
    coldStart,
    params,
  });

  const layoutNodes = forceLayout(model.nodes, model.edges, model.iterations);
  const html = renderMapHtml(model, layoutNodes);

  const outPath = getMapPath(root, date);
  const outDir = join(root, 'docs', '.framework');
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  writeFileSync(outPath, html, 'utf8');

  if (open && !jsonMode) {
    try {
      await (deps.openMapHtml ?? openMapHtml)(outPath);
    } catch {
      // no bloquear si el navegador no abre
    }
  }

  const humanLines = [
    `Mapa generado: ${outPath}`,
    `  Código: ${model.counts.codigo} archivos${model.codeDegraded ? ' (degradado — sin MCP)' : ''}`,
    `  Conocimiento: ${model.counts.decisiones} decisiones, ${model.counts.incidentes} incidentes, ${model.counts.lecciones} lecciones`,
    `  Aristas: ${model.edges.length}`,
  ];

  return {
    exitCode: model.codeDegraded && model.counts.codigo === 0 ? 2 : 0,
    human: humanLines.join('\n'),
    json: {
      path: outPath,
      nodes: model.counts,
      edges: model.edges.length,
      degraded: model.codeDegraded,
      coldStart: model.coldStart,
    },
  };
}
