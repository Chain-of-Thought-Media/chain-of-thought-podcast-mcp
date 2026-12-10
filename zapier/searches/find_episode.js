'use strict';

const { callTool } = require('../lib/mcp');
const { toLimit, toQuery } = require('../lib/input');
const { episodeSummary } = require('../lib/shape');

const perform = async (z, bundle) => {
  let query;
  try {
    query = toQuery(bundle.inputData.query);
  } catch (err) {
    throw new z.errors.Error(err.message, 'InvalidInput', 400);
  }
  const result = await callTool(z, 'search_episodes', {
    query,
    limit: toLimit(bundle.inputData.limit),
  });
  return ((result && result.results) || []).filter((r) => Number.isInteger(r.episode)).map(episodeSummary);
};

module.exports = {
  key: 'find_episode',
  noun: 'Episode',
  display: {
    label: 'Find Episodes',
    description: 'Finds Chain of Thought episodes by topic, guest, company, title or chapter.',
  },
  operation: {
    inputFields: [
      { key: 'query', label: 'Search Terms', required: true, helpText: 'A topic, guest name, company, title or chapter words, e.g. `GraphRAG` or `OpenClaw`.' },
      { key: 'limit', label: 'Maximum Results', type: 'integer', required: false, default: '8', helpText: '1 to 20.' },
    ],
    perform,
    sample: {
      id: '55',
      episode: 55,
      title: 'Hallucinations Are a Data Architecture Problem | Sudhir Hasbe, Neo4j',
      published_at: '2026-04-16',
      guests: 'Sudhir Hasbe (Neo4j)',
      summary: 'Sudhir Hasbe is President and Chief Product Officer at Neo4j, the graph database company.',
      matching_chapters: '16:00 GraphRAG: 3x accuracy, easier development, explainability',
      url: 'https://chainofthought.show/podcast/55-hallucinations-are-a-data-architecture-problem-sudhir-hasbe-neo4j/',
    },
    outputFields: [
      { key: 'id', label: 'ID' },
      { key: 'episode', label: 'Episode Number', type: 'integer' },
      { key: 'title', label: 'Title' },
      { key: 'published_at', label: 'Published Date', type: 'datetime' },
      { key: 'guests', label: 'Guests' },
      { key: 'summary', label: 'Summary' },
      { key: 'matching_chapters', label: 'Matching Chapters' },
      { key: 'url', label: 'Episode Page URL' },
    ],
  },
};
