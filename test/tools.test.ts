import { afterAll, beforeAll, expect, it } from "vitest";
import { generateSql } from "../scripts/build-sql.ts";
import {
  getEpisode,
  getTranscriptExcerpt,
  listEpisodes,
  searchEpisodes,
  searchTranscripts,
  ToolInputError,
} from "../src/tools.ts";
import { D1Shim, d1 } from "./helpers/d1-shim.ts";
import { files, manifest } from "./helpers/fixtures.ts";

let shim: D1Shim;
beforeAll(async () => {
  shim = new D1Shim();
  await shim.exec(await generateSql(manifest(), files, {
    now: "2026-01-02T00:00:00.000Z",
  }));
});
afterAll(() => shim.close());

it("searches transcripts with URLs, guest strings and filters", async () => {
  const result = await searchTranscripts(d1(shim), { query: "portable memory", limit: 8 });
  expect(result.results[0]).toMatchObject({
    episode: 77,
    speaker: "Kimberly Logan",
    url: files[2].transcript[1].url,
    guests: ["Kimberly Logan"],
  });
  expect(result.results[0].cite).toContain(result.results[0].url);
  const filtered = await searchTranscripts(d1(shim), {
    query: "multi-agent", limit: 8, episode: 38,
  });
  expect(filtered.results.every(row => row.episode === 38)).toBe(true);
  const some = await searchTranscripts(d1(shim), { query: "memory database", limit: 8 });
  expect(some.results.some(row => row.match === "some_terms")).toBe(true);
  const long = await searchTranscripts(d1(shim), { query: "many words", limit: 8 });
  expect(long.results[0].snippet.length).toBeLessThanOrEqual(601);
  const missing = await searchTranscripts(d1(shim), {
    query: "memory", limit: 8, episode: 999,
  });
  expect(missing.results).toHaveLength(0);
  expect(missing.note).toContain("Episode 999");
});

it("filters passages by role and speaker before the candidate cap", async () => {
  const episode = structuredClone(files[0]);
  const base = episode.transcript[0];
  // 120 stronger host matches would fill the 100-candidate cap if the filter ran after it.
  const labels: [string, string][] = [
    ...Array.from({ length: 120 }, (_, i): [string, string] =>
      ["Conor Bronsdon", `Orbit orbit orbit take ${i}`]),
    ["CrewAI's João Moura", "One orbit mention among many other words from the guest today"],
    ["Ad Narrator", "One orbit mention among many other words from a narrator today"],
  ];
  episode.transcript = labels.map(([speaker, text], index) => ({
    ...base, index, speaker, text, url: `${episode.canonicalUrl}#t-${index}`,
  }));
  episode.segmentCount = episode.transcript.length;
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([episode]), [episode], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const search = async (extra: object) => (await searchTranscripts(d1(local), {
      query: "orbit", limit: 8, ...extra,
    })).results.map(row => [row.speaker, row.role]);
    expect(await search({ role: "guest" })).toEqual([["CrewAI's João Moura", "guest"]]);
    expect(await search({ role: "host" })).toEqual(
      Array.from({ length: 8 }, () => ["Conor Bronsdon", "host"]),
    );
    // Accents are optional, and a non-guest can still be found by name.
    expect(await search({ speaker: "Joao Moura" })).toEqual([["CrewAI's João Moura", "guest"]]);
    expect(await search({ speaker: "ad narrator" })).toEqual([["Ad Narrator", "other"]]);
    expect(await search({ speaker: "Joao Moura", role: "host" })).toEqual([]);
  } finally {
    local.close();
  }
});

it("finds a guest behind more narrator matches than the usual cap", async () => {
  const episode = structuredClone(files[0]);
  const base = episode.transcript[0];
  const labels: [string, string][] = [
    ...Array.from({ length: 120 }, (_, i): [string, string] =>
      ["Ad Narrator", `Orbit orbit orbit take ${i}`]),
    ["CrewAI's João Moura", "One orbit mention among many other words from the guest today"],
  ];
  episode.transcript = labels.map(([speaker, text], index) => ({
    ...base, index, speaker, text, url: `${episode.canonicalUrl}#t-${index}`,
  }));
  episode.segmentCount = episode.transcript.length;
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([episode]), [episode], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const found = await searchTranscripts(d1(local), { query: "orbit", limit: 8, role: "guest" });
    expect(found.results.map(row => row.speaker)).toEqual(["CrewAI's João Moura"]);
    // The narrator does say "orbit", so the note must not claim otherwise.
    const none = await searchTranscripts(d1(local), {
      query: "orbit", limit: 8, role: "guest", speaker: "Ad Narrator",
    });
    expect(none.results).toEqual([]);
    expect(none.note).toContain("No passage by that speaker matches these words with these filters.");
  } finally {
    local.close();
  }
});

