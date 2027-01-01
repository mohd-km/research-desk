// Visual Report Spec renderer. Isomorphic: no DOM or Node APIs at import time,
// so it runs in the browser, in Node tests and in a server-side PDF pipeline.
//
// A spec is plain JSON:
// {
//   title, subtitle, date,
//   inShort: [{ label, text }],                       executive 'In short' cards
//   kpis:    [{ label, value, unit, delta, note }],   KPI tiles
//   sections: [{ id, heading, blocks: [
//     { type: 'markdown', text }                      prose; tables inside are auto-charted
//     { type: 'chart', chart: { kind: 'bar'|'line', title, labels, series: [{ name, values }], note } }
//     { type: 'table', columns, rows, title }         auto-charted when it has numbers
//     { type: 'diagram', diagram: { nodes: [{ id, label }], edges: [[from, to, label]] } }
//     { type: 'math', tex, display }
//     { type: 'image', src, alt, width, height }
//   ]}],
//   sources: [{ title, url }]
// }
//
// Options (all optional):
//   layout:   'visual' (default) shows visuals first and folds prose into 'Read the full text'
//             'full' shows prose inline
//   view:     'report' (default) or 'pdf' (print-ready page flow)
//   markdown: (text) => html     swap in marked + DOMPurify or any renderer you trust
//   math:     (tex, display) => html   swap in KaTeX or MathJax; default leaves
//             escaped \( \) and \[ \] spans for an auto-render script
//   autoChartTables: true         turn numeric markdown tables into charts
//   maxBars:  12                  tables with more rows stay as tables
//   lazy:     true                images load lazily and decode off the main thread
//   svg:      (markup) => html    inline SVG sanitiser; default embeds SVG as a safe <img>
//   palette:  [...]               chart colours
export const DEFAULT_PALETTE = Object.freeze(['#1e40af', '#0f766e', '#b45309', '#7c3aed', '#be123c', '#475569']);
export const VIEWS = Object.freeze(['report', 'pdf']);
export const LAYOUTS = Object.freeze(['visual', 'full']);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ESC[ch]);

export function formatNumber(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value ?? '');
  return Math.round(value).toLocaleString('en-IN');
}

// Parses a table cell into a number. Ranges chart at their low end.
export function parseNumeric(cell) {
  const raw = String(cell ?? '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/[,\s]/g, '').replace(/^[~≈]/, '').replace(/^[₹$€£]/, '');
  const range = /^(-?\d+(?:\.\d+)?)([kmb%]?)(?:-|–|to)(-?\d+(?:\.\d+)?)([kmb%]?)$/i.exec(cleaned);
  const single = /^(-?\d+(?:\.\d+)?)([kmb%]?)$/i.exec(cleaned);
  const match = range || single;
  if (!match) return null;
  const scale = { k: 1e3, m: 1e6, b: 1e9 }[(match[2] || '').toLowerCase()] || 1;
  return { value: Number(match[1]) * scale, isRange: Boolean(range), percent: (match[2] || range?.[4]) === '%' };
}

export function safeUrl(url) {
  const value = String(url ?? '').trim();
  return /^https:\/\//i.test(value) || /^(\.{0,2}\/|#)/.test(value) ? value : '';
}

// ---------- markdown ----------

export function parseMarkdownTable(lines) {
  if (lines.length < 2 || !/^\s*\|?\s*:?-{3,}/.test(lines[1])) return null;
  const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
  const columns = cells(lines[0]);
  const rows = lines.slice(2).map(cells).filter(r => r.some(Boolean));
  return { columns, rows };
}

function inline(text, opts) {
  let out = escapeHtml(text);
  out = out.replace(/\$\$([^$]+)\$\$/g, (_, tex) => opts.math(unescape(tex), true))
    .replace(/(^|[^\\$])\$([^$\n]+?)\$/g, (_, pre, tex) => pre + opts.math(unescape(tex), false))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|\W)\*([^*]+)\*(?=\W|$)/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, href) => {
      const url = safeUrl(href.replace(/&amp;/g, '&'));
      return url ? `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${label}</a>` : label;
    });
  return out;
}
const unescape = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export function defaultMath(tex, display) {
  const t = escapeHtml(tex.trim());
  return display
    ? `<div class="vr-math vr-math-display" data-tex="${t}">\\[${t}\\]</div>`
    : `<span class="vr-math" data-tex="${t}">\\(${t}\\)</span>`;
}

