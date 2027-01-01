import test from 'node:test';
import assert from 'node:assert/strict';
import {
  renderVisualReport, specFromMarkdown, tableToChart, parseNumeric, renderChart, renderDiagram,
  splitMarkdown, basicMarkdown, nextView, renderViewToggle, escapeHtml, formatNumber, safeUrl, resolveOptions,
} from '../frontend/visual-report.js';
import { mergeReports, verifyLossless, promoteToProject, parseSections } from '../frontend/report-merge.js';
import { deliverPromotion, promotionTarget } from '../server/promote.js';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const spec = {
  title: 'Home battery options',
  subtitle: 'Sample comparison',
  inShort: [{ label: 'Answer', text: 'Pick the **mid-size** pack for most homes.' }],
  kpis: [{ label: 'Payback', value: 6.4, unit: 'years', delta: -1 }, { label: 'Packs compared', value: 3 }],
  sections: [
    { heading: 'Costs', blocks: [{ type: 'markdown', text: 'Costs fell this year.\n\n| Pack | Price (k) |\n|---|---|\n| Small | 120 |\n| Mid | 180 |\n| Large | 240-260 |' }] },
    { heading: 'Flow', blocks: [{ type: 'diagram', diagram: { title: 'Energy flow', nodes: [{ id: 'sun', label: 'Panels' }, { id: 'bat', label: 'Battery' }, { id: 'home', label: 'Home' }], edges: [['sun', 'bat', 'charge'], ['bat', 'home']] } }] },
    { heading: 'Maths', blocks: [{ type: 'math', tex: 'E = P \\times t', display: true }, { type: 'markdown', text: 'Round trip is $\\eta = 0.9$ here.' }] },
    { heading: 'Photo', blocks: [{ type: 'image', src: 'https://example.com/a.png', alt: 'Pack' }, { type: 'image', src: 'javascript:alert(1)', alt: 'bad' }] },
    { heading: 'Trend', blocks: [{ type: 'chart', chart: { kind: 'line', title: 'Price trend', labels: ['2024', '2025', '2026'], series: [{ name: 'Mid', values: [220, 200, 180] }] } }] },
  ],
  sources: [{ title: 'Tariff sheet', url: 'https://example.com/tariff' }, { title: 'Bad link', url: 'http://insecure.example' }],
};

test('visual layout renders cards, KPI tiles, charts, diagrams, math and lazy images', () => {
  const html = renderVisualReport(spec);
  assert.match(html, /data-layout="visual"/);
  assert.match(html, /class="vr-inshort"/);
  assert.match(html, /<strong>mid-size<\/strong>/);
  assert.match(html, /class="vr-kpi-value">6<span/, 'KPI values are whole numbers');
  assert.match(html, /class="vr-kpi-delta">-1</);
  assert.match(html, /<svg class="vr-chart-svg"/);
  assert.match(html, /ranges shown at their low end/);
  assert.match(html, /<details class="vr-data"><summary>Show the data/);
  assert.match(html, /<details class="vr-prose"><summary>Read the full text/, 'prose folds away in visual layout');
  assert.match(html, /class="vr-diagram"/);
  assert.match(html, /marker-end="url\(#vr-arrow\)"/);
  assert.match(html, /class="vr-math vr-math-display" data-tex="E = P \\times t"/);
  assert.match(html, /class="vr-math" data-tex="\\eta = 0.9"/);
  assert.match(html, /loading="lazy" decoding="async"/);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /<polyline/);
  assert.match(html, /href="https:\/\/example.com\/tariff"/);
  assert.doesNotMatch(html, /href="http:\/\/insecure/);
  assert.match(html, /data-action="toggle-report-view" data-view="pdf" aria-pressed="false">PDF view/);
});

test('full layout and pdf view are developer options', () => {
  const html = renderVisualReport(spec, { layout: 'full', view: 'pdf', lazy: false });
  assert.match(html, /data-layout="full" data-view="pdf"/);
  assert.match(html, /<div class="vr-prose">/);
  assert.doesNotMatch(html, /loading="lazy"/);
  assert.match(html, /aria-pressed="true">Report view/);
  const custom = renderVisualReport(spec, { math: (tex, display) => `<m d="${display}">${tex}</m>`, markdown: () => '<p>custom</p>', autoChartTables: false });
  assert.match(custom, /<m d="true">E = P \\times t<\/m>/);
  assert.match(custom, /<p>custom<\/p>/);
  assert.match(custom, /<table class="vr-table">/);
  assert.doesNotMatch(custom, /vr-chart-svg[^]*Price \(k\)/);
  assert.equal(resolveOptions({ layout: 'weird', maxBars: 1 }).layout, 'visual');
  assert.equal(resolveOptions({ maxBars: 1 }).maxBars, 12);
});