it("reports an unknown or unusable speaker instead of a bare empty list", async () => {
  const missing = await searchTranscripts(d1(shim), {
    query: "memory", limit: 8, speaker: "Nobody Here",
  });
  expect(missing.results).toEqual([]);
  expect(missing.note).toContain("No passage by that speaker matches");
  for (const speaker of ['"*(', ""]) {
    await expect(searchTranscripts(d1(shim), { query: "memory", limit: 8, speaker }))
      .rejects.toBeInstanceOf(ToolInputError);
  }
  // FTS syntax in a name is quoted, not executed.
  await expect(searchTranscripts(d1(shim), {
    query: "memory", limit: 8, speaker: 'x") OR text : ("memory',
  })).resolves.toMatchObject({ results: [] });
});

it("marks sponsor reads in search results and excerpts", async () => {
  const episode = structuredClone(files[2]);
  episode.transcript[0].text = "(Sponsor read: Acme) Acme gives agents portable memory.";
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([episode]), [episode], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const found = await searchTranscripts(d1(local), { query: "portable memory", limit: 8 });
    expect(found.results.filter(row => "sponsor_read" in row).map(row => row.segment_index))
      .toEqual([0]);
    expect(found.note).toContain("paid ads");
    const excerpt = await getTranscriptExcerpt(d1(local), { episode: 77, before: 0, after: 1 });
    expect(excerpt.segments.map(row => "sponsor_read" in row)).toEqual([true, false]);
    expect(excerpt.note).toContain("paid ads");
    const clean = await getTranscriptExcerpt(d1(local), { episode: 77, at: "1", before: 0, after: 0 });
    expect(clean.note).not.toContain("paid ads");
  } finally {
    local.close();
  }
});

it("lists episodes newest first with paging and a season filter", async () => {
  const dated = files.map((file, i) => ({
    ...structuredClone(file), publishedAt: `2026-01-0${3 - i}`, season: i ? 2 : 1,
  }));
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest(dated), dated, {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const first = await listEpisodes(d1(local), { limit: 2, offset: 0 });
    // Date order, not episode-number order.
    expect(first.results.map(row => row.episode)).toEqual([2, 38]);
    expect(first).toMatchObject({ total: 3, has_more: true });
    const rest = await listEpisodes(d1(local), { limit: 2, offset: 2 });
    expect(rest.results.map(row => row.episode)).toEqual([77]);
    expect(rest.has_more).toBe(false);
    const season = await listEpisodes(d1(local), { limit: 10, offset: 0, season: 2 });
    expect(season.results.map(row => row.episode)).toEqual([38, 77]);
    expect(season.total).toBe(2);
  } finally {
    local.close();
  }
});

it("lists whether an episode has a transcript", async () => {
  const episode = structuredClone(files[0]);
  episode.transcript = [];
  episode.segmentCount = 0;
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([episode]), [episode], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    expect((await listEpisodes(d1(local), { limit: 1, offset: 0 })).results[0].has_transcript)
      .toBe(false);
  } finally {
    local.close();
  }
});