// Splits markdown into prose chunks and tables, so tables can be charted.
export function splitMarkdown(text) {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
  const parts = [];
  let prose = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*<svg[\s>]/i.test(lines[i])) {
      const svg = [lines[i]];
      while (!/<\/svg>/i.test(svg[svg.length - 1]) && i + 1 < lines.length) svg.push(lines[++i]);
      if (prose.length) parts.push({ kind: 'prose', text: prose.join('\n') });
      prose = [];
      parts.push({ kind: 'svg', svg: svg.join('\n') });
      continue;
    }
    if (/^\s*\|/.test(lines[i]) && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const block = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) block.push(lines[i++]);
      i--;
      if (prose.length) parts.push({ kind: 'prose', text: prose.join('\n') });
      prose = [];
      parts.push({ kind: 'table', table: parseMarkdownTable(block) });
    } else prose.push(lines[i]);
  }
  if (prose.join('').trim()) parts.push({ kind: 'prose', text: prose.join('\n') });
  return parts;
}

export function basicMarkdown(text, opts = {}) {
  const o = { math: opts.math || defaultMath };
  const out = [];
  let list = null;
  const flush = () => { if (list) { out.push(`<${list.tag}>${list.items.map(i => `<li>${i}</li>`).join('')}</${list.tag}>`); list = null; } };
  const blocks = String(text ?? '').replace(/\r\n/g, '\n');
  const displayMath = blocks.split(/\n?\$\$\n([\s\S]+?)\n\$\$\n?/);
  displayMath.forEach((chunk, index) => {
    if (index % 2) { flush(); out.push(o.math(chunk, true)); return; }
    let para = [];
    const endPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '), o)}</p>`); para = []; } };
    for (const line of chunk.split('\n')) {
      const heading = /^(#{1,6})\s+(.*)$/.exec(line);
      const item = /^\s*(?:([-*])|(\d+)[.)])\s+(.*)$/.exec(line);
      if (!line.trim()) { endPara(); flush(); continue; }
      if (heading) { endPara(); flush(); const level = Math.min(6, heading[1].length + 1); out.push(`<h${level}>${inline(heading[2], o)}</h${level}>`); continue; }
      if (item) {
        endPara();
        const tag = item[1] ? 'ul' : 'ol';
        if (!list || list.tag !== tag) { flush(); list = { tag, items: [] }; }
        list.items.push(inline(item[3], o));
        continue;
      }
      if (/^>\s?/.test(line)) { endPara(); flush(); out.push(`<blockquote>${inline(line.replace(/^>\s?/, ''), o)}</blockquote>`); continue; }
      flush();
      para.push(line.trim());
    }
    endPara();
    flush();
  });
  return out.join('\n');
}

// ---------- charts ----------

// Picks a label column and numeric columns. Returns null when a table should stay a table.
export function tableToChart(table, { maxBars = 12, title = '' } = {}) {
  if (!table?.columns?.length || !table.rows?.length) return null;
  if (table.rows.length < 2 || table.rows.length > maxBars) return null;
  const numericCols = table.columns.map((_, c) => table.rows.every(r => parseNumeric(r[c]) !== null)).map((ok, c) => (ok && c > 0 ? c : -1)).filter(c => c >= 0);
  if (!numericCols.length) return null;
  const parsed = numericCols.map(c => table.rows.map(r => parseNumeric(r[c])));
  const hasRange = parsed.some(col => col.some(p => p.isRange));
  const baseTitle = title || `${table.columns[numericCols[0]]} by ${table.columns[0]}`.trim();
  return {
    kind: 'bar',
    title: hasRange ? `${baseTitle} (ranges shown at their low end)` : baseTitle,
    labels: table.rows.map(r => r[0]),
    series: numericCols.map((c, i) => ({ name: table.columns[c], values: parsed[i].map(p => p.value) })),
    percent: parsed.every(col => col.every(p => p.percent)),
  };
}

