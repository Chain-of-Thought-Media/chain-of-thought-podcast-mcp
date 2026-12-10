'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBody } = require('../lib/mcp');
const { guestNames, passage, episodeDetail } = require('../lib/shape');

test('parseBody reads an SSE frame', () => {
  const body = 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n';
  assert.deepEqual(parseBody(body).result, { ok: true });
});

test('parseBody reads plain JSON', () => {
  assert.equal(parseBody('{"jsonrpc":"2.0","id":1,"result":{}}').id, 1);
});

test('parseBody rejects an empty body', () => {
  assert.throws(() => parseBody(''), /Empty response/);
});

test('guestNames handles strings and objects', () => {
  assert.equal(guestNames(['A (X)', 'B']), 'A (X), B');
  assert.equal(guestNames([{ name: 'A', company: 'X' }, { name: 'B' }]), 'A (X), B');
  assert.equal(guestNames(undefined), '');
});

test('passage ids are unique per episode and segment', () => {
  const p = passage({ episode: 86, segment_index: 28, guests: ['V (O)'] });
  assert.equal(p.id, '86-28');
});

test('episodeDetail flattens chapters and links', () => {
  const d = episodeDetail({
    episode: 1, guests: [{ name: 'M' }],
    chapters: [{ time: '0:00', label: 'Intro' }, { time: '1:00', label: 'Next' }],
    links: { episode_page: 'p', youtube: 'y', audio: 'a' },
  });
  assert.equal(d.id, '1');
  assert.equal(d.chapters, '0:00 Intro\n1:00 Next');
  assert.deepEqual([d.url, d.youtube_url, d.audio_url], ['p', 'y', 'a']);
});

const { toLimit, toEpisodeNumber, toSlug, toEpisodeLookup, toQuery } = require('../lib/input');
const { NO_EPISODE } = require('../lib/mcp');

test('toLimit parses strings and clamps to 1-20', () => {
  assert.equal(toLimit('3'), 3);
  assert.equal(toLimit(''), 8);
  assert.equal(toLimit(undefined), 8);
  assert.equal(toLimit('50'), 20);
  assert.equal(toLimit('0'), 1);
  for (const bad of ['abc', '0abc', '-5abc', '3.9', '-2']) assert.equal(toLimit(bad), 8, bad);
});

test('toEpisodeNumber accepts clean numbers and blanks only', () => {
  assert.equal(toEpisodeNumber(' 86 '), 86);
  assert.equal(toEpisodeNumber(86), 86);
  assert.equal(toEpisodeNumber(''), undefined);
  assert.equal(toEpisodeNumber(null), undefined);
  for (const bad of ['86abc', '86.5', 'Episode 86', '0', '-3', '123456']) {
    assert.throws(() => toEpisodeNumber(bad), /not an episode number/, bad);
  }
});

test('toSlug extracts the slug from an episode URL', () => {
  assert.equal(toSlug('https://chainofthought.show/podcast/86-some-slug/'), '86-some-slug');
  assert.equal(toSlug('https://chainofthought.show/podcast/86-some-slug/#t-28'), '86-some-slug');
  assert.equal(toSlug('https://chainofthought.show/podcast/86-some-slug?x=1'), '86-some-slug');
  assert.equal(toSlug(' 86-some-slug '), '86-some-slug');
});

test('toEpisodeLookup routes URLs, slugs and numbers', () => {
  assert.deepEqual(toEpisodeLookup('86'), { episode: 86 });
  assert.deepEqual(toEpisodeLookup('https://chainofthought.show/podcast/86-a-b/#t-3'), { slug: '86-a-b' });
  assert.deepEqual(toEpisodeLookup('86-a-b'), { slug: '86-a-b' });
  for (const bad of ['Episode 86', '#86', '86.', 'ep 86']) {
    assert.throws(() => toEpisodeLookup(bad), /not an episode number/, bad);
  }
});

test('NO_EPISODE matches only the server\'s missing-episode message', () => {
  assert.match('No episode 92. Episodes run from 1 to 91.', NO_EPISODE);
  assert.match('No episode with slug no-such-slug.', NO_EPISODE);
  assert.doesNotMatch('Index not found', NO_EPISODE);
  assert.doesNotMatch('Database error: No episode table', NO_EPISODE);
});

test('toEpisodeLookup rejects URLs that are not episode pages', () => {
  for (const bad of ['https://chainofthought.show/podcast/', 'https://example.com/podcast/86-a-b/', 'https://chainofthought.show/essays/x/']) {
    assert.throws(() => toEpisodeLookup(bad), /not (a chainofthought\.show episode URL|an episode number)/, bad);
  }
});

test('toQuery trims and rejects blanks', () => {
  assert.equal(toQuery('  GraphRAG '), 'GraphRAG');
  assert.throws(() => toQuery('   '), /Enter search terms/);
  assert.throws(() => toQuery(undefined), /Enter search terms/);
});