test('view toggle flips between report and pdf in one tap', () => {
  assert.equal(nextView('report'), 'pdf');
  assert.equal(nextView('pdf'), 'report');
  assert.match(renderViewToggle('pdf'), /data-view="report"/);
});

test('numbers parse with units, ranges chart at their low end and render whole', () => {
  assert.deepEqual(parseNumeric('1,200'), { value: 1200, isRange: false, percent: false });
  assert.equal(parseNumeric('12k').value, 12000);
  assert.deepEqual(parseNumeric('40-60%'), { value: 40, isRange: true, percent: true });
  assert.equal(parseNumeric('₹450').value, 450);
  assert.equal(parseNumeric('n/a'), null);
  assert.equal(formatNumber(1234.6), '1,235');
  const chart = tableToChart({ columns: ['City', 'Share'], rows: [['A', '40%'], ['B', '60%']] });
  assert.equal(chart.percent, true);
  assert.match(renderChart(chart), />60%</);
  assert.equal(tableToChart({ columns: ['Name', 'Note'], rows: [['a', 'x'], ['b', 'y']] }), null, 'text tables stay tables');
  assert.equal(tableToChart({ columns: ['k', 'v'], rows: Array.from({ length: 20 }, (_, i) => [String(i), String(i)]) }, { maxBars: 12 }), null);
});

test('markdown helpers escape input and split tables out', () => {
  const parts = splitMarkdown('Intro\n\n| a | b |\n|---|---|\n| x | 1 |\n| y | 2 |\n\nOutro');
  assert.deepEqual(parts.map(p => p.kind), ['prose', 'table', 'prose']);
  const html = basicMarkdown('# Head\n\n- one <script>\n- two\n\n[ok](https://example.com) [bad](javascript:x)');
  assert.match(html, /<h2>Head<\/h2>/);
  assert.match(html, /<ul><li>one &lt;script&gt;<\/li><li>two<\/li><\/ul>/);
  assert.match(html, /<a href="https:\/\/example.com"/);
  assert.doesNotMatch(html, /javascript/);
  assert.equal(escapeHtml('<"&\'>'), '&lt;&quot;&amp;&#39;&gt;');
  assert.equal(safeUrl('data:text/html,x'), '');
  assert.equal(renderDiagram({}), '');
});

test('specFromMarkdown maps an existing report 1-to-1', () => {
  const md = '# Solar notes\n\nShared power lowers bills.\n\n## In short\n- Savings are real\n- Setup is slow\n\n## Costs\n| Item | Cost |\n|---|---|\n| Panel | 100 |\n| Inverter | 50 |\n\n## Sources & evidence\n- [Tariff](https://example.com/t)\n- Plain note';
  const s = specFromMarkdown(md);
  assert.equal(s.title, 'Solar notes');
  assert.deepEqual(s.inShort.map(c => c.text), ['Savings are real', 'Setup is slow']);
  assert.equal(s.sources[0].url, 'https://example.com/t');
  assert.equal(s.sources[1].title, 'Plain note');
  assert.ok(s.sections.some(x => x.heading === 'Costs'));
  assert.ok(s.sections.some(x => x.blocks[0].text.includes('Shared power')), 'intro text is kept');
  assert.match(renderVisualReport(s), /vr-chart-svg/);
  const bare = specFromMarkdown('# T\n\nOnly intro.');
  assert.equal(bare.inShort[0].text, 'Only intro.');
});

const a = { id: 'a', title: 'Solar A', topic: 'energy', thread: [{ id: 1, at: 2 }], body: '# Solar A\n\nIntro A.\n\n## Costs\nPanels are cheaper.\n\n| Item | Cost |\n|---|---|\n| Panel | 100 |\n| Inverter | 50 |\n\n## Risks\n- Grid rules change\n- Shade\n\n## Sources\n- Tariff sheet' };
const b = { id: 'b', title: 'Solar B', topic: 'systems', thread: [{ id: 2, at: 1 }], body: '# Solar B\n\nIntro B.\n\n## costs\npanels are   cheaper.\n\nInstall takes a week.\n\n| Item | Cost |\n|---|---|\n| Panel | 100 |\n| Battery | 180 |\n\n## Next steps\n- Get three quotes\n- Check roof load\n\n## Sources\n- Tariff sheet\n- Installer survey' };

