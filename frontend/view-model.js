// Pure helpers for the Reports view and reader. No DOM access, so they run under node --test.

export const TOPIC_CANON = Object.freeze([
  'tools',
  'computing & ai',
  'physics & energy',
  'economics',
  'psychology',
  'biology',
  'math & logic',
  'industry',
  'history',
]);

export const TOPIC_COLORS = Object.freeze({
  'tools': '#4b6357',
  'computing & ai': '#3b82f6',
  'physics & energy': '#f59e0b',
  'economics': '#10b981',
  'psychology': '#a855f7',
  'biology': '#14b8a6',
  'math & logic': '#818cf8',
  'industry': '#f97316',
  'history': '#f43f5e',
});

const TOPIC_ALIASES = Object.freeze({
  tools: 'tools',
  knowledge: 'tools',
  general: 'tools',
  productivity: 'tools',
  'computing & ai': 'computing & ai',
  computing: 'computing & ai',
  ai: 'computing & ai',
  systems: 'computing & ai',
  software: 'computing & ai',
  tech: 'computing & ai',
  'physics & energy': 'physics & energy',
  physics: 'physics & energy',
  energy: 'physics & energy',
  climate: 'physics & energy',
  economics: 'economics',
  'economics & finance': 'economics',
  finance: 'economics',
  markets: 'economics',
  strategy: 'economics',
  psychology: 'psychology',
  'psychology & behavior': 'psychology',
  behavior: 'psychology',
  cognitive: 'psychology',
  biology: 'biology',
  bio: 'biology',
  health: 'biology',
  medicine: 'biology',
  'math & logic': 'math & logic',
  math: 'math & logic',
  logic: 'math & logic',
  industry: 'industry',
  manufacturing: 'industry',
  'supply chain': 'industry',
  history: 'history',
});

const EVIDENCE_HEADING = /^(sources?|references?|citations?|evidence|bibliography|sources\s*(and|&)\s*evidence)\b/i;

export function normalizeTopic(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return 'tools';
  return TOPIC_ALIASES[key] || (TOPIC_CANON.includes(key) ? key : 'tools');
}

export function topicOf(report) {
  return normalizeTopic(report?.topic || report?.topics?.[0]);
}

export function topicColor(topic) {
  const canonical = normalizeTopic(topic);
  return TOPIC_COLORS[canonical] || '#4b6357';
}

export function topicsOf(reports) {
  const counts = new Map();
  for (const report of reports) {
    if (!report.draft) {
      const t = topicOf(report);
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return TOPIC_CANON
    .filter(name => counts.has(name))
    .map(name => ({ name, count: counts.get(name) }));
}

export function reportScopeKey(reportId) {
  const id = String(reportId || '').trim();
  return id ? `research:report:${id}` : 'research:new';
}

export function optionALabel({ mode = 'auto', node = 'auto' } = {}) {
  const m = mode === 'fast' ? 'Fast' : mode === 'think' ? 'Think' : '';
  const n = node === 'pc' ? 'PC' : node === 'cloud' ? 'Cloud' : '';
  if (m && n) return `${m} · ${n}`;
  return m || n || 'Auto';
}

// Drafts stay out of every view except the draft pill.
export function visibleReports(reports, { status = 'all', topic = 'all', query = '', sort = 'updated' } = {}) {
  const needle = query.trim().toLowerCase();
  const targetTopic = topic === 'all' ? 'all' : normalizeTopic(topic);
  const rows = reports.filter(report => {
    if (status === 'draft' ? !report.draft : report.draft) return false;
    if (status === 'pinned' && !report.pinned) return false;
    if (targetTopic !== 'all' && topicOf(report) !== targetTopic) return false;
    if (!needle) return true;
    return `${report.title}\n${report.body ?? ''}\n${topicOf(report)}`.toLowerCase().includes(needle);
  });
  return rows.sort(sort === 'name'
    ? (a, b) => String(a.title).localeCompare(String(b.title), undefined, { sensitivity: 'base' })
    : (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function stripMarkdown(text) {
  return String(text)
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function summaryOf(report, limit = 170) {
  if (report.status === 'researching') return 'Researching now. The report appears here when it is ready.';
  const paragraphs = String(report.body ?? '').replace(/<svg[\s\S]*?<\/svg>/gi, '').split(/\n\s*\n/);
  const first = paragraphs.map(p => p.trim()).find(p => p && !/^(#|>|\||-{3,}|```)/.test(p)) ?? '';
  const text = stripMarkdown(first.replace(/^[-*]\s+|^\d+\.\s+/gm, ''));
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

export function slugify(text) {
  return stripMarkdown(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'section';
}

// Moves Sources, References or Evidence sections to the end of the reader.
export function splitEvidence(markdown) {
  const lines = String(markdown ?? '').split('\n');
  const body = [];
  const evidence = [];
  let target = body;
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const heading = !inFence && /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading && heading[1].length <= 2) target = EVIDENCE_HEADING.test(stripMarkdown(heading[2])) ? evidence : body;
    if (target === evidence && heading && EVIDENCE_HEADING.test(stripMarkdown(heading[2])) && heading[1].length <= 2) continue;
    target.push(line);
  }
  return { body: body.join('\n').trim(), evidence: evidence.join('\n').trim() };
}

export function sectionsOf(markdown) {
  const seen = new Map();
  const sections = [];
  let inFence = false;
  for (const line of String(markdown ?? '').split('\n')) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const match = !inFence && /^##\s+(.+)$/.exec(line);
    if (!match) continue;
    const title = stripMarkdown(match[1]);
    const base = slugify(title);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    sections.push({ title, id: count ? `${base}-${count + 1}` : base });
  }
  return sections;
}

export function titleOf(report) {
  const heading = /^#\s+(.+)$/m.exec(String(report.body ?? ''));
  return stripMarkdown(heading?.[1] || report.title || 'Untitled report');
}

export function relativeTime(time, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - time) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export const ATTACHMENT_LIMITS = { files: 4, bytes: 200_000, total: 400_000 };

export function checkAttachments(files) {
  if (files.length > ATTACHMENT_LIMITS.files) return `Attach up to ${ATTACHMENT_LIMITS.files} files.`;
  let total = 0;
  for (const file of files) {
    if (file.size > ATTACHMENT_LIMITS.bytes) return `${file.name} is larger than 200 KB.`;
    total += file.size;
  }
  return total > ATTACHMENT_LIMITS.total ? 'Attachments add up to more than 400 KB.' : '';
}
