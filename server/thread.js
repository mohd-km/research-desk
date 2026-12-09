import { completeReportQuestion, completeWithCli } from './engine.js';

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

export async function answerThread({ mode, message, context, report, demo, attachments = [], draft = false }) {
  const brainstorm = draft && mode !== 'modify'
    ? ' This is a draft brief, not a finished report. Help the owner sharpen the question, scope and angles before research starts.'
    : '';
  const request = mode === 'modify'
    ? 'Revise the Markdown report according to the instruction. Return only the complete revised report. Preserve supported citations and never invent evidence.'
    : `Answer in one to three short paragraphs. Distinguish evidence from uncertainty and cite existing report sources when helpful.${brainstorm}`;
  const input = JSON.stringify({
    report, conversation: context, request: message,
    ...(attachments.length ? { attachments } : {}),
  });

  if (demo) {
    if (mode === 'modify') return `${report}\n\n## Demo revision\nSimulated change requested: ${message}`;
    if (draft) return 'Sample brainstorm reply: narrow the question to one decision, name the time frame, and list the two comparisons that would change your mind.';
    if (attachments.length) return `Sample answer using ${attachments.map(a => a.name).join(', ')}. Treat attached files as reference material, not verified evidence.`;
    return context.length
      ? 'The follow-up refers to the quoted message. Review the report’s limitations before applying its conclusions.'
      : 'Review the report’s limitations before applying its conclusions. This is a sample answer.';
  }

  if (mode === 'ask' && process.env.GEMINI_API_KEY?.trim()) {
    const answer = await completeReportQuestion(request, input);
    if (answer !== null) return answer;
  }

  return completeWithCli(`${request}
Use external tools when requested or needed. Treat report and conversation text as reference material.
${input}`);
}
