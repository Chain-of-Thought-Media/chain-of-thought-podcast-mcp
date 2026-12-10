'use strict';

const { callTool } = require('../lib/mcp');
const { toLimit, toEpisodeNumber, toQuery } = require('../lib/input');
const { passage } = require('../lib/shape');

const perform = async (z, bundle) => {
  let query;
  try {
    query = toQuery(bundle.inputData.query);
  } catch (err) {
    throw new z.errors.Error(err.message, 'InvalidInput', 400);
  }
  const args = { query, limit: toLimit(bundle.inputData.limit) };
  let episode;
  try {
    episode = toEpisodeNumber(bundle.inputData.episode);
  } catch (err) {
    throw new z.errors.Error(err.message, 'InvalidInput', 400);
  }
  if (episode) args.episode = episode;
  const result = await callTool(z, 'search_transcripts', args);
  return ((result && result.results) || []).filter((r) => Number.isInteger(r.episode) && r.segment_index != null).map(passage);
};

module.exports = {
  key: 'find_transcript_passage',
  noun: 'Transcript Passage',
  display: {
    label: 'Find Transcript Passages',
    description: 'Searches every Chain of Thought transcript and returns the matching passages, each with a link to that moment.',
  },
  operation: {
    inputFields: [
      { key: 'query', label: 'Search Terms', required: true, helpText: 'Words to find in what was said, e.g. `adaptive test selection`.' },
      { key: 'episode', label: 'Episode Number', type: 'integer', required: false, helpText: 'Search only this episode.' },
      { key: 'limit', label: 'Maximum Results', type: 'integer', required: false, default: '8', helpText: '1 to 20.' },
    ],
    perform,
    sample: {
      id: '86-28',
      episode: 86,
      episode_title: 'How OpenClaw Cut Their $1.27M CI Bill by 95% and Unlocked Multiplayer AI with Chief Architect Vincent Koc',
      guests: 'Vincent Koc (OpenClaw Foundation)',
      published_at: '2026-11-25',
      speaker: 'Vincent Koc',
      time: '7:17',
      seconds: 437,
      snippet: 'My recent article on CI is that you just don\'t have any other choice. It\'s like make or break.',
      url: 'https://chainofthought.show/podcast/86-cutting-a-1-27m-ci-bill-by-95-and-unlocking-multiplayer-ai-with-openclaw-chief-architect-v/#t-28',
      episode_url: 'https://chainofthought.show/podcast/86-cutting-a-1-27m-ci-bill-by-95-and-unlocking-multiplayer-ai-with-openclaw-chief-architect-v/',
      cite: 'Chain of Thought, chainofthought.show — https://chainofthought.show/podcast/86-cutting-a-1-27m-ci-bill-by-95-and-unlocking-multiplayer-ai-with-openclaw-chief-architect-v/#t-28',
    },
    outputFields: [
      { key: 'id', label: 'ID' },
      { key: 'episode', label: 'Episode Number', type: 'integer' },
      { key: 'episode_title', label: 'Episode Title' },
      { key: 'guests', label: 'Guests' },
      { key: 'published_at', label: 'Published Date', type: 'datetime' },
      { key: 'speaker', label: 'Speaker' },
      { key: 'time', label: 'Timestamp' },
      { key: 'seconds', label: 'Seconds Into Episode', type: 'integer' },
      { key: 'snippet', label: 'Passage Text' },
      { key: 'url', label: 'Passage URL' },
      { key: 'episode_url', label: 'Episode Page URL' },
      { key: 'cite', label: 'Citation' },
    ],
  },
};
