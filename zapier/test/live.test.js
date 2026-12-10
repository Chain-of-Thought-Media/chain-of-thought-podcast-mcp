'use strict';

// Calls the live public server through Zapier's app tester. Read-only.
// Run with `npm run test:live`; `npm test` runs only the unit tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const zapier = require('zapier-platform-core');
const App = require('../index');

const appTester = zapier.createAppTester(App);
const live = { timeout: 30000 };
zapier.tools.env.inject();

test('new_episode lists episodes newest first with unique ids', live, async () => {
  const rows = await appTester(App.triggers.new_episode.operation.perform, { inputData: {} });
  assert.ok(rows.length >= 1 && rows.length <= 25);
  assert.ok(rows[0].episode > rows[rows.length - 1].episode);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert.match(rows[0].url, /^https:\/\/chainofthought\.show\/podcast\//);
});

test('find_episode returns ranked episodes for a topic', live, async () => {
  const rows = await appTester(App.searches.find_episode.operation.perform, { inputData: { query: 'GraphRAG', limit: '3' } });
  assert.ok(rows.length >= 1);
  assert.ok(rows.every((r) => Number.isInteger(r.episode) && r.title));
  assert.match(rows[0].url, /^https:\/\/chainofthought\.show\//);
});

test('find_transcript_passage returns passages with moment links', live, async () => {
  const rows = await appTester(App.searches.find_transcript_passage.operation.perform, { inputData: { query: 'CI bill', episode: '86', limit: '2' } });
  assert.ok(rows.length >= 1);
  assert.ok(rows.every((r) => r.episode === 86));
  assert.match(rows[0].url, /#t-\d+$/);
  assert.ok(rows[0].snippet.length > 20);
});

test('get_episode finds by number and by URL', live, async () => {
  const [byNumber] = await appTester(App.searches.get_episode.operation.perform, { inputData: { episode: '86' } });
  assert.equal(byNumber.episode, 86);
  assert.ok(byNumber.chapters.includes('0:00'));
  const [byUrl] = await appTester(App.searches.get_episode.operation.perform, { inputData: { episode: byNumber.url } });
  assert.equal(byUrl.episode, 86);
});

test('get_episode accepts a URL with a #t- anchor', live, async () => {
  const [row] = await appTester(App.searches.get_episode.operation.perform, {
    inputData: { episode: 'https://chainofthought.show/podcast/86-cutting-a-1-27m-ci-bill-by-95-and-unlocking-multiplayer-ai-with-openclaw-chief-architect-v/#t-28' },
  });
  assert.equal(row.episode, 86);
});

test('get_episode returns no result for a missing episode', live, async () => {
  const rows = await appTester(App.searches.get_episode.operation.perform, { inputData: { episode: '9999' } });
  assert.deepEqual(rows, []);
});