it("boosts matching episode metadata while keeping all-term hits before any-term hits", async () => {
  const first = structuredClone(files[0]);
  const second = structuredClone(files[2]);
  first.title = "A general conversation";
  first.summary = "A general conversation about software.";
  first.chapters = [];
  first.transcript = first.transcript.slice(0, 1);
  first.transcript[0].text = "Orbit engine builders discuss their work.";
  first.segmentCount = 1;
  second.title = "Orbit engine field guide";
  second.summary = "A guide to orbit engine systems.";
  second.chapters = [];
  second.transcript = second.transcript.slice(0, 1);
  second.transcript[0].text = "Orbit engine teams discuss their work.";
  second.segmentCount = 1;
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([first, second]), [first, second], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const passageOnly = local.sqlite.prepare(`
      SELECT s.episode FROM segments_fts
      JOIN segments s ON s.id = segments_fts.rowid
      WHERE segments_fts MATCH 'orbit engine'
      ORDER BY bm25(segments_fts, 1.0, 0.25)
    `).all() as { episode: number }[];
    expect(passageOnly.map(row => row.episode)).toEqual([2, 77]);
    const results = (await searchTranscripts(d1(local), {
      query: "orbit engine", limit: 2,
    })).results;
    expect(results.map(row => row.episode)).toEqual([77, 2]);
    expect(results.every(row => row.match === "all_terms")).toBe(true);
  } finally {
    local.close();
  }

  const mixed = (await searchTranscripts(d1(shim), {
    query: "portable memory", limit: 8,
  })).results;
  expect(mixed.some(row => row.match === "all_terms")).toBe(true);
  expect(mixed.some(row => row.match === "some_terms")).toBe(true);
  const firstAny = mixed.findIndex(row => row.match === "some_terms");
  expect(mixed.slice(firstAny).every(row => row.match === "some_terms")).toBe(true);
  expect(new Set(mixed.map(row => row.url)).size).toBe(mixed.length);
});

it("ranks what a guest said above their one-word replies", async () => {
  const episode = structuredClone(files[1]);
  const guest = episode.guests[0].name;
  const answer = "We trace every request through the pipeline because dashboards alone never "
    + "told us which step was slow, and the team stopped guessing once they could see it.";
  const texts = ["Yep.", "But", "Right.", answer, "So I", "Observability matters most when it "
    + "is part of how the team ships, not something bolted on after an outage happens."];
  episode.transcript = texts.map((text, index) => ({
    ...structuredClone(episode.transcript[0]),
    index, text, speaker: guest, url: `${episode.canonicalUrl}#t-${index}`,
  }));
  episode.segmentCount = texts.length;
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([episode]), [episode], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const byName = (await searchTranscripts(d1(local), { query: guest, limit: 2 })).results;
    expect(byName.map(row => row.segment_index).sort()).toEqual([3, 5]);

    const question = (await searchTranscripts(d1(local), {
      query: `What did ${guest} say about observability?`, limit: 2,
    })).results;
    expect(question[0]).toMatchObject({ segment_index: 5, match: "all_terms" });
    expect(question[1].segment_index).toBe(3);
  } finally {
    local.close();
  }
});

it("says when an episode has no transcript yet", async () => {
  const episode = structuredClone(files[1]);
  episode.transcript = [];
  episode.segmentCount = 0;
  episode.hasTranscript = false;
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([episode]), [episode], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const search = await searchTranscripts(d1(local), {
      query: "database", limit: 8, episode: episode.episode,
    });
    expect(search.results).toHaveLength(0);
    expect(search.note).toContain(`Episode ${episode.episode} has no transcript`);
    const metadata = await getEpisode(d1(local), { episode: episode.episode });
    expect(metadata.note).toContain("no transcript");
    expect(metadata.note).not.toContain("is on the episode page");
    await expect(getTranscriptExcerpt(d1(local), {
      episode: episode.episode, before: 2, after: 5,
    })).rejects.toThrow(/no transcript.*get_episode/u);
  } finally {
    local.close();
  }
});

it("collapses identical passages repeated across episodes", async () => {
  const repeated = files.map(file => {
    const copy = structuredClone(file);
    copy.transcript = copy.transcript.slice(0, 1);
    copy.transcript[0].text = "Portable memory for models and agents.";
    copy.segmentCount = 1;
    return copy;
  });
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest(repeated), repeated, {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const results = (await searchTranscripts(d1(local), {
      query: "portable memory", limit: 8,
    })).results;
    expect(results).toHaveLength(1);
    expect(local.preparedSql.filter(sql => sql.includes("segments_fts MATCH")))
      .toHaveLength(2);
    const start = local.preparedSql.length;
    const small = (await searchTranscripts(d1(local), {
      query: "portable memory", limit: 2,
    })).results;
    expect(small).toHaveLength(1);
    expect(local.preparedSql.slice(start).filter(sql => sql.includes("segments_fts MATCH")))
      .toHaveLength(1);
  } finally {
    local.close();
  }
});

