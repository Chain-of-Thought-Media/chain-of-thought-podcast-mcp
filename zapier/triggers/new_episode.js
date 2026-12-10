'use strict';

const CORPUS_URL = 'https://chainofthought.show/corpus.json';
// Returns every episode, newest published first. Zapier dedupes polled items
// by id and records the first poll without firing, so only episodes it hasn't
// seen fire, including a backfilled one with a lower number. The manifest is
// small (one row per episode).

const perform = async (z) => {
  const response = await z.request({ url: CORPUS_URL });
  const episodes = (response.data && response.data.episodes) || [];
  return episodes
    .map((e) => ({
      id: String(e.episode),
      episode: e.episode,
      season: e.season,
      title: e.title,
      published_at: typeof e.publishedAt === 'string' ? e.publishedAt : '',
      guests: (e.guests || []).join(', '),
      url: e.canonicalUrl,
      json_url: e.json,
      has_transcript: Boolean(e.hasTranscript),
    }))
    .filter((e) => Number.isInteger(e.episode))
    .sort((a, b) => (b.published_at || '').localeCompare(a.published_at || '') || b.episode - a.episode);
};

const sample = {
  id: '86',
  episode: 86,
  season: 4,
  title: 'How OpenClaw Cut Their $1.27M CI Bill by 95% and Unlocked Multiplayer AI with Chief Architect Vincent Koc',
  published_at: '2026-11-25',
  guests: 'Vincent Koc',
  url: 'https://chainofthought.show/podcast/86-cutting-a-1-27m-ci-bill-by-95-and-unlocking-multiplayer-ai-with-openclaw-chief-architect-v/',
  json_url: 'https://chainofthought.show/podcast/86-cutting-a-1-27m-ci-bill-by-95-and-unlocking-multiplayer-ai-with-openclaw-chief-architect-v.json',
  has_transcript: true,
};

module.exports = {
  key: 'new_episode',
  noun: 'Episode',
  display: {
    label: 'New Episode',
    description: 'Triggers when a new Chain of Thought podcast episode is published.',
  },
  operation: {
    perform,
    sample,
    outputFields: [
      { key: 'id', label: 'ID' },
      { key: 'episode', label: 'Episode Number', type: 'integer' },
      { key: 'season', label: 'Season', type: 'integer' },
      { key: 'title', label: 'Title' },
      { key: 'published_at', label: 'Published Date', type: 'datetime' },
      { key: 'guests', label: 'Guests' },
      { key: 'url', label: 'Episode Page URL' },
      { key: 'json_url', label: 'Episode JSON URL' },
      { key: 'has_transcript', label: 'Has Transcript', type: 'boolean' },
    ],
  },
};
