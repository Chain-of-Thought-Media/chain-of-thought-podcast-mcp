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

// Returns the tool's parsed JSON payload. A tool-level error (isError) whose
// message says nothing matched returns null so searches can report "no result";
// anything else throws so Zapier shows the error.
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
  const content = (message.result && message.result.content) || [];
  const text = content.length && content[0].type === 'text' ? content[0].text : '';
  if (message.result && message.result.isError) {
    if (/^No episode\b|not found/i.test(text)) return null;
    throw new z.errors.Error(text || 'The Chain of Thought server reported an error.', 'ToolError', response.status);
  }
  return JSON.parse(text);
};

module.exports = { MCP_URL, parseBody, callTool };
