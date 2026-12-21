import test from 'node:test';
import assert from 'node:assert/strict';
import { completeReportQuestion } from '../server/engine.js';
import { answerThread, assertScopeKey, cleanAttachments, createThreadStopController, latestEntry, normalizeNode, normalizeTier, replyContext, threadEntries } from '../server/thread.js';

test('a reply follows the selected message and its ancestors across legacy and new exchanges', () => {
  const entries = threadEntries({ thread: [
    { message: 'First question', answer: 'First answer' },
    { id: 'unrelated', message: 'Separate question', answer: 'Separate answer' },
    { id: 'reply', replyTo: 'legacy-0:assistant', message: 'Follow-up', answer: 'More detail' },
    { id: 'branch', replyTo: 'legacy-0:user', message: 'Other follow-up', answer: 'Other detail' },
  ] });
  assert.deepEqual(replyContext(entries, null), []);
  assert.deepEqual(replyContext(entries, 'reply:assistant').map(item => item.text),
    ['First question', 'First answer', 'Follow-up', 'More detail']);
  assert.deepEqual(replyContext(entries, 'branch:user').map(item => item.text),
    ['First question', 'Other follow-up']);
  assert.throws(() => replyContext([], 'legacy-0:user'), /no longer available/);
});

test('Gemini receives report Q&A without tools and can defer to an agent', async t => {
  const savedKey = process.env.GEMINI_API_KEY;
  const savedModel = process.env.GEMINI_QA_MODEL;
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_QA_MODEL = 'test-model';
  t.after(() => {
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedKey;
    if (savedModel === undefined) delete process.env.GEMINI_QA_MODEL;
    else process.env.GEMINI_QA_MODEL = savedModel;
  });

  const replies = [
    { route: 'answer', answer: ' The report gives two reasons. ' },
    { route: 'agent', answer: '' },
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    const reply = replies.shift();
    return reply ? Response.json({ candidates: [{ content: { parts: [
      { thought: true, text: 'Internal reasoning' },
      { text: JSON.stringify(reply) },
    ] } }] }) : new Response('', { status: 503 });
  });
  const input = JSON.stringify({ report: 'Sample report', conversation: [], request: 'Why?' });
  assert.equal(await completeReportQuestion('Keep it short.', input), 'The report gives two reasons.');
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
  assert.equal(options.headers['x-goog-api-key'], 'test-key');
  const body = JSON.parse(options.body);
  assert.equal(body.contents[0].parts[0].text, input);
  assert.equal(body.tools, undefined);
  assert.equal(await completeReportQuestion('Keep it short.', input), null);
  assert.equal(await completeReportQuestion('Keep it short.', input), null);
});


test('demo thread answers cover ordinary, draft, attachment and modify paths', async () => {
  const base = { mode: 'ask', message: 'Why?', context: [], report: 'Report', demo: true };
  assert.match(await answerThread(base), /sample answer/i);
  assert.match(await answerThread({ ...base, draft: true }), /brainstorm/i);
  assert.match(await answerThread({ ...base, attachments: [{ name: 'notes.txt', text: 'notes' }] }), /notes.txt/);
  assert.match(await answerThread({ ...base, mode: 'modify' }), /Demo revision/);
});

test('attachments and latest-entry checks reject invalid changes', () => {
  assert.deepEqual(cleanAttachments([{ name: ' notes.txt ', text: 'hello' }]), [{ name: 'notes.txt', text: 'hello' }]);
  assert.throws(() => cleanAttachments(Array(5).fill({ name: 'x', text: '' })), /up to 4/);
  assert.throws(() => cleanAttachments([{ name: 'x', text: 'x'.repeat(200001) }]), /too large/);
  assert.equal(latestEntry([{ id: 'a' }, { id: 'b' }], 'b').id, 'b');
  assert.throws(() => latestEntry([{ id: 'a' }, { id: 'b' }], 'a'), /latest/);
});

test('scopeKey isolation, Option A tier/node validation, and thread stop controller work deterministically', async () => {
  assert.equal(assertScopeKey('rep-1', undefined), 'research:rep-1');
  assert.equal(assertScopeKey('rep-1', 'research:rep-1'), 'research:rep-1');
  assert.throws(() => assertScopeKey('rep-1', 'research:rep-2'), /mismatch/i);

  assert.equal(normalizeTier('think'), 'think');
  assert.equal(normalizeNode('pc'), 'pc');
  assert.throws(() => normalizeTier('turbo'), /Invalid tier/);
  assert.throws(() => normalizeNode('mars'), /Invalid node/);

  const ans = await answerThread({ mode: 'ask', message: 'Check', context: [], report: 'Body', demo: true, tier: 'think', node: 'pc' });
  assert.match(ans, /think · pc/);

  const stopper = createThreadStopController();
  const ctrl = stopper.start('research:rep-1');
  assert.equal(stopper.isActive('research:rep-1'), true);
  const res = stopper.stop('research:rep-1');
  assert.deepEqual(res, { stopped: true, scopeKey: 'research:rep-1', hadActive: true });
  assert.equal(ctrl.signal.aborted, true);
  assert.equal(stopper.isActive('research:rep-1'), false);
  await assert.rejects(() => answerThread({ mode: 'ask', message: 'Check', context: [], report: 'Body', demo: true, signal: ctrl.signal }), /stopped/i);
});
