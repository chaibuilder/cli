# CLI Telemetry — Enhancements & Roadmap

Possible improvements to the ChaiBuilder CLI telemetry (CLI events, the
`/in/cli/track` ingestion endpoint, and PostHog dashboards).

**Priority:** P0 (go-live) · P1 (high) · P2 (nice) · P3 (later).
**Effort:** S (hours) · M (a day) · L (multi-day).

---

## Current state

- CLI emits `cmd:step:action[:result]` events for `create`, `new`, `switch`
  (e.g. `create:db_migration:finish:error`).
- Collected: `os`, `cli_version`, per-run anonymous `distinct_id`/`run_id`,
  event properties (`template`, `error_type`, redacted `error`).
- First-run notice + opt-out (`DO_NOT_TRACK`, `CHAIBUILDER_TELEMETRY_DISABLED`).
- Endpoint `POST /in/cli/track` (zod-validated, body-size cap) forwards to PostHog
  after the response. Never blocks or crashes the CLI.
- **Not live yet:** endpoint PR unmerged; prod PostHog key not set.

---

## 0. Go-live checklist (P0)

| Item | Effort |
|---|---|
| Merge the endpoint PR (`cbpl` #104) and deploy | S |
| Set `POSTHOG_API_KEY` + `POSTHOG_HOST` in prod Vercel (cbpl) | S |
| Merge CLI telemetry PR (`cli` #8), publish the CLI | S |
| Merge `new`/`switch` PR (`cli` #9) after #8 | S |
| Delete/exclude seed test events in PostHog (`seed-*` distinct_ids) | S |

---

## 1. Event data & schema

**Status:** 1.1–1.5 ✅ implemented (see "Implemented — 1.1–1.5" below). 1.6–1.7 pending.

| # | Enhancement | Why | P / Effort |
|---|---|---|---|
| 1.1 ✅ | **Structured error `code`** on `*:finish:error` (e.g. `MIGRATION_FAILED`, `TEMPLATE_DOWNLOAD_FAILED`) | Break down failures by a clean enum instead of the redacted free-text `error`; no PII risk | P1 / S |
| 1.2 ✅ | **Persistent anonymous id** (write a UUID once to `~/.config/chaibuilder/id`, reuse) | Distinguish unique machines from repeat runs; today `distinct_id` is per-run, so "users" == "runs" | P1 / S |
| 1.3 ✅ | **CI detection** (`is_ci` from `process.env.CI`) | Segment automated/CI runs from real developers | P2 / S |
| 1.4 ✅ | **Command-outcome event** (`create:done` / `create:failed`) | One event for success-rate queries without a multi-step funnel | P2 / S |
| 1.5 ✅ | **Step durations** | The redesign dropped `duration_ms`. Either rely on funnel "time between steps", or re-add a `duration_ms` on finish events | P2 / S |
| 1.6 | **Optional safe dimensions** (`packageManager`, `db: local\|remote`, `node`, `arch`) | Richer segmentation — currently intentionally OS-only; revisit with Suraj | P2 / S |
| 1.7 | **Homepage source** (`remote` vs bundled `fallback`) on seed | Know how often the remote homepage fetch fails | P3 / S |

### Implemented — 1.1–1.5

- **1.1 error codes** — every `*:finish:error` now carries a stable `code` (`errorCode(step)`: `MIGRATION_FAILED`, `TEMPLATE_DOWNLOAD_FAILED`, else `<STEP>_FAILED`). `check-env` keeps its own `INVALID_ENV` / `MISSING_ENV_FILE`.
- **1.2 persistent id** — `distinct_id` is now a UUID persisted once to `~/.config/chaibuilder/id` (best-effort, never throws); `run_id` stays per-run. Skipped entirely when the user has opted out.
- **1.3 CI detection** — `is_ci` rides in `properties` on every event (`CI`, `GITHUB_ACTIONS`, `GITLAB_CI`, `CIRCLECI`, `TRAVIS`, `BUILDKITE`, `TF_BUILD`, `JENKINS_URL`).
- **1.4 command outcome** — one terminal event per run: `create|new|switch|check_env` × `:done` / `:failed`. Suppressed on user cancel. `switch:done` also carries `changed: true|false`.
- **1.5 durations** — `duration_ms` on every step `*:finish:*` and on the outcome event.

**No endpoint change required:** `distinct_id`/`run_id` are existing top-level fields (values only changed); `is_ci`, `code`, `duration_ms` ride inside `properties`, which the endpoint forwards to PostHog wholesale.

### Implemented — phase 2 (robustness, endpoint, debug)

- **2.5 redaction hardening** — key=value credentials (incl. `FOO_SECRET=`), Bearer tokens, prefixed keys (`ghp_`/`sk-`/`AKIA`/`xox…`), more URL schemes; + a fuzz test.
- **3.2 www endpoint** — default is `https://www.chaibuilder.com/in/cli/track` (skips the 308 hop; verified non-www 308→www and www responds directly).
- **3.6 retry queue** — failed sends persist to `telemetry-queue.jsonl` (capped 50) and drain + resend on the next run (transient/5xx only; 4xx dropped).
- **6.1 `CHAIBUILDER_TELEMETRY_DEBUG`** — echoes each event to stderr.

**Deliberately not done — consent UI (2.1 / 2.2 / 2.3 / 2.4):** telemetry is anonymous, so there is no first-run notice, no `telemetry` subcommand, and no persisted config opt-out. Opt-out is env-only: `DO_NOT_TRACK=1` or `CHAIBUILDER_TELEMETRY_DISABLED=1`.

**N/A — 1.7 homepage source:** the CLI has no remote homepage fetch (the first page always uses bundled `DEFAULT_BLOCKS`), so there's no remote-vs-fallback to segment. Revisit only if a remote homepage fetch is added.

**Still not in this repo:** 3.1 batching / 3.3 rate-limit / 3.4 geo (cbpl endpoint), 4.x dashboards (PostHog UI), 5.2/5.4 CI (cli-e2e has no remote), 1.6 extra dimensions (needs a data-scope decision), 3.5 posthog-node (would bypass the server-side endpoint — not recommended).

---

## 2. Privacy & consent

| # | Enhancement | Why | P / Effort |
|---|---|---|---|
| 2.1 | **`telemetry` subcommand** (`status` / `enable` / `disable`) | Let users manage telemetry without env vars; persist the choice | P1 / S |
| 2.2 | **Persist opt-out** to the config file | Today opt-out is env-only; persist a disabled flag so it sticks | P1 / S |
| 2.3 | **Notify-only first run** (don't collect on the very first run) | Stricter consent — the run where the notice first appears sends nothing | P2 / S |
| 2.4 | **Public "what we collect" page** linked from the notice | Transparency; standard for CLI telemetry | P2 / S |
| 2.5 | **Redaction hardening + fuzz tests** | Expand patterns (short tokens, connection strings), add property-based tests | P2 / M |

---

## 3. Endpoint & infrastructure

| # | Enhancement | Why | P / Effort |
|---|---|---|---|
| 3.1 | **Batch events per run** (buffer, send once via PostHog `/batch`) | ~13 POSTs/run → 1; less overhead and fewer dropped events at exit | P1 / M |
| 3.2 | **Point CLI at `www.chaibuilder.com`** (or add a non-www route) | Avoid the `chaibuilder.com` → `www` 308 hop on every event | P2 / S |
| 3.3 | **Basic rate limiting / abuse guard** on the endpoint | It's public + unauthenticated; cap per-IP | P2 / M |
| 3.4 | **Geo/country** (forward client `$ip`) | Where are users? — privacy trade-off, gate behind the notice | P2 / S |
| 3.5 | **`posthog-node` SDK** instead of raw fetch | Built-in batching/retries/flush | P3 / S |
| 3.6 | **Retry/queue failed sends** (persist, retry next run) | Recover events lost to transient network failures | P3 / M |

---

## 4. Dashboards & analysis (PostHog)

| # | Enhancement | Why | P / Effort |
|---|---|---|---|
| 4.1 | **Core tiles** — success funnel, create step funnel, failures-by-step, runs/day, OS, CLI version, new/switch usage | The base dashboard (in progress) | P0 / S |
| 4.2 | **Exclude seed/test distinct_ids** from all tiles | Keep metrics clean once real data flows | P0 / S |
| 4.3 | **Alerts** — success-rate drop / failure spike → Slack/email | Catch regressions in the wild fast | P1 / S |
| 4.4 | **Failure-reason table** (once 1.1 lands) — breakdown by `code` | Actionable "why installs/migrations fail" | P1 / S |
| 4.5 | **CLI-version adoption cohort** | Track migration off broken/old versions | P2 / S |
| 4.6 | **Weekly digest / subscription** | Passive visibility for the team | P2 / S |

---

## 5. Testing & CI

| # | Enhancement | Why | P / Effort |
|---|---|---|---|
| 5.1 | **`cli-e2e` telemetry assertions** (run against a mock endpoint, assert emitted events) | Guard the event contract end-to-end | P1 / M |
| 5.2 | **`cli-e2e` in CI** (GitHub Actions on PRs) | Auto-run create/new/switch on every change | P1 / M |
| 5.3 | **Error + remote-DB scenarios** in `cli-e2e` | Cover failure paths + libSQL/Turso, not just the happy path | P2 / M |
| 5.4 | **Cross-platform e2e** (Windows/Linux runners) | Catch path/PM issues per-OS | P3 / L |

---

## 6. CLI UX / observability

| # | Enhancement | Why | P / Effort |
|---|---|---|---|
| 6.1 | **`CHAIBUILDER_TELEMETRY_DEBUG`** — print events to stderr | Debug what's emitted without a server | P2 / S |
| 6.2 | **Telemetry on remaining commands** (`check-env`, future ones) | Full coverage as the CLI grows | P2 / S |
| 6.3 | **Event sampling** (if volume ever gets large) | Cost/volume control | P3 / S |

---

## Suggested first slice (post go-live)

1. **1.1 structured error codes** + **4.4 failure table** — turns the dashboard from "how many fail" into "why they fail."
2. **1.2 persistent id** — real unique-user counts.
3. **2.1 telemetry subcommand** + **2.2 persist opt-out** — proper user control.
4. **5.1 / 5.2 e2e telemetry + CI** — lock the contract.
5. **3.1 batching** — efficiency once volume is real.
