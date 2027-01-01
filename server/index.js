import 'dotenv/config';
import { dispatchRemote } from './remote.js';
import express from 'express';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { localFeatures } from './local-features.js';
import { Store } from './store.js';
import { complete, routeTier, researchPrompt } from './engine.js';
import { samples } from './samples.js';
import { answerThread, assertScopeKey, cleanAttachments, createThreadStopController, latestEntry, normalizeNode, normalizeTier, replyContext, threadEntries } from './thread.js';
import { normalizeTopic, topicSuggestions } from '../frontend/view-model.js';
import { mergeReports, promoteToProject, verifyLossless } from '../frontend/report-merge.js';
import { specFromMarkdown } from '../frontend/visual-report.js';
import { deliverPromotion } from './promote.js';

const threadStopper = createThreadStopController();

const app = express();
const demo = process.argv.includes('--demo');
const store = new Store(path.resolve('data', demo ? 'demo' : 'reports'));

app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

// Bind to loopback: this is a single-user local service without authentication.
app.use('/api', (req, res, next) => {
  const origin = req.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== req.get('host')) {
        return res.status(403).json({ error: 'Cross-origin requests are not allowed' });
      }
    } catch {
      return res.status(403).json({ error: 'Invalid origin' });
    }
  }
  next();
});

if (demo) {
  await store.init();
  if (!(await store.list()).length) {
    const base = Date.now();
    for (const [idx, s] of samples.entries()) {
      await store.save({
        id: randomUUID(),
        ...s,
        status: 'ready',
        pinned: idx === 0,
        createdAt: base - (samples.length - idx) * 3600_000,
        updatedAt: base - (samples.length - idx) * 1800_000,
        thread: [],
      });
    }
  }
}

const wrap = fn => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    console.error(e.message);
    res.status(e.code === 'ENOENT' ? 404 : 400).json({ error: e.message });
  }
};

const local = localFeatures({
  app: 'research', demo, directory: demo ? mkdtempSync(path.join(tmpdir(), 'research-demo-')) : path.resolve('data/local'),
  ideaRows: () => store.list(),
  verifySubject: async ({ subjectId }) => /^[a-f0-9-]{36}$/.test(subjectId) &&
    !!await store.get(subjectId).catch(error => { if (error.code !== 'ENOENT') throw error; }),
});
app.use('/api/local', async (req, res) => {
  const url = new URL(req.originalUrl, 'http://localhost');
  try {
    res.set('Cache-Control', 'no-store').json(await local(req, url.pathname, req.body));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Local data is unavailable.' });
  }
});
app.get('/api/health', (req, res) => res.json({ ok: true, mode: demo ? 'demo' : 'local' }));
app.get('/api/topics', (req, res) => res.json(topicSuggestions(process.env.RESEARCH_TOPICS)));
app.get('/api/reports', wrap(async (req, res) => res.json(await store.list())));

app.post('/api/reports', wrap(async (req, res) => {
  const { prompt, topics = [], topic = '', depth = 'brief', charts = true, tier = 'auto', draft = false, attachments } = req.body;
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 10000) {
    throw Error('Enter a prompt under 10,000 characters');
  }
  if (!Array.isArray(topics) || topics.some(t => typeof t !== 'string')) {
    throw Error('Invalid topics');
  }
  const cleanedFiles = cleanAttachments(attachments);
  const resolvedTopic = normalizeTopic(topic || topics[0]);
  const cleanTier = normalizeTier(tier);
  const cleanNode = normalizeNode(req.body.node);
  const now = Date.now();

  if (draft) {
    const draftReport = {
      id: randomUUID(),
      title: prompt.trim().slice(0, 90),
      topic: resolvedTopic,
      draft: true,
      body: `# ${prompt.trim().slice(0, 90)}\n\n> Draft brief. Use Ask to brainstorm scope, or Modify to refine sections before finalizing.\n\n## Working question\n${prompt.trim()}\n\n## Sources & evidence\n- Draft in progress. Add primary sources before publishing.`,
      status: 'ready',
      pinned: false,
      createdAt: now,
      updatedAt: now,
      thread: [],
    };
    await store.save(draftReport);
    return res.status(201).json(draftReport);
  }

  const report = {
    id: randomUUID(),
    title: prompt.trim().slice(0, 90),
    topic: resolvedTopic,
    draft: false,
    body: '',
    status: 'researching',
    pinned: false,
    createdAt: now,
    updatedAt: now,
    thread: [],
  };
  await store.save(report);
  res.status(202).json(report);

  try {
    const attachBlock = cleanedFiles.length
      ? `\n\nReference attachments:\n${cleanedFiles.map(f => `--- ${f.name} ---\n${f.text.slice(0, 8000)}`).join('\n\n')}`
      : '';
    report.body = demo
      ? `# ${report.title}\n\n> Simulated demo report (${depth}, ${cleanTier}${cleanNode !== 'auto' ? ` · ${cleanNode}` : ''}). Configure a CLI agent or API key for live research.\n\n## Key takeaways\n- Structured synthesis generated for "${report.title}".${cleanedFiles.length ? `\n- Referenced ${cleanedFiles.length} attached file(s): ${cleanedFiles.map(f => f.name).join(', ')}.` : ''}\n\n## Next steps\n- Identify reliable primary sources.\n- Compare evidence and record uncertainties.\n\n## Sources & evidence\n- Demo mode output. Run locally with a configured provider to inspect live evidence.`
      : await (async () => {
        const request = researchPrompt({ prompt: `${prompt}${attachBlock}`, topics: topics.length ? topics : [resolvedTopic], depth, charts });
        const modelTier = routeTier(cleanTier, depth, prompt);
        return (depth === 'deep'
          ? await dispatchRemote({ prompt: request, tier: modelTier, ramBytes: Number(process.env.REMOTE_MIN_FREE_BYTES || 0) })
          : null) ?? await complete(request, modelTier);
      })();
    report.status = 'ready';
  } catch (e) {
    report.status = 'error';
    report.body = `Research could not complete: ${e.message}`;
  }
  await store.mutate(report.id, current => store.save({
    ...current,
    body: report.body,
    status: report.status,
    updatedAt: Date.now(),
  })).catch(error => {
    if (error.code !== 'ENOENT') console.error(error.message);
  });
}));

