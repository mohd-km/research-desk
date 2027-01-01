// Lossless report merging and promote-to-project. Isomorphic, no dependencies.
//
// mergeReports(reports) combines overlapping markdown reports into one.
// Guarantee: every non-empty block (paragraph, list item, table row, figure)
// from every input appears in the output. Only exact duplicates, compared after
// whitespace and case normalisation, are folded together. Sections with the
// same heading merge; new sections append in first-seen order. Markdown tables
// with the same header merge row by row.
const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const headingKey = h => norm(h).replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ');

// Splits a section body into atomic blocks.
export function splitBlocks(body = '') {
  const lines = String(body).replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let para = [];
  const endPara = () => { if (para.length) { blocks.push({ kind: 'text', text: para.join('\n') }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*\|/.test(line) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] || '')) {
      endPara();
      const header = line, divider = lines[i + 1], rows = [];
      i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      i--;
      blocks.push({ kind: 'table', header, divider, rows });
    } else if (/^\s*<svg[\s>]/i.test(line)) {
      endPara();
      const svg = [line];
      while (!/<\/svg>/i.test(svg[svg.length - 1]) && i + 1 < lines.length) svg.push(lines[++i]);
      blocks.push({ kind: 'text', text: svg.join('\n') });
    } else if (/^\s*(?:[-*]|\d+[.)])\s+/.test(line)) {
      endPara();
      blocks.push({ kind: 'item', text: line.trim() });
    } else if (!line.trim()) endPara();
    else para.push(line);
  }
  endPara();
  return blocks;
}

