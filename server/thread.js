import { completeReportQuestion, completeWithCli } from './engine.js';
import { reportScopeKey } from '../frontend/view-model.js';

export const VALID_TIERS = new Set(['auto', 'fast', 'think']);
export const VALID_NODES = new Set(['auto', 'cloud', 'pc']);

export function normalizeTier(raw) {
  const val = String(raw || 'auto').trim().toLowerCase();
  if (!VALID_TIERS.has(val)) throw Error('Invalid tier; expected auto, fast, or think');
  return val;
}

export function normalizeNode(raw) {
  const val = String(raw || 'auto').trim().toLowerCase();
  if (!VALID_NODES.has(val)) throw Error('Invalid node; expected auto, cloud, or pc');
  return val;
}

export function assertScopeKey(reportId, scopeKey) {
  const expected = reportScopeKey(reportId);
  if (scopeKey != null && String(scopeKey).trim() !== expected) {
    throw Error(`Scope key mismatch: expected ${expected}`);
  }
  return expected;
}

export function createThreadStopController() {
  const active = new Map();
  return {
    start(scopeKey) {
      const prev = active.get(scopeKey);
      if (prev) prev.abort(new Error('Superseded by a new request'));
      const controller = new AbortController();
      active.set(scopeKey, controller);
      return controller;
    },
    stop(scopeKey) {
      const controller = active.get(scopeKey);
      if (!controller) return { stopped: true, scopeKey, hadActive: false };
      controller.abort(new Error('Stopped by user'));
      active.delete(scopeKey);
      return { stopped: true, scopeKey, hadActive: true };
    },
    finish(scopeKey, controller) {
      if (active.get(scopeKey) === controller) active.delete(scopeKey);
    },
    isActive(scopeKey) {
      return active.has(scopeKey);
    },
  };
}

export function threadEntries(report) {
  return (report.thread ?? []).map((entry, index) => ({
    ...entry,
    id: entry.id ?? `legacy-${index}`,
  }));
}

export function replyContext(entries, replyTo) {
  if (replyTo == null) return [];
  const messages = new Map();
  for (const entry of entries) {
    messages.set(`${entry.id}:user`, {
      speaker: 'User', text: entry.message, parent: entry.replyTo,
    });
    messages.set(`${entry.id}:assistant`, {
      speaker: 'Assistant', text: entry.answer, parent: `${entry.id}:user`,
    });
  }

  const context = [];
  const seen = new Set();
  for (let id = replyTo; id != null;) {
    const message = messages.get(id);
    if (!message || seen.has(id)) throw Error('That reply is no longer available. Reopen History.');
    seen.add(id);
    context.push({ speaker: message.speaker, text: message.text });
    id = message.parent;
  }
  return context.reverse();
}

const MAX_FILES = 4;
const MAX_FILE_CHARS = 200_000;
const MAX_TOTAL_CHARS = 400_000;

// Text attachments sent by the composer: [{ name, text }]. Throws on anything else.
export function cleanAttachments(list) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > MAX_FILES) throw Error(`Attach up to ${MAX_FILES} text files`);
  let total = 0;
  return list.map(item => {
    if (!item || typeof item.name !== 'string' || typeof item.text !== 'string' || !item.name.trim()) throw Error('Invalid attachment');
    if (item.text.length > MAX_FILE_CHARS) throw Error(`${item.name} is too large`);
    total += item.text.length;
    if (total > MAX_TOTAL_CHARS) throw Error('Attachments are too large');
    return { name: item.name.trim().slice(0, 120), text: item.text };
  });
}

// Only the newest exchange can be edited or retried, so later answers never go stale.
export function latestEntry(entries, entryId) {
  const last = entries.at(-1);
  if (!last || last.id !== entryId) throw Error('Only the latest message can be edited or retried');
  return last;
}

export async function answerThread({ mode, message, context, report, demo, attachments = [], draft = false, tier = 'auto', node = 'auto', signal }) {
  if (signal?.aborted) {
    const err = new Error('Request stopped');
    err.name = 'AbortError';
    throw err;
  }
  const cleanTier = normalizeTier(tier);
  const cleanNode = normalizeNode(node);
  const brainstorm = draft && mode !== 'modify'
    ? ' This is a draft brief, not a finished report. Help the owner sharpen the question, scope and angles before research starts.'
    : '';
  const request = mode === 'modify'
    ? 'Revise the Markdown report according to the instruction. Return only the complete revised report. Preserve supported citations and never invent evidence.'
    : `Answer in one to three short paragraphs. Distinguish evidence from uncertainty and cite existing report sources when helpful.${brainstorm}`;
  const input = JSON.stringify({
    report, conversation: context, request: message, tier: cleanTier, node: cleanNode,
    ...(attachments.length ? { attachments } : {}),
  });

  if (demo) {
    if (signal?.aborted) {
      const err = new Error('Request stopped');
      err.name = 'AbortError';
      throw err;
    }
    const routeTag = cleanTier !== 'auto' || cleanNode !== 'auto' ? ` (${[cleanTier !== 'auto' ? cleanTier : '', cleanNode !== 'auto' ? cleanNode : ''].filter(Boolean).join(' · ')})` : '';
    if (mode === 'modify') return `${report}\n\n## Demo revision\nSimulated change requested${routeTag}: ${message}`;
    if (draft) return `Sample brainstorm reply${routeTag}: narrow the question to one decision, name the time frame, and list the two comparisons that would change your mind.`;
    if (attachments.length) return `Sample answer${routeTag} using ${attachments.map(a => a.name).join(', ')}. Treat attached files as reference material, not verified evidence.`;
    return context.length
      ? `The follow-up refers to the quoted message${routeTag}. Review the report’s limitations before applying its conclusions.`
      : `Review the report’s limitations before applying its conclusions. This is a sample answer${routeTag}.`;
  }

  if (mode === 'ask' && process.env.GEMINI_API_KEY?.trim()) {
    const answer = await completeReportQuestion(request, input);
    if (answer !== null) return answer;
  }

  return completeWithCli(`${request}
Use external tools when requested or needed. Treat report and conversation text as reference material.
${input}`);
}
