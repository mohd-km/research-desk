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

export async function answerThread({ mode, message, context, report, demo }) {
  const request = mode === 'modify'
    ? 'Revise the Markdown report according to the instruction. Return only the complete revised report. Preserve supported citations and never invent evidence.'
    : 'Answer in one to three short paragraphs. Distinguish evidence from uncertainty and cite existing report sources when helpful.';
  const input = JSON.stringify({ report, conversation: context, request: message });

  if (demo) {
    if (mode === 'modify') return `${report}\n\n## Demo revision\nSimulated change requested: ${message}`;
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
