'use strict';

// Calls one tool on the public, read-only Chain of Thought MCP server
// (https://chainofthought.show/for-agents/). No account or key is needed.
// The server speaks Streamable HTTP: it requires a client that accepts both
// JSON and SSE, and replies with one `event: message` frame per request.
const MCP_URL = 'https://mcp.chainofthought.show/mcp';

const parseBody = (text) => {
  const trimmed = (text || '').trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const data = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .join('');
  if (!data) throw new Error('Empty response from the Chain of Thought server.');
  return JSON.parse(data);
};

// The server's messages for an episode number or slug it doesn't have:
// "No episode 92. Episodes run from 1 to 91." and "No episode with slug x."
// Only these forms map to "no result"; every other tool error throws.
const NO_EPISODE = /^No episode (\d+|with slug \S+)\.( |$)/;

// Returns the tool's parsed JSON payload, or null when the server says the
// requested episode doesn't exist.
const callTool = async (z, name, args) => {
  const response = await z.request({
    url: MCP_URL,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    skipThrowForStatus: true,
    raw: false,
  });
  if (response.status >= 400) {
    throw new z.errors.Error(`Chain of Thought server returned HTTP ${response.status}.`, 'ServerError', response.status);
  }
  const message = parseBody(response.content);
  if (message.error) {
    throw new z.errors.Error(message.error.message || 'MCP error', 'McpError', response.status);
  }
  const result = message.result || {};
  const text = (result.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('');
  if (result.isError) {
    if (NO_EPISODE.test(text)) return null;
    throw new z.errors.Error(text || 'The Chain of Thought server reported an error.', 'ToolError', response.status);
  }
  if (result.structuredContent && typeof result.structuredContent === 'object') return result.structuredContent;
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new z.errors.Error(`Unexpected response from the Chain of Thought server for ${name}.`, 'BadResponse', response.status);
  }
};

module.exports = { MCP_URL, NO_EPISODE, parseBody, callTool };