app.patch('/api/reports/:id', wrap(async (req, res) => {
  const { pinned, draft, topic } = req.body;
  if (pinned === undefined && draft === undefined && topic === undefined) {
    throw Error('Expected pinned, draft, or topic');
  }
  if (pinned !== undefined && typeof pinned !== 'boolean') throw Error('Expected pinned boolean');
  if (draft !== undefined && typeof draft !== 'boolean') throw Error('Expected draft boolean');
  if (topic !== undefined && typeof topic !== 'string') throw Error('Expected topic string');

  res.json(await store.mutate(req.params.id, async report => {
    if (pinned !== undefined) report.pinned = pinned;
    if (draft !== undefined) report.draft = draft;
    if (topic !== undefined) report.topic = normalizeTopic(topic);
    report.updatedAt = Date.now();
    return store.save(report);
  }));
}));

app.delete('/api/reports/:id', wrap(async (req, res) => {
  await store.mutate(req.params.id, report => store.remove(report.id));
  res.status(204).end();
}));

app.post('/api/reports/:id/thread/stop', wrap(async (req, res) => {
  const scopeKey = assertScopeKey(req.params.id, req.body?.scopeKey);
  res.json(threadStopper.stop(scopeKey));
}));

app.post('/api/reports/:id/thread', wrap(async (req, res) => {
  const { message, mode, replyTo, attachments, scopeKey, tier = 'auto', node = 'auto' } = req.body;
  const cleaned = cleanAttachments(attachments);
  if (typeof message !== 'string' || (!message.trim() && !cleaned.length) || message.length > 10000 ||
      !['ask', 'research', 'modify'].includes(mode) ||
      (replyTo != null && typeof replyTo !== 'string')) {
    throw Error('Invalid message, mode, or reply');
  }
  const cleanScope = assertScopeKey(req.params.id, scopeKey);
  const cleanTier = normalizeTier(tier);
  const cleanNode = normalizeNode(node);

  res.json(await store.mutate(req.params.id, async report => {
    if (report.status !== 'ready') throw Error('Report is not ready');
    const entries = threadEntries(report);
    const context = replyContext(entries, replyTo);
    const cleanMsg = message.trim() || `Review attached file(s): ${cleaned.map(a => a.name).join(', ')}`;
    const controller = threadStopper.start(cleanScope);
    let answer;
    try {
      answer = await answerThread({
        mode,
        message: cleanMsg,
        context,
        report: report.body,
        demo,
        attachments: cleaned,
        draft: Boolean(report.draft),
        tier: cleanTier,
        node: cleanNode,
        signal: controller.signal,
      });
    } finally {
      threadStopper.finish(cleanScope, controller);
    }
    report.thread = [...entries, {
      id: randomUUID(),
      scopeKey: cleanScope,
      mode,
      tier: cleanTier,
      node: cleanNode,
      message: cleanMsg,
      replyTo: replyTo ?? null,
      attachments: cleaned.map(a => ({ name: a.name, size: a.text.length })),
      answer: mode === 'modify' ? 'Report updated.' : answer,
      createdAt: Date.now(),
    }];
    if (mode === 'modify') report.body = answer;
    report.updatedAt = Date.now();
    return store.save(report);
  }));
}));

