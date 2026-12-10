# Chain of Thought on Zapier

A [Zapier](https://zapier.com) integration for the [Chain of Thought](https://chainofthought.show) podcast archive. It uses the same public, read-only [MCP server](https://chainofthought.show/for-agents/) as the rest of this repo, so it needs no account or API key.

| Type | Key | What it does |
|---|---|---|
| Trigger | `new_episode` | Fires when a new episode is published. Polls `https://chainofthought.show/corpus.json` (all episodes, newest published first); Zapier dedupes by episode number. |
| Search | `find_episode` | Episodes matching a topic, guest, company, title or chapter (`search_episodes`). |
| Search | `find_transcript_passage` | Transcript passages, each with a link to that moment (`search_transcripts`). |
| Search | `get_episode` | One episode by number or URL, with summary, chapters and listen links (`get_episode`). |

## Develop

```sh
cd zapier
npm install
npm test                                   # unit tests (also run in CI)
npm run test:live                          # read-only calls to the live server (manual)
npx zapier-platform-cli@19.3.0 validate    # structure + Zapier's publishing checks
npx zapier-platform-cli@19.3.0 push        # needs `zapier-platform login` first
```

`.zapierapprc` links this folder to the registered integration. It holds the integration's id, not a credential. Login credentials live in `~/.zapierrc` and are never committed.

If `push` fails with "--allow-scripts is not allowed in project-scoped installs", your user `.npmrc` has an `allow-scripts` list. None of this integration's dependencies has an install script, so push with a temporary config instead: `NPM_CONFIG_USERCONFIG=/path/to/file-with-ignore-scripts=true npx zapier-platform-cli@19.3.0 push`.
