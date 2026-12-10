const test = require('node:test');
const assert = require('node:assert');
const { render, recheck } = require('../apply');
const { COURSES } = require('../lib/courses');
const { sourcesOf, markdownOf } = require('../deepen');

const chunk = { id: '11111111-1111-1111-1111-111111111111', author: 'Marcus Aurelius', work: 'Meditations', locator: '4.3', translator: 'George Long', text_type: 'primary', chunk_text: 'Men seek retreats for themselves, houses in the country, sea-shores, and mountains.' };
const submission = {
  briefing: [{ text: 'Where does one retreat?', cites: [chunk.id] }],
  parts: [{ title: 'The inner retreat', paragraphs: [{ text: 'Marcus: "men seek retreats for themselves, houses in the country".', cites: [chunk.id] }] }],
};

test('sources follow first citation, with labels the site shows', () => {
  const sources = sourcesOf(submission, new Map([[chunk.id, chunk]]));
  assert.strictEqual(sources.length, 1);
  const draft = { course: 'phil-702', session_id: 4, title: 'T', status: 'accepted', problems: [], stats: null, model: 'claude-fable-5-2', models_used: ['claude-fable-5-2'], generated_at: '2026-12-10T00:00:00Z', ...submission, sources, passages: { [chunk.id]: chunk.chunk_text } };
  const ts = render(COURSES['phil-702'], [draft]);
  assert.match(ts, /export const PHIL702_DEEPENED: Record<number, DeepenedSession> = \{/);
  assert.match(ts, /"label": "Marcus Aurelius, Meditations 4.3 \(tr. George Long\)"/);
  assert.match(ts, /"briefing": "Where does one retreat\?"/);
  assert.match(markdownOf(draft), /1\. Marcus Aurelius, Meditations 4.3 \(tr. George Long\), primary/);
});

test('apply rechecks quotations against the passages saved in the draft', () => {
  const sources = sourcesOf(submission, new Map([[chunk.id, chunk]]));
  const tampered = { ...submission, sources, passages: { [chunk.id]: 'Something else entirely, not the quoted words.' } };
  assert.ok(recheck(tampered).some(p => /word for word/.test(p)));
});