it("searches episodes with folded diacritics and chapters", async () => {
  const results = (await searchEpisodes(d1(shim), { query: "Griciunas", limit: 8 })).results;
  expect(results[0]).toMatchObject({
    episode: 38,
    guests: ["Aurimas Griciūnas (SwirlAI)"],
    matching_chapters: [],
  });
  const chapters = (await searchEpisodes(d1(shim), { query: "multi-agent", limit: 8 }))
    .results.find(row => row.episode === 2)?.matching_chapters;
  expect(chapters).toEqual([{ time: "0:00", label: "Multi-agent teams" }]);
  const guide = (await searchEpisodes(d1(shim), { query: "a guide to evals", limit: 8 }))
    .results;
  expect(guide.every(row => row.matching_chapters.length === 0)).toBe(true);
});

it("matches chapters on content words with boundaries rather than stop words", async () => {
  const episode = structuredClone(files[0]);
  episode.title = "A guide to evals";
  episode.chapters = [
    { time: "0:00", seconds: 0, label: "How to use models" },
    { time: "0:10", seconds: 10, label: "Evaluations in practice" },
    { time: "0:20", seconds: 20, label: "Evals for agents" },
  ];
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([episode]), [episode], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    const result = (await searchEpisodes(d1(local), { query: "a guide to evals", limit: 8 }))
      .results[0];
    expect(result.matching_chapters).toEqual([
      { time: "0:20", label: "Evals for agents" },
    ]);
  } finally {
    local.close();
  }
});

it("runs one FTS query for one search term in each search tool", async () => {
  const start = shim.preparedSql.length;
  await searchTranscripts(d1(shim), { query: "memory", limit: 8 });
  expect(shim.preparedSql.slice(start).filter(sql => sql.includes("segments_fts MATCH")))
    .toHaveLength(1);
  const next = shim.preparedSql.length;
  await searchEpisodes(d1(shim), { query: "memory", limit: 8 });
  expect(shim.preparedSql.slice(next).filter(sql => sql.includes("episodes_fts MATCH")))
    .toHaveLength(1);
});

it("rejects filler-only searches before preparing a D1 query", async () => {
  const start = shim.preparedSql.length;
  for (const search of [searchTranscripts, searchEpisodes]) {
    await expect(search(d1(shim), { query: "like know yeah", limit: 8 }))
      .rejects.toThrow(/no searchable words.*specific topic/u);
  }
  expect(shim.preparedSql).toHaveLength(start);
});

it("limits FTS candidates before joins and skips fill when all terms fill the limit", async () => {
  const start = shim.preparedSql.length;
  await searchTranscripts(d1(shim), { query: "portable memory", limit: 1 });
  const statements = shim.preparedSql.slice(start);
  expect(statements.filter(sql => sql.includes("segments_fts MATCH"))).toHaveLength(1);
  expect(statements[0]).toMatch(/WITH hits AS MATERIALIZED[\s\S]*ORDER BY score LIMIT \?/u);
  const next = shim.preparedSql.length;
  await searchEpisodes(d1(shim), { query: "portable memory", limit: 1 });
  expect(shim.preparedSql.slice(next).filter(sql => sql.includes("episodes_fts MATCH")))
    .toHaveLength(1);
});

it("does not throw when stored chapters have a missing label", async () => {
  shim.sqlite.prepare("UPDATE episodes SET chapters_json = ? WHERE episode = 2")
    .run('[{"time":"0:00","seconds":0}]');
  const result = await searchEpisodes(d1(shim), { query: "multi-agent", limit: 8 });
  expect(result.results.find(row => row.episode === 2)?.matching_chapters).toEqual([]);
});