export function parseSections(markdown = '') {
  const text = String(markdown).replace(/\r\n/g, '\n');
  const title = /^#\s+(.+)$/m.exec(text)?.[1]?.trim() || '';
  const parts = text.replace(/^#\s+.+$/m, '').split(/^##\s+/m);
  const intro = parts.shift();
  const sections = [{ heading: '', blocks: splitBlocks(intro) }];
  for (const part of parts) {
    const [headingLine, ...rest] = part.split('\n');
    sections.push({ heading: headingLine.trim(), blocks: splitBlocks(rest.join('\n')) });
  }
  return { title, sections };
}

function mergeBlocks(target, incoming, stats) {
  for (const block of incoming) {
    if (block.kind === 'table') {
      const existing = target.find(b => b.kind === 'table' && norm(b.header) === norm(block.header));
      if (existing) {
        for (const row of block.rows) {
          if (existing.rows.some(r => norm(r) === norm(row))) stats.duplicatesFolded++;
          else existing.rows.push(row);
        }
        continue;
      }
      target.push({ ...block, rows: [...block.rows] });
      continue;
    }
    if (target.some(b => b.kind === block.kind && norm(b.text) === norm(block.text))) { stats.duplicatesFolded++; continue; }
    target.push({ ...block });
  }
}

function blocksToMarkdown(blocks) {
  const out = [];
  let prevItem = false;
  for (const b of blocks) {
    const text = b.kind === 'table' ? [b.header, b.divider, ...b.rows].join('\n') : b.text;
    if (out.length) out.push(b.kind === 'item' && prevItem ? '\n' : '\n\n');
    out.push(text);
    prevItem = b.kind === 'item';
  }
  return out.join('');
}

export function mergeReports(reports = [], { title } = {}) {
  if (!Array.isArray(reports) || reports.length < 2) throw new Error('Choose at least two reports to merge');
  const stats = { inputs: reports.length, sections: 0, duplicatesFolded: 0 };
  const merged = [];
  const titles = [];
  for (const report of reports) {
    const parsed = parseSections(report.body || '');
    titles.push(report.title || parsed.title);
    for (const section of parsed.sections) {
      const key = headingKey(section.heading);
      let slot = merged.find(s => headingKey(s.heading) === key);
      if (!slot) { slot = { heading: section.heading, blocks: [] }; merged.push(slot); }
      mergeBlocks(slot.blocks, section.blocks, stats);
    }
  }
  // Keep evidence sections last, as the reader expects.
  const isEvidence = h => /^(sources?|references|evidence|sources\s*(?:&|and)\s*evidence)$/i.test(norm(h));
  merged.sort((a, b) => Number(isEvidence(a.heading)) - Number(isEvidence(b.heading)));
  const finalTitle = (title || titles.filter(Boolean).join(' + ')).slice(0, 90) || 'Merged report';
  const body = [`# ${finalTitle}`, ...merged.filter(s => s.blocks.length || s.heading).map(s => {
    const content = blocksToMarkdown(s.blocks);
    return s.heading ? `## ${s.heading}\n\n${content}`.trimEnd() : content;
  }).filter(Boolean)].join('\n\n') + '\n';
  stats.sections = merged.filter(s => s.heading).length;
  const topics = [...new Set(reports.flatMap(r => [r.topic, ...(r.topics || [])]).filter(Boolean))];
  const thread = reports.flatMap(r => (r.thread || []).map(entry => ({ ...entry, fromReport: r.id })))
    .sort((a, b) => (a.at || a.createdAt || 0) - (b.at || b.createdAt || 0));
  return { title: finalTitle, body, topic: topics[0] || '', topics, thread, mergedFrom: reports.map(r => r.id).filter(Boolean), stats };
}

// Every normalised block of every input must exist in the merged body.
export function verifyLossless(reports, mergedBody) {
  const out = parseSections(mergedBody).sections.flatMap(s => s.blocks);
  const present = new Set(out.flatMap(b => (b.kind === 'table' ? [norm(b.header), ...b.rows.map(norm)] : [norm(b.text)])));
  const missing = [];
  for (const r of reports) {
    for (const s of parseSections(r.body || '').sections) {
      if (s.heading && !parseSections(mergedBody).sections.some(m => headingKey(m.heading) === headingKey(s.heading))) missing.push(`## ${s.heading}`);
      for (const b of s.blocks) {
        const keys = b.kind === 'table' ? [norm(b.header), ...b.rows.map(norm)] : [norm(b.text)];
        for (const k of keys) if (k && !present.has(k)) missing.push(k.slice(0, 80));
      }
    }
  }
  return { ok: missing.length === 0, missing };
}

// ---------- promote to project ----------
const NEXT = /^(next steps?|recommendations?|actions?|action items|what to do next|build plan)$/i;

export function promoteToProject(report, { maxTasks = 10, maxIdea = 10000 } = {}) {
  if (!report?.body) throw new Error('Report has no content to promote');
  const { title, sections } = parseSections(report.body);
  const name = String(report.title || title || 'Research project').trim().slice(0, 120);
  const textOf = blocks => blocks.filter(b => b.kind !== 'table' && !/^\s*</.test(b.text)).map(b => b.text.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').replace(/^>\s?/, '')).join('\n');
  const summary = sections.find(s => /^(in short|summary|executive summary|key takeaways)$/i.test(s.heading.trim())) || sections[0];
  const tasks = sections.filter(s => NEXT.test(s.heading.trim()))
    .flatMap(s => s.blocks.filter(b => b.kind === 'item').map(b => b.text.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').trim()))
    .filter(Boolean).slice(0, maxTasks).map(t => t.slice(0, 200));
  const findings = sections.filter(s => s.heading && s !== summary && !NEXT.test(s.heading.trim()) && !/^(sources?|references|evidence)/i.test(s.heading.trim()))
    .map(s => s.heading).slice(0, 8);
  const idea = [
    textOf(summary?.blocks || []).trim(),
    findings.length ? `Key findings covered: ${findings.join(', ')}.` : '',
    tasks.length ? `First steps:\n${tasks.map(t => `- ${t}`).join('\n')}` : '',
    `Source report: ${name}${report.id ? ` (${report.id})` : ''}.`,
  ].filter(Boolean).join('\n\n').slice(0, maxIdea);
  return { name, idea, tasks, source: { reportId: report.id || null, title: name } };
}
