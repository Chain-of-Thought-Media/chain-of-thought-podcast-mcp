import { createHash } from "node:crypto";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { Client as LegacyClient } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StreamableHTTPClientTransport as LegacyTransport,
} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, it } from "vitest";
import { z } from "zod";
import worker from "../src/index.ts";
import { SKILL_MD, SKILL_URI } from "../src/skill.ts";
import { fakeExecutionContext } from "./helpers/context.ts";
import { D1Shim, d1 } from "./helpers/d1-shim.ts";

const env: Env = {
  DB: d1(new D1Shim()),
  CORPUS_BASE_URL: "https://chainofthought.show",
  REFRESH_ENABLED: "false",
  ALLOW_WORKERS_DEV: "false",
  MCP_HOSTNAMES: "",
  MCP_ORIGIN_HOSTNAMES: "",
};
const url = new URL("http://localhost/mcp");
// Real clients against the real Worker entry point, without a network.
const fetch = async (input: string | URL | Request, init?: RequestInit) => {
  const request = new Request(input, init);
  request.headers.set("host", "localhost");
  return worker.fetch(request, env, fakeExecutionContext());
};
const modern = async () => {
  const client = new Client(
    { name: "test", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } },
  );
  await client.connect(new StreamableHTTPClientTransport(url, { fetch }));
  return client;
};
const loose = z.looseObject({});

it("declares the Skills extension and lists the one skill", async () => {
  const client = await modern();
  expect(client.getNegotiatedProtocolVersion()).toBe("2026-07-28");
  expect(client.getServerCapabilities()).toMatchObject({
    extensions: { "io.modelcontextprotocol/skills": {} }, resources: {}, tools: {},
  });
  const listed = await client.request({ method: "skills/list", params: {} }, loose);
  expect(listed).toMatchObject({
    ttlMs: 0,
    cacheScope: "public",
    skills: [{
      uri: SKILL_URI,
      frontmatter: {
        name: "cite-chain-of-thought",
        description: expect.stringContaining("Find and cite what guests said"),
      },
    }],
  });
  const [skill] = listed.skills as { frontmatter: { name: string; description: string } }[];
  const { resources } = await client.listResources();
  expect(resources).toMatchObject([{ uri: SKILL_URI, ...skill.frontmatter }]);
  const got = await client.request({ method: "skills/get", params: { uri: SKILL_URI } }, loose);
  expect(got.skill).toEqual((listed.skills as unknown[])[0]);
  await client.close();
});

it("serves bytes that match the listed digest and size", async () => {
  const client = await modern();
  const { skill } = await client.request(
    { method: "skills/get", params: { uri: SKILL_URI } }, loose,
  ) as { skill: { resources: unknown[] } };
  const { contents } = await client.readResource({ uri: SKILL_URI });
  const text = (contents[0] as { text: string }).text;
  expect(text).toBe(SKILL_MD);
  expect(skill.resources).toEqual([{
    uri: SKILL_URI,
    digest: `sha256:${createHash("sha256").update(text).digest("hex")}`,
    size: Buffer.byteLength(text),
  }]);
  await client.close();
});

it("rejects an unknown skill and an unknown cursor as invalid params", async () => {
  const client = await modern();
  await expect(client.request(
    { method: "skills/get", params: { uri: "skill://other/SKILL.md" } }, loose,
  )).rejects.toMatchObject({ code: -32602 });
  await expect(client.request({ method: "skills/list", params: { cursor: "x" } }, loose))
    .rejects.toMatchObject({ code: -32602 });
  await client.close();
});

const TOOLS = [
  ["search_transcripts", ["query", "limit", "episode", "role", "speaker"]],
  ["search_episodes", ["query", "limit"]],
  ["list_episodes", ["limit", "offset", "season"]],
  ["get_episode", ["episode", "slug"]],
  ["get_transcript_excerpt", ["episode", "at", "before", "after"]],
];

it("keeps the same tools and arguments for a legacy client, which can read the skill as a resource", async () => {
  const client = new LegacyClient({ name: "test-legacy", version: "1.0.0" });
  await client.connect(new LegacyTransport(url, { fetch }));
  const { tools } = await client.listTools();
  expect(tools.map(tool => [tool.name, Object.keys(tool.inputSchema.properties ?? {})])).toEqual(TOOLS);
  expect((await client.listResources()).resources.map(item => item.uri)).toEqual([SKILL_URI]);
  const { contents } = await client.readResource({ uri: SKILL_URI });
  expect(contents[0]).toMatchObject({ text: SKILL_MD, mimeType: "text/markdown" });
  await client.close();
});
