import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOPIC_CANON,
  checkAttachments,
  normalizeTopic,
  optionALabel,
  reportScopeKey,
  sectionsOf,
  splitEvidence,
  summaryOf,
  topicOf,
  topicsOf,
  visibleReports,
} from '../frontend/view-model.js';

const sampleReports = [
  { id: '1', title: 'Community solar', topic: 'energy', draft: false, pinned: true, updatedAt: 200, body: '# Community solar\n\nShared power.\n\n## Idea\nDetails\n\n## Sources & evidence\n- Tariff sheet' },
  { id: '2', title: 'Attention study', topic: 'knowledge', draft: false, pinned: false, updatedAt: 300, body: '# Attention study\n\nFocus notes.' },
  { id: '3', title: 'Draft outline', topic: 'systems', draft: true, pinned: false, updatedAt: 400, body: '# Draft outline\n\nWorking brief.' },
];

test('visibleReports keeps drafts hidden unless draft filter is selected and normalizes 9-tag topic canon', () => {
  assert.equal(TOPIC_CANON.length, 9);
  assert.equal(normalizeTopic('energy'), 'physics & energy');
  assert.equal(normalizeTopic('systems'), 'computing & ai');
  assert.equal(normalizeTopic('knowledge'), 'tools');
  assert.equal(topicOf({ title: 'No topic' }), 'tools');

  assert.deepEqual(visibleReports(sampleReports, { status: 'all' }).map(r => r.id), ['2', '1']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'pinned' }).map(r => r.id), ['1']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'draft' }).map(r => r.id), ['3']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'all', sort: 'name' }).map(r => r.id), ['2', '1']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'all', topic: 'physics & energy' }).map(r => r.id), ['1']);
  assert.deepEqual(visibleReports(sampleReports, { status: 'all', query: 'solar' }).map(r => r.id), ['1']);
  assert.deepEqual(topicsOf(sampleReports).map(t => t.name), ['tools', 'physics & energy']);
});

test('reportScopeKey isolates report chat scopes and optionALabel formats Option A routing', () => {
  assert.equal(reportScopeKey('rep-42'), 'research:report:rep-42');
  assert.equal(reportScopeKey(''), 'research:new');
  assert.equal(optionALabel({ mode: 'auto', node: 'auto' }), 'Auto');
  assert.equal(optionALabel({ mode: 'fast', node: 'auto' }), 'Fast');
  assert.equal(optionALabel({ mode: 'think', node: 'pc' }), 'Think · PC');
  assert.equal(optionALabel({ mode: 'auto', node: 'cloud' }), 'Cloud');
});

test('splitEvidence separates Sources & evidence and sectionsOf builds stable TOC slugs', () => {
  const { body, evidence } = splitEvidence(sampleReports[0].body);
  assert.ok(body.includes('## Idea'));
  assert.ok(!body.includes('Tariff sheet'));
  assert.ok(evidence.includes('Tariff sheet'));

  const sections = sectionsOf(body);
  assert.deepEqual(sections, [{ title: 'Idea', id: 'idea' }]);
  assert.match(summaryOf(sampleReports[0]), /Shared power/);
  assert.equal(checkAttachments([{ name: 'note.md', size: 120 }]), '');
  assert.match(checkAttachments([{ name: 'huge.txt', size: 300_000 }]), /larger than 200 KB/);
});
