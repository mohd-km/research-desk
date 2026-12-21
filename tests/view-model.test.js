import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOPIC_CANON,
  checkAttachments,
  extractLeadCharts,
  normalizeTopic,
  reportScopeKey,
  sectionsOf,
  splitEvidence,
  summaryOf,
  topicOf,
  topicsOf,
  visibleReports,
} from '../frontend/view-model.js';

const sampleReports = [
  { id: '1', title: 'Community solar', topic: 'energy', draft: false, pinned: true, updatedAt: 200, body: '# Community solar\n\nShared power.\n\n<svg viewBox="0 0 100 40"><rect width="50" height="20"/></svg>\n\n## Idea\nDetails\n\n## Sources & evidence\n- Tariff sheet' },
  { id: '2', title: 'Attention study', topic: 'knowledge', draft: false, pinned: false, updatedAt: 300, body: '# Attention study\n\nFocus notes.' },
  { id: '3', title: 'Draft outline', topic: 'systems', draft: true, pinned: false, updatedAt: 400, body: '# Draft outline\n\nWorking brief.' },
];

test('TOPIC_CANON has 9 canonical tags and normalizes legacy topics cleanly', () => {
  assert.equal(TOPIC_CANON.length, 9);
  assert.equal(normalizeTopic('energy'), 'physics & energy');
  assert.equal(normalizeTopic('systems'), 'computing & ai');
  assert.equal(normalizeTopic('knowledge'), 'tools');
  assert.equal(normalizeTopic(''), 'tools');
  assert.equal(normalizeTopic('unknown-tag'), 'tools');
  assert.equal(topicOf({ title: 'No topic' }), 'tools');
  assert.equal(reportScopeKey('abc-123'), 'research:abc-123');
});

test('visibleReports keeps drafts hidden unless draft filter is selected and supports sort/topic/search', () => {
  assert.deepEqual(visibleReports(sampleReports, { status: 'all' }).map(r => r.id), ['2', '1']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'pinned' }).map(r => r.id), ['1']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'draft' }).map(r => r.id), ['3']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'all', sort: 'name' }).map(r => r.id), ['2', '1']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'all', topic: 'physics & energy' }).map(r => r.id), ['1']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'all', query: 'solar' }).map(r => r.id), ['1']);
  assert.deepEqual(topicsOf(sampleReports).map(t => t.name), ['physics & energy', 'tools']);
});

test('splitEvidence, extractLeadCharts and sectionsOf support charts-first framing and stable TOC slugs', () => {
  const { body, evidence } = splitEvidence(sampleReports[0].body);
  assert.ok(body.includes('## Idea'));
  assert.ok(!body.includes('Tariff sheet'));
  assert.ok(evidence.includes('Tariff sheet'));

  const { charts, body: prose } = extractLeadCharts(body);
  assert.equal(charts.length, 1);
  assert.match(charts[0], /^<svg/);
  assert.ok(!prose.includes('<svg'));

  const sections = sectionsOf(prose);
  assert.deepEqual(sections, [{ title: 'Idea', id: 'idea' }]);
  assert.match(summaryOf(sampleReports[0]), /Shared power/);
  assert.equal(checkAttachments([{ name: 'note.md', size: 120 }]), '');
  assert.match(checkAttachments([{ name: 'huge.txt', size: 300_000 }]), /larger than 200 KB/);
});
