# Session state format

`STATE.md` is a transparent record of **this build’s** cost and time. It is not a
benchmark and not a promise about future sessions.

## Fields

| Field | Source |
| --- | --- |
| Project / version | `package.json` and the Git tag/commit. |
| Session started | `session_v2.time_created` (UTC) and local offset. |
| State snapshot | `session_v2.time_updated` at the moment the file was written. |
| Wall-clock elapsed | snapshot − start. Includes thinking, tools, npm install, browser QA, and network time. |
| Agent | OpenCode version from `session_v2.version`. |
| Provider / model | `session_v2.model` JSON (provider + model ID). |
| Session ID | `ses_…`; also in `~/.local/share/opencode/log/opencode.log`. |
| Token buckets | `tokens_input`, `tokens_output`, `tokens_reasoning`, `tokens_cache_read`, `tokens_cache_write`. |
| Raw total | sum of the five buckets. |
| Cost | `session_v2.cost` (provider-reported; may be zero if pricing is not applied). |
| Tests | `npm test` and `npm run smoke` output. |
| Lines | `wc -l` over `src`, `server`, `shared`, and Markdown docs. |
| Repos | app URL + skill backup URL. |

## Query (OpenCode 2.4.x)

```bash
sqlite3 -readonly ~/.local/share/opencode/opencode.db "
SELECT id, title, version, model, cost,
       tokens_input, tokens_output, tokens_reasoning,
       tokens_cache_read, tokens_cache_write,
       datetime(time_created/1000,'unixepoch') AS created_utc,
       datetime(time_updated/1000,'unixepoch') AS updated_utc
FROM session_v2
WHERE id='ses_…';"
```

Older OpenCode builds used the `session` table with the same token columns. Check
`.tables` and use whichever exists.

## Caveats

- The session row updates after each model step. A snapshot taken before the final
  message is slightly lower than the live total. Say so.
- Cache reads usually dominate the raw total. They are re-sent working context and
  are billed at a provider-specific discount; do not treat raw tokens as fresh
  generation.
- Cost is the provider’s number, not a calculation from list prices.
- Time is wall-clock, including waits for network, npm, Chrome, and CI. It is not
  pure coding time.
- Line counts drift after the snapshot; the repository is the source of truth.
- If the project is continued in another session, add a new section/row rather than
  rewriting the original measurement.

## Writing the file

Keep the headline table short, then add:

1. Token bucket table + explanation.
2. Phase timeline (local time) with concise milestones.
3. What shipped (features, tests, docs, repos).
4. Reproduction SQL.
5. Caveats.
6. Credits (OpenCode + model + skill repo).

Do not include secrets, private prompts, or raw logs.
