'use strict';

const { callTool } = require('../lib/mcp');
const { episodeDetail } = require('../lib/shape');
const { toEpisodeLookup } = require('../lib/input');

const perform = async (z, bundle) => {
  const value = String(bundle.inputData.episode ?? '').trim();
  if (value === '') {
    throw new z.errors.Error('Enter an episode number (such as 86) or a chainofthought.show episode URL.', 'InvalidInput', 400);
  }
  let args;
  try {
    args = toEpisodeLookup(value);
  } catch (err) {
    throw new z.errors.Error(`${err.message} Use an episode number such as 86, or an episode's chainofthought.show URL.`, 'InvalidInput', 400);
  }
  const result = await callTool(z, 'get_episode', args);
  return result && Number.isInteger(result.episode) ? [episodeDetail(result)] : [];
};
module.exports = {
  key: 'get_episode',
  noun: 'Episode',
  display: {
    label: 'Find Episode Details',
    description: 'Gets one Chain of Thought episode by number or URL, with its summary, chapters and listen links.',
  },
  operation: {
    inputFields: [
      { key: 'episode', label: 'Episode Number or URL', required: true, helpText: 'An episode number like `86`, or a chainofthought.show episode URL.' },
    ],
    perform,
    sample: {
      id: '86',
      episode: 86,
      season: 4,
      slug: '86-cutting-a-1-27m-ci-bill-by-95-and-unlocking-multiplayer-ai-with-openclaw-chief-architect-v',
      title: 'How OpenClaw Cut Their $1.27M CI Bill by 95% and Unlocked Multiplayer AI with Chief Architect Vincent Koc',
      published_at: '2026-11-25',
      duration: '53:03',
      duration_seconds: 3183,
      guests: 'Vincent Koc (OpenClaw Foundation)',
      summary: 'To celebrate one year of OpenClaw, we sat down with Chief Architect Vincent Koc to talk about cutting an estimated $1.27M a month in CI compute by 95%.',
      chapters: '0:00 Cutting a $1.27M CI bill by 95%\n1:04 Why fast AI change is an opportunity',
      url: 'https://chainofthought.show/podcast/86-cutting-a-1-27m-ci-bill-by-95-and-unlocking-multiplayer-ai-with-openclaw-chief-architect-v/',
      youtube_url: 'https://www.youtube.com/watch?v=3NQ2e0B2GMQ',
      audio_url: 'https://media.transistor.fm/',
    },
    outputFields: [
      { key: 'id', label: 'ID' },
      { key: 'episode', label: 'Episode Number', type: 'integer' },
      { key: 'season', label: 'Season', type: 'integer' },
      { key: 'slug', label: 'Slug' },
      { key: 'title', label: 'Title' },
      { key: 'published_at', label: 'Published Date', type: 'datetime' },
      { key: 'duration', label: 'Duration' },
      { key: 'duration_seconds', label: 'Duration (Seconds)', type: 'integer' },
      { key: 'guests', label: 'Guests' },
      { key: 'summary', label: 'Summary' },
      { key: 'chapters', label: 'Chapters' },
      { key: 'url', label: 'Episode Page URL' },
      { key: 'youtube_url', label: 'YouTube URL' },
      { key: 'audio_url', label: 'Audio URL' },
    ],
  },
};