export function renderChart(chart, opts = {}) {
  const palette = opts.palette || DEFAULT_PALETTE;
  const labels = (chart?.labels || []).map(String);
  const series = (chart?.series || []).filter(s => Array.isArray(s.values));
  if (!labels.length || !series.length) return '';
  const title = escapeHtml(chart.title || '');
  const suffix = chart.percent ? '%' : '';
  const all = series.flatMap(s => s.values.filter(Number.isFinite));
  const max = Math.max(0, ...all), min = Math.min(0, ...all);
  const span = max - min || 1;
  const legend = series.length > 1
    ? `<div class="vr-legend">${series.map((s, i) => `<span><i style="background:${palette[i % palette.length]}"></i>${escapeHtml(s.name)}</span>`).join('')}</div>` : '';
  let svg;
  if (chart.kind === 'line') {
    const w = 640, h = 240, pad = 36;
    const x = i => pad + (labels.length === 1 ? 0 : (i * (w - pad * 2)) / (labels.length - 1));
    const y = v => h - pad - ((v - min) / span) * (h - pad * 2);
    const paths = series.map((s, si) => {
      const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      const dots = s.values.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3"><title>${escapeHtml(labels[i])}: ${formatNumber(v)}${suffix}</title></circle>`).join('');
      return `<g fill="${palette[si % palette.length]}"><polyline points="${pts}" fill="none" stroke="${palette[si % palette.length]}" stroke-width="2"/>${dots}</g>`;
    }).join('');
    const ticks = labels.map((l, i) => `<text x="${x(i).toFixed(1)}" y="${h - 12}" text-anchor="middle">${escapeHtml(l)}</text>`).join('');
    svg = `<svg class="vr-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}"><line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="#cbd5e1"/>${paths}${ticks}</svg>`;
  } else {
    const rowH = 22 * series.length + 10, labelW = 160, w = 640, barW = w - labelW - 70;
    const h = labels.length * rowH + 10;
    const rows = labels.map((label, i) => {
      const bars = series.map((s, si) => {
        const v = Number.isFinite(s.values[i]) ? s.values[i] : 0;
        const len = Math.max(1, (Math.abs(v) / (Math.max(Math.abs(max), Math.abs(min)) || 1)) * barW);
        const yy = i * rowH + 6 + si * 22;
        return `<rect x="${labelW}" y="${yy}" width="${len.toFixed(1)}" height="18" rx="3" fill="${palette[si % palette.length]}"><title>${escapeHtml(s.name)}: ${formatNumber(v)}${suffix}</title></rect><text x="${(labelW + len + 6).toFixed(1)}" y="${yy + 13}">${formatNumber(v)}${suffix}</text>`;
      }).join('');
      return `<text x="${labelW - 8}" y="${i * rowH + 6 + (rowH - 10) / 2 + 4}" text-anchor="end">${escapeHtml(label.length > 24 ? label.slice(0, 23) + '…' : label)}</text>${bars}`;
    }).join('');
    svg = `<svg class="vr-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}">${rows}</svg>`;
  }
  const note = chart.note ? `<figcaption class="vr-note">${escapeHtml(chart.note)}</figcaption>` : '';
  return `<figure class="vr-chart">${title ? `<div class="vr-chart-title">${title}</div>` : ''}${legend}${svg}${note}</figure>`;
}

export function renderDiagram(diagram = {}) {
  const nodes = (diagram.nodes || []).slice(0, 12);
  if (!nodes.length) return '';
  const boxW = 130, boxH = 44, gap = 46, w = nodes.length * (boxW + gap) - gap + 20, h = boxH + 50;
  const xOf = new Map(nodes.map((n, i) => [String(n.id), 10 + i * (boxW + gap)]));
  const boxes = nodes.map(n => `<g><rect x="${xOf.get(String(n.id))}" y="10" width="${boxW}" height="${boxH}" rx="8" fill="#f8fafc" stroke="#1e40af"/><text x="${xOf.get(String(n.id)) + boxW / 2}" y="${10 + boxH / 2 + 4}" text-anchor="middle">${escapeHtml(String(n.label ?? n.id).slice(0, 18))}</text></g>`).join('');
  const arrows = (diagram.edges || []).map(([from, to, label]) => {
    const a = xOf.get(String(from)), b = xOf.get(String(to));
    if (a === undefined || b === undefined) return '';
    const forward = b > a;
    const x1 = forward ? a + boxW : a, x2 = forward ? b : b + boxW, y = 10 + boxH / 2;
    const text = label ? `<text x="${(x1 + x2) / 2}" y="${y - 8}" text-anchor="middle" class="vr-edge-label">${escapeHtml(label)}</text>` : '';
    return `<line x1="${x1}" y1="${y}" x2="${x2 + (forward ? -4 : 4)}" y2="${y}" stroke="#475569" marker-end="url(#vr-arrow)"/>${text}`;
  }).join('');
  return `<figure class="vr-diagram"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(diagram.title || 'Diagram')}"><defs><marker id="vr-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L10,5L0,10z" fill="#475569"/></marker></defs>${arrows}${boxes}</svg>${diagram.title ? `<figcaption class="vr-note">${escapeHtml(diagram.title)}</figcaption>` : ''}</figure>`;
}

