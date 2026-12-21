// Pure helpers for the Reports view and reader. No DOM access, so they run under node --test.

const PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#14b8a6', '#f97316', '#818cf8', '#f43f5e', '#06b6d4'];
const EVIDENCE_HEADING = /^(sources?|references?|citations?|evidence|bibliography|sources\s*(and|&)\s*evidence)\b/i;

export const TOPIC_CANON = [
  'tools',
  'computing & ai',
  'physics & energy',
  'economics',
  'psychology',
  'biology',
  'math & logic',
  'industry',
  'history',
];

const TOPIC_ALIASES = new Map([
  ['tools', 'tools'],
  ['knowledge', 'tools'],
  ['productivity', 'tools'],
  ['workflow', 'tools'],
  ['general', 'tools'],
  ['computing & ai', 'computing & ai'],
  ['computing', 'computing & ai'],
  ['ai', 'computing & ai'],
  ['systems', 'computing & ai'],
  ['software', 'computing & ai'],
  ['tech', 'computing & ai'],
  ['physics & energy', 'physics & energy'],
  ['physics', 'physics & energy'],
  ['energy', 'physics & energy'],
  ['solar', 'physics & energy'],
  ['climate', 'physics & energy'],
  ['economics', 'economics'],
  ['finance', 'economics'],
  ['markets', 'economics'],
  ['economy', 'economics'],
  ['psychology', 'psychology'],
  ['behavior', 'psychology'],
  ['cognition', 'psychology'],
  ['biology', 'biology'],
  ['health', 'biology'],
  ['medicine', 'biology'],
  ['math & logic', 'math & logic'],
  ['math', 'math & logic'],
  ['logic', 'math & logic'],
  ['statistics', 'math & logic'],
  ['industry', 'industry'],
  ['business', 'industry'],
  ['manufacturing', 'industry'],
  ['history', 'history'],
  ['policy', 'history'],
]);

export function normalizeTopic(raw) {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return 'tools';
  if (TOPIC_ALIASES.has(key)) return TOPIC_ALIASES.get(key);
  if (key.includes('ai') || key.includes('comput') || key.includes('system') || key.includes('code')) return 'computing & ai';
  if (key.includes('energ') || key.includes('physic') || key.includes('solar') || key.includes('grid')) return 'physics & energy';
  if (key.includes('econ') || key.includes('financ') || key.includes('market')) return 'economics';
  if (key.includes('psych') || key.includes('mind') || key.includes('attention')) return 'psychology';
  if (key.includes('bio') || key.includes('health') || key.includes('med')) return 'biology';
  if (key.includes('math') || key.includes('logic') || key.includes('stat')) return 'math & logic';
  if (key.includes('industr') || key.includes('supply') || key.includes('manu')) return 'industry';
  if (key.includes('hist') || key.includes('archive')) return 'history';
  return 'tools';
}

export function reportScopeKey(reportId) {
  return `research:${String(reportId || '').trim()}`;
}

export function extractLeadCharts(markdown) {
  const src = String(markdown ?? '');
  const charts = [];
  const body = src.replace(/<svg[\s\S]*?<\/svg>/gi, match => {
    charts.push(match.trim());
    return '';
  }).replace(/\n{3,}/g, '\n\n').trim();
  return { charts, body };
}

export function topicOf(report) {
  return normalizeTopic(report?.topic || report?.topics?.[0]);
}

export function topicColor(topic) {
  let hash = 0;
  for (const char of String(topic)) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function topicsOf(reports) {
  const counts = new Map();
  for (const report of reports) if (!report.draft) counts.set(topicOf(report), (counts.get(topicOf(report)) ?? 0) + 1);
  return [...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }));
}

// Drafts stay out of every view except the draft pill.
export function visibleReports(reports, { status = 'all', topic = 'all', query = '', sort = 'updated' } = {}) {
  const needle = query.trim().toLowerCase();
  const rows = reports.filter(report => {
    if (status === 'draft' ? !report.draft : report.draft) return false;
    if (status === 'pinned' && !report.pinned) return false;
    if (topic !== 'all' && topicOf(report) !== topic) return false;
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
