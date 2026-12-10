'use strict';

// Flattens server results into the plain objects Zapier maps into later steps.

const guestNames = (guests) =>
  (guests || []).map((g) => (typeof g === 'string' ? g : g.company ? `${g.name} (${g.company})` : g.name)).join(', ');

const episodeSummary = (r) => ({
  id: String(r.episode),
  episode: r.episode,
  title: r.title,
  published_at: r.published_at,
  guests: guestNames(r.guests),
  summary: r.summary,
  matching_chapters: (r.matching_chapters || []).map((c) => `${c.time} ${c.label}`).join('; '),
  url: r.url,
});

const passage = (r) => ({
  id: `${r.episode}-${r.segment_index}`,
  episode: r.episode,
  episode_title: r.episode_title,
  guests: guestNames(r.guests),
  published_at: r.published_at,
  speaker: r.speaker,
  time: r.time,
  seconds: r.seconds,
  snippet: r.snippet,
  url: r.url,
  episode_url: r.episode_url,
  cite: r.cite,
});

const episodeDetail = (r) => ({
  id: String(r.episode),
  episode: r.episode,
  season: r.season,
  slug: r.slug,
  title: r.title,
  published_at: r.published_at,
  duration: r.duration,
  duration_seconds: r.duration_seconds,
  guests: guestNames(r.guests),
  summary: r.summary,
  chapters: (r.chapters || []).map((c) => `${c.time} ${c.label}`).join('\n'),
  url: r.links && r.links.episode_page,
  youtube_url: r.links && r.links.youtube,
  audio_url: r.links && r.links.audio,
});

module.exports = { guestNames, episodeSummary, passage, episodeDetail };