// Inline SVG from existing reports. Default: an <img> data URL, which browsers
// never run scripts from. Pass options.svg (for example DOMPurify) to inline it.
export function renderSvg(markup, o = {}) {
  const svg = String(markup ?? '').trim();
  if (!/^<svg[\s>]/i.test(svg)) return '';
  if (typeof o.svg === 'function') return `<figure class="vr-chart">${o.svg(svg)}</figure>`;
  const withNs = /xmlns=/.test(svg) ? svg : svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  const lazy = o.lazy === false ? '' : ' loading="lazy" decoding="async"';
  return `<figure class="vr-chart"><img class="vr-svg-img" alt="Chart" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNs)}"${lazy}></figure>`;
}

export function renderTable(table) {
  const head = table.columns.map(c => `<th>${escapeHtml(c)}</th>`).join('');
  const body = table.rows.map(r => `<tr>${table.columns.map((_, i) => `<td>${escapeHtml(r[i] ?? '')}</td>`).join('')}</tr>`).join('');
  return `<div class="vr-table-wrap"><table class="vr-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// ---------- assembly ----------

export function resolveOptions(options = {}) {
  return {
    layout: LAYOUTS.includes(options.layout) ? options.layout : 'visual',
    view: VIEWS.includes(options.view) ? options.view : 'report',
    math: typeof options.math === 'function' ? options.math : defaultMath,
    markdown: typeof options.markdown === 'function' ? options.markdown : null,
    autoChartTables: options.autoChartTables !== false,
    maxBars: Number.isInteger(options.maxBars) && options.maxBars > 1 ? options.maxBars : 12,
    lazy: options.lazy !== false,
    svg: typeof options.svg === 'function' ? options.svg : null,
    palette: Array.isArray(options.palette) && options.palette.length ? options.palette : DEFAULT_PALETTE,
  };
}

function renderTableBlock(table, o, title) {
  const chart = o.autoChartTables ? tableToChart(table, { maxBars: o.maxBars, title }) : null;
  if (!chart) return renderTable(table);
  return `${renderChart(chart, o)}<details class="vr-data"><summary>Show the data</summary>${renderTable(table)}</details>`;
}

export function renderBlock(block, o) {
  switch (block?.type) {
    case 'markdown': {
      const visuals = [], prose = [];
      for (const part of splitMarkdown(block.text)) {
        if (part.kind === 'table' && part.table) visuals.push(renderTableBlock(part.table, o));
        else if (part.kind === 'svg') visuals.push(renderSvg(part.svg, o));
        else if (part.text.trim()) prose.push(o.markdown ? o.markdown(part.text) : basicMarkdown(part.text, o));
      }
      return { visual: visuals.join(''), prose: prose.join('') };
    }
    case 'svg': return { visual: renderSvg(block.svg, o), prose: '' };
    case 'chart': return { visual: renderChart(block.chart, o), prose: '' };
    case 'table': return { visual: renderTableBlock({ columns: block.columns || [], rows: block.rows || [] }, o, block.title), prose: '' };
    case 'diagram': return { visual: renderDiagram(block.diagram), prose: '' };
    case 'math': return { visual: o.math(String(block.tex ?? ''), block.display !== false), prose: '' };
    case 'image': {
      const src = safeUrl(block.src);
      if (!src) return { visual: '', prose: '' };
      const size = `${block.width ? ` width="${Number(block.width) | 0}"` : ''}${block.height ? ` height="${Number(block.height) | 0}"` : ''}`;
      const lazy = o.lazy ? ' loading="lazy" decoding="async"' : '';
      return { visual: `<figure class="vr-image"><img src="${escapeHtml(src)}" alt="${escapeHtml(block.alt || '')}"${size}${lazy}>${block.caption ? `<figcaption class="vr-note">${escapeHtml(block.caption)}</figcaption>` : ''}</figure>`, prose: '' };
    }
    default: return { visual: '', prose: '' };
  }
}

export function renderViewToggle(view = 'report') {
  const next = nextView(view);
  const label = next === 'pdf' ? 'PDF view' : 'Report view';
  return `<button type="button" class="vr-view-toggle" data-action="toggle-report-view" data-view="${next}" aria-pressed="${view === 'pdf'}">${label}</button>`;
}

export const nextView = view => (view === 'pdf' ? 'report' : 'pdf');

export function renderVisualReport(spec = {}, options = {}) {
  const o = resolveOptions(options);
  const cards = (spec.inShort || []).filter(c => c?.text).map(c =>
    `<div class="vr-card">${c.label ? `<div class="vr-card-label">${escapeHtml(c.label)}</div>` : ''}<p>${inline(c.text, o)}</p></div>`).join('');
  const kpis = (spec.kpis || []).filter(k => k?.label).map(k => {
    const value = typeof k.value === 'number' ? formatNumber(k.value) : escapeHtml(k.value ?? '');
    const delta = k.delta !== undefined && k.delta !== '' ? `<div class="vr-kpi-delta">${escapeHtml(typeof k.delta === 'number' ? (k.delta > 0 ? '+' : '') + formatNumber(k.delta) : k.delta)}</div>` : '';
    return `<div class="vr-kpi"><div class="vr-kpi-value">${value}${k.unit ? `<span class="vr-kpi-unit">${escapeHtml(k.unit)}</span>` : ''}</div><div class="vr-kpi-label">${escapeHtml(k.label)}</div>${delta}${k.note ? `<div class="vr-note">${escapeHtml(k.note)}</div>` : ''}</div>`;
  }).join('');
  const sections = (spec.sections || []).map((section, index) => {
    const parts = (section.blocks || []).map(b => renderBlock(b, o));
    const visual = parts.map(p => p.visual).join('');
    const prose = parts.map(p => p.prose).join('');
    if (!visual && !prose) return '';
    const id = escapeHtml(section.id || `section-${index + 1}`);
    const proseHtml = !prose ? '' : o.layout === 'full' ? `<div class="vr-prose">${prose}</div>`
      : `<details class="vr-prose"><summary>Read the full text</summary>${prose}</details>`;
    return `<section class="vr-section" id="${id}">${section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : ''}${visual}${proseHtml}</section>`;
  }).join('');
  const sources = (spec.sources || []).filter(s => s?.title || s?.url).map(s => {
    const url = safeUrl(s.url);
    return `<li>${url ? `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(s.title || url)}</a>` : escapeHtml(s.title)}</li>`;
  }).join('');
  return `<article class="vr-report" data-layout="${o.layout}" data-view="${o.view}">
<header class="vr-head"><div><h1>${escapeHtml(spec.title || 'Untitled report')}</h1>${spec.subtitle ? `<p class="vr-sub">${escapeHtml(spec.subtitle)}</p>` : ''}${spec.date ? `<p class="vr-date">${escapeHtml(spec.date)}</p>` : ''}</div>${renderViewToggle(o.view)}</header>
${cards ? `<section class="vr-inshort" aria-label="In short"><h2>In short</h2><div class="vr-cards">${cards}</div></section>` : ''}
${kpis ? `<section class="vr-kpis" aria-label="Key figures">${kpis}</section>` : ''}
${sections}
${sources ? `<section class="vr-sources"><h2>Sources</h2><ol>${sources}</ol></section>` : ''}
</article>`;
}

// Builds a spec from an existing markdown report, so old reports render 1-to-1.
const SUMMARY = /^(in short|summary|executive summary|tl;?dr|key takeaways)$/i;
const SOURCES = /^(sources?|references|evidence|sources\s*(?:&|and)\s*evidence)$/i;

export function specFromMarkdown(markdown = '', { title } = {}) {
  const text = String(markdown).replace(/\r\n/g, '\n');
  const h1 = /^#\s+(.+)$/m.exec(text);
  const chunks = text.replace(/^#\s+.+$/m, '').split(/^##\s+/m);
  const intro = chunks.shift().trim();
  const spec = { title: title || h1?.[1]?.trim() || 'Untitled report', inShort: [], kpis: [], sections: [], sources: [] };
  const bulletText = body => body.split('\n').map(l => /^\s*[-*]\s+(.*)$/.exec(l)?.[1]).filter(Boolean);
  for (const chunk of chunks) {
    const [headingLine, ...rest] = chunk.split('\n');
    const heading = headingLine.trim(), body = rest.join('\n').trim();
    if (SUMMARY.test(heading)) {
      const bullets = bulletText(body);
      spec.inShort.push(...(bullets.length ? bullets : [body]).filter(Boolean).map(t => ({ text: t })));
    } else if (SOURCES.test(heading)) {
      for (const line of bulletText(body)) {
        const link = /\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/.exec(line);
        const bare = /(https:\/\/\S+)/.exec(line);
        spec.sources.push(link ? { title: link[1], url: link[2] } : { title: line.replace(bare?.[1] || '', '').trim() || bare?.[1] || line, url: bare?.[1] || '' });
      }
    } else {
      spec.sections.push({ heading, blocks: [{ type: 'markdown', text: body }] });
    }
  }
  if (!spec.inShort.length && intro) {
    const first = intro.split(/\n\s*\n/).map(p => p.trim()).find(p => p && !p.startsWith('<') && !p.startsWith('|'));
    if (first) spec.inShort.push({ text: first.replace(/^>\s?/, '') });
  }
  if (intro && spec.inShort[0]?.text !== intro.replace(/^>\s?/, '')) {
    const remaining = intro.split(/\n\s*\n/).filter(p => p.trim() && p.trim().replace(/^>\s?/, '') !== spec.inShort[0]?.text).join('\n\n');
    if (remaining.trim()) spec.sections.unshift({ heading: '', blocks: [{ type: 'markdown', text: remaining }] });
  }
  return spec;
}

export const VISUAL_REPORT_CSS = `
.vr-report{max-width:920px;margin:0 auto;font:16px/1.55 system-ui,sans-serif;color:#0f172a}
.vr-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}
.vr-view-toggle{border:1px solid #cbd5e1;border-radius:999px;padding:6px 14px;background:#fff;cursor:pointer;white-space:nowrap;flex:none}
.vr-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.vr-card,.vr-kpi{border:1px solid #e2e8f0;border-radius:12px;padding:14px;background:#fff}
.vr-card-label,.vr-kpi-label{font-size:13px;color:#475569}
.vr-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:16px 0}
.vr-kpi-value{font-size:28px;font-weight:650}.vr-kpi-unit{font-size:14px;margin-left:4px;color:#475569}
.vr-chart,.vr-diagram,.vr-image{margin:16px 0}.vr-chart-svg,.vr-diagram svg{width:100%;height:auto;font-size:12px}
.vr-chart-title{font-weight:600;margin-bottom:6px}.vr-note{font-size:13px;color:#64748b}
.vr-legend{display:flex;gap:12px;font-size:13px}.vr-legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px}
.vr-table{border-collapse:collapse;width:100%}.vr-table th,.vr-table td{border-bottom:1px solid #e2e8f0;padding:6px 8px;text-align:left}
.vr-image img{max-width:100%;height:auto}.vr-math-display{margin:12px 0;overflow-x:auto}
.vr-report[data-view="pdf"]{max-width:794px;background:#fff;padding:48px;box-shadow:0 1px 8px rgba(15,23,42,.12)}
.vr-report[data-view="pdf"] details{display:block}.vr-report[data-view="pdf"] details>*{display:block}
.vr-report[data-view="pdf"] .vr-section{break-inside:avoid-page}
@media print{.vr-view-toggle{display:none}.vr-report{box-shadow:none;padding:0}.vr-section,.vr-chart,.vr-kpi{break-inside:avoid}}
`;

// Browser helper: renders into a container and wires the 1-tap view toggle.
export function mountVisualReport(container, spec, options = {}) {
  let view = VIEWS.includes(options.view) ? options.view : 'report';
  const draw = () => {
    container.innerHTML = renderVisualReport(spec, { ...options, view });
    if (view === 'pdf') container.querySelectorAll('details').forEach(d => { d.open = true; });
    options.onRender?.(container, view);
  };
  const onClick = event => {
    if (!event.target.closest?.('[data-action="toggle-report-view"]')) return;
    view = nextView(view);
    draw();
    options.onViewChange?.(view);
  };
  container.addEventListener('click', onClick);
  draw();
  return { get view() { return view; }, setView(next) { if (VIEWS.includes(next)) { view = next; draw(); } }, destroy() { container.removeEventListener('click', onClick); } };
}