test('merge keeps every block, folds exact duplicates and merges tables by row', () => {
  const merged = mergeReports([a, b]);
  assert.equal(merged.title, 'Solar A + Solar B');
  assert.deepEqual(merged.mergedFrom, ['a', 'b']);
  assert.deepEqual(merged.topics, ['energy', 'systems']);
  assert.deepEqual(merged.thread.map(t => t.fromReport), ['b', 'a'], 'threads interleave by time with provenance');
  assert.ok(merged.stats.duplicatesFolded >= 3);
  const sections = parseSections(merged.body).sections;
  const costs = sections.find(s => s.heading === 'Costs');
  assert.equal(costs.blocks.filter(x => x.kind === 'text').length, 2, 'duplicate paragraph folded, new one kept');
  const table = costs.blocks.find(x => x.kind === 'table');
  assert.equal(table.rows.length, 3);
  assert.equal(sections[sections.length - 1].heading, 'Sources', 'evidence stays last');
  assert.ok(sections.some(s => s.heading === 'Next steps'));
  assert.deepEqual(verifyLossless([a, b], merged.body), { ok: true, missing: [] });
  assert.equal(verifyLossless([a, b], '# Empty\n').ok, false);
  assert.throws(() => mergeReports([a]), /two reports/);
  assert.equal(mergeReports([a, b], { title: 'Custom' }).title, 'Custom');
});

test('promote turns a report into a build project brief', () => {
  const p = promoteToProject({ ...b, id: 'b' });
  assert.equal(p.name, 'Solar B');
  assert.deepEqual(p.tasks, ['Get three quotes', 'Check roof load']);
  assert.match(p.idea, /Intro B\./);
  assert.match(p.idea, /First steps:\n- Get three quotes/);
  assert.match(p.idea, /Source report: Solar B \(b\)/);
  assert.ok(p.idea.length <= 10000);
  assert.throws(() => promoteToProject({}), /no content/);
});

test('promotion delivery respects config and refuses unsafe targets', async () => {
  const payload = { name: 'X', idea: 'Y' };
  assert.equal((await deliverPromotion(payload, { demo: true })).delivered, 'simulated');
  assert.equal((await deliverPromotion(payload, { env: {} })).delivered, 'none');
  assert.equal(promotionTarget('http://127.0.0.1:3001'), 'http://127.0.0.1:3001/api/projects');
  assert.equal(promotionTarget('https://builder.example.com/base'), 'https://builder.example.com/api/projects');
  assert.throws(() => promotionTarget('http://10.0.0.5:3000'), /https/);
  assert.throws(() => promotionTarget('nope'), /full URL/);
  let sent;
  const fetchImpl = async (url, init) => { sent = { url, body: JSON.parse(init.body) }; return { ok: true, json: async () => ({ id: 'p1' }) }; };
  const result = await deliverPromotion(payload, { env: { BUILD_PIPELINE_URL: 'http://localhost:3001' }, fetchImpl });
  assert.equal(result.delivered, 'build-pipeline');
  assert.deepEqual(sent, { url: 'http://localhost:3001/api/projects', body: { name: 'X', idea: 'Y' } });
  const refused = async () => ({ ok: false, status: 400, json: async () => ({ error: 'Enter a name and idea' }) });
  await assert.rejects(deliverPromotion(payload, { env: { BUILD_PIPELINE_URL: 'http://localhost:3001' }, fetchImpl: refused }), /refused/);
  const dir = mkdtempSync(join(tmpdir(), 'desk-hub-'));
  const hub = await deliverPromotion(payload, { env: { LOCAL_HUB_DIR: dir } });
  assert.equal(hub.delivered, 'local-hub');
  assert.equal(hub.task.target, 'build');
  assert.ok(readdirSync(join(dir, 'tasks')).length === 1);
});

test('inline SVG from existing reports renders safely as a visual', () => {
  const md = 'Intro\n\n<svg viewBox="0 0 10 10"><rect width="5" height="5"/><script>x()</script></svg>\n\nAfter';
  assert.deepEqual(splitMarkdown(md).map(p => p.kind), ['prose', 'svg', 'prose']);
  const html = renderVisualReport({ title: 'T', sections: [{ heading: 'S', blocks: [{ type: 'markdown', text: md }] }] });
  assert.match(html, /<img class="vr-svg-img" alt="Chart" src="data:image\/svg\+xml/);
  assert.doesNotMatch(html, /<script>/);
  const inlined = renderVisualReport({ title: 'T', sections: [{ heading: 'S', blocks: [{ type: 'svg', svg: '<svg><rect/></svg>' }] }] }, { svg: m => m.replace('rect', 'circle') });
  assert.match(inlined, /<svg><circle\/><\/svg>/);
});