app.patch('/api/reports/:id/thread/:entryId', wrap(async (req, res) => {
  const { message, scopeKey, tier = 'auto', node = 'auto' } = req.body;
  if (typeof message !== 'string' || !message.trim() || message.length > 10000) {
    throw Error('Enter an updated message');
  }
  const cleanScope = assertScopeKey(req.params.id, scopeKey);
  const cleanTier = normalizeTier(tier);
  const cleanNode = normalizeNode(node);
  res.json(await store.mutate(req.params.id, async report => {
    if (report.status !== 'ready') throw Error('Report is not ready');
    const entries = threadEntries(report);
    const target = latestEntry(entries, req.params.entryId);
    const prior = entries.slice(0, -1);
    const context = replyContext(prior, target.replyTo);
    const controller = threadStopper.start(cleanScope);
    let answer;
    try {
      answer = await answerThread({
        mode: target.mode,
        message: message.trim(),
        context,
        report: report.body,
        demo,
        draft: Boolean(report.draft),
        tier: cleanTier,
        node: cleanNode,
        signal: controller.signal,
      });
    } finally {
      threadStopper.finish(cleanScope, controller);
    }
    const updatedEntry = {
      ...target,
      scopeKey: cleanScope,
      tier: cleanTier,
      node: cleanNode,
      message: message.trim(),
      editedAt: Date.now(),
      answer: target.mode === 'modify' ? 'Report updated.' : answer,
    };
    report.thread = [...prior, updatedEntry];
    if (target.mode === 'modify') report.body = answer;
    report.updatedAt = Date.now();
    return store.save(report);
  }));
}));

app.post('/api/reports/:id/thread/:entryId/retry', wrap(async (req, res) => {
  const { scopeKey, tier, node } = req.body || {};
  const cleanScope = assertScopeKey(req.params.id, scopeKey);
  res.json(await store.mutate(req.params.id, async report => {
    if (report.status !== 'ready') throw Error('Report is not ready');
    const entries = threadEntries(report);
    const target = latestEntry(entries, req.params.entryId);
    const prior = entries.slice(0, -1);
    const context = replyContext(prior, target.replyTo);
    const cleanTier = normalizeTier(tier ?? target.tier ?? 'auto');
    const cleanNode = normalizeNode(node ?? target.node ?? 'auto');
    const controller = threadStopper.start(cleanScope);
    let answer;
    try {
      answer = await answerThread({
        mode: target.mode,
        message: target.message,
        context,
        report: report.body,
        demo,
        draft: Boolean(report.draft),
        tier: cleanTier,
        node: cleanNode,
        signal: controller.signal,
      });
    } finally {
      threadStopper.finish(cleanScope, controller);
    }
    const updatedEntry = {
      ...target,
      scopeKey: cleanScope,
      tier: cleanTier,
      node: cleanNode,
      retriedAt: Date.now(),
      answer: target.mode === 'modify' ? 'Report updated.' : answer,
    };
    report.thread = [...prior, updatedEntry];
    if (target.mode === 'modify') report.body = answer;
    report.updatedAt = Date.now();
    return store.save(report);
  }));
}));

app.delete('/api/reports/:id/thread', wrap(async (req, res) => {
  res.json(await store.mutate(req.params.id, report => {
    report.thread = [];
    return store.save(report);
  }));
}));

// Lossless merge: originals stay untouched; the merged report is a new report.
app.post('/api/reports/merge', wrap(async (req, res) => {
  const { ids, title } = req.body || {};
  if (!Array.isArray(ids) || ids.length < 2 || ids.length > 10 || new Set(ids).size !== ids.length) {
    throw Error('Choose two to ten different reports to merge');
  }
  if (title !== undefined && (typeof title !== 'string' || title.length > 90)) throw Error('Title must be under 90 characters');
  const reports = await Promise.all(ids.map(id => store.get(id)));
  const merged = mergeReports(reports, { title: title?.trim() || undefined });
  const check = verifyLossless(reports, merged.body);
  if (!check.ok) throw Error('Merge would lose content, so it was stopped');
  const now = Date.now();
  const report = {
    id: randomUUID(), title: merged.title, topic: normalizeTopic(merged.topic), draft: false, body: merged.body,
    status: 'ready', pinned: false, createdAt: now, updatedAt: now, thread: merged.thread, mergedFrom: merged.mergedFrom,
  };
  await store.save(report);
  res.status(201).json({ report, stats: merged.stats });
}));

app.get('/api/reports/:id/spec', wrap(async (req, res) => {
  const report = await store.get(req.params.id);
  res.json(specFromMarkdown(report.body, { title: report.title }));
}));

app.post('/api/reports/:id/promote', wrap(async (req, res) => {
  const report = await store.get(req.params.id);
  const payload = promoteToProject(report);
  const result = await deliverPromotion(payload, { demo });
  await store.mutate(report.id, current => store.save({ ...current, promotedAt: Date.now(), promotedTo: result.delivered }));
  res.json(result);
}));

app.use(express.static(path.resolve('dist')));
app.listen(Number(process.env.PORT) || 3000, '127.0.0.1', () => {
  console.log(`Deep Research Desk listening on http://127.0.0.1:${Number(process.env.PORT) || 3000} (${demo ? 'demo' : 'local'})`);
});