it("names the missing lookup when get_episode gets a number and a slug", async () => {
  // Both exist but differ: a real mismatch.
  await expect(getEpisode(d1(shim), { episode: 2, slug: files[2].slug }))
    .rejects.toThrow(new ToolInputError(
      "The episode number and slug refer to different episodes.",
    ));
  // The number exists, the slug matches nothing.
  await expect(getEpisode(d1(shim), { episode: 2, slug: "example-missing-slug" }))
    .rejects.toThrow(new ToolInputError("No episode with slug example-missing-slug."));
  // The slug exists, the number matches nothing.
  await expect(getEpisode(d1(shim), { episode: 999, slug: files[0].slug }))
    .rejects.toThrow(new ToolInputError("No episode 999. Episodes run from 1 to 77."));
  // Neither matches: the number is reported first.
  await expect(getEpisode(d1(shim), { episode: 999, slug: "example-missing-slug" }))
    .rejects.toThrow(new ToolInputError("No episode 999. Episodes run from 1 to 77."));
  // Both name the same episode: success.
  expect((await getEpisode(d1(shim), { episode: 2, slug: files[0].slug })).episode).toBe(2);
});

it("returns episode metadata and bounded excerpt", async () => {
  const episode = await getEpisode(d1(shim), { slug: files[0].canonicalUrl });
  expect(episode).toMatchObject({
    episode: 2,
    duration: "37:39",
    guests: [{ name: "João Moura", company: "CrewAI" }],
  });
  const jsonUrl = `https://chainofthought.show/podcast/${files[0].slug}.json`;
  expect((await getEpisode(d1(shim), { slug: jsonUrl })).episode).toBe(2);
  await expect(getEpisode(d1(shim), { episode: 2, slug: files[2].slug }))
    .rejects.toThrow(/different episodes/u);

  const excerpt = await getTranscriptExcerpt(d1(shim), {
    episode: 77, at: "0:10", before: 1, after: 5,
  });
  expect(excerpt.anchor).toMatchObject({ segment_index: 1, time: "0:10" });
  expect(excerpt.segments).toHaveLength(3);
  expect(excerpt.segments[1].url).toBe(files[2].transcript[1].url);
  expect(excerpt.segments[2].text.length).toBeLessThanOrEqual(1500);
  expect(excerpt.has_more_before).toBe(false);
  expect(excerpt.has_more_after).toBe(false);

  const byIndex = await getTranscriptExcerpt(d1(shim), {
    episode: 77, at: "#t-2", before: 0, after: 0,
  });
  expect(byIndex.anchor.segment_index).toBe(2);
  expect(byIndex.has_more_before).toBe(true);
  expect(byIndex.has_more_after).toBe(false);
  await expect(getTranscriptExcerpt(d1(shim), {
    episode: 77, at: "99", before: 2, after: 5,
  })).rejects.toBeInstanceOf(ToolInputError);
  await expect(getEpisode(d1(shim), { episode: 999 }))
    .rejects.toThrow(/No episode 999/u);
  await expect(getEpisode(d1(shim), { slug: "https://" }))
    .rejects.toBeInstanceOf(ToolInputError);
});

it("resolves stored compound anchors and URLs without confusing them with indexes", async () => {
  const episode = structuredClone(files[2]);
  episode.transcript[1].url = `${episode.canonicalUrl}#t-0-1`;
  const local = new D1Shim();
  try {
    await local.exec(await generateSql(manifest([episode]), [episode], {
      now: "2026-01-02T00:00:00.000Z",
    }));
    for (const at of ["#t-0-1", "t-0-1", episode.transcript[1].url]) {
      const excerpt = await getTranscriptExcerpt(d1(local), {
        episode: 77, at, before: 0, after: 0,
      });
      expect(excerpt.anchor.segment_index).toBe(1);
      expect(excerpt.url).toBe(episode.transcript[1].url);
    }
    const byIndex = await getTranscriptExcerpt(d1(local), {
      episode: 77, at: "0", before: 0, after: 0,
    });
    expect(byIndex.anchor.segment_index).toBe(0);
    expect(byIndex.url).toBe(episode.transcript[0].url);
    await expect(getTranscriptExcerpt(d1(local), {
      episode: 77, at: files[0].transcript[1].url, before: 0, after: 0,
    })).rejects.toThrow(/does not belong to episode 77/u);
    await expect(getTranscriptExcerpt(d1(local), {
      episode: 77, at: "#t-99-1", before: 0, after: 0,
    })).rejects.toThrow(/No segment with anchor #t-99-1 in episode 77/u);
  } finally {
    local.close();
  }
});
