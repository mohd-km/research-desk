# Deep Research Report Desk

A standalone, report-first research workspace for reading structured visual reports, asking follow-up questions, merging overlapping reports without data loss, and promoting validated findings into a build project.

Live showcase: [https://desk.mohammed-km.in](https://desk.mohammed-km.in) | Portfolio: [https://www.mohammed-km.in/projects](https://www.mohammed-km.in/projects)

## Quickstart

Requires Node 22 or later. Install dependencies, build the frontend, and launch demo mode with zero API keys:

```sh
npm install
npm run build
npm run demo
```

Open `http://127.0.0.1:3000` in your browser. Demo mode loads fictional sample reports and simulated responses so you can explore the full workspace offline.

For live research with your own providers:

```sh
cp .env.example .env
npm run setup
npm run build
npm start
```

The server binds to `127.0.0.1` only and has no built-in sign-in. Keep it private on loopback or behind an authenticated tunnel. Your `.env` and `data/` stay local and are ignored by Git.

Run the test suite at any time:

```sh
npm test
```

## Configuration

Copy `.env.example` to `.env` and set only the variables you need. Every variable below is optional unless you enable that specific provider or bridge:

| Variable | Default | Purpose |
|---|---|---|
| `PROVIDER_ORDER` | `claude,codex,gemini,openai,ollama` | Comma-separated failover order across coding CLIs (`claude`, `codex`, `gemini-cli`) and APIs (`openai`, `anthropic`, `gemini`, `ollama`). |
| `LLM_PROVIDER` | unset | Legacy single-provider selector used when `PROVIDER_ORDER` is unset (`openai`, `anthropic`, `gemini`, `ollama`, or `cli`). |
| `LLM_CLI` | unset | CLI binary name when `LLM_PROVIDER=cli`. |
| `OPENAI_API_KEY` | unset | API key for OpenAI provider calls. |
| `ANTHROPIC_API_KEY` | unset | API key for Anthropic API provider calls (`claude` uses the Claude CLI; `anthropic` uses the API). |
| `GEMINI_API_KEY` | unset | API key for Gemini calls and fast report Q&A. Without it, `gemini` falls back to the Gemini CLI. |
| `GEMINI_QA_MODEL` | `gemini-3.5-flash-lite` | Model override for direct report Q&A via Gemini. |
| `FAST_MODEL` | provider default | Model override for Fast tier runs. |
| `THINK_MODEL` | provider default | Model override for Think tier runs. |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Local Ollama endpoint. |
| `PORT` | `3000` | Loopback HTTP port for the web app. |
| `NODES_CONFIG` | unset | Path to `nodes.json` (copied from `nodes.example.json`) for remote worker dispatch. |
| `REMOTE_MIN_FREE_BYTES` | `0` | Minimum free RAM in bytes required before dispatching a deep job to a remote worker. |
| `WORKER_TOKEN` | unset | Shared bearer secret for `npm run worker`. Use HTTPS outside loopback. |
| `WORKER_HOST` | `127.0.0.1` | Bind host for the optional worker process. |
| `WORKER_PORT` | `8787` | Bind port for the optional worker process. |
| `WORKER_CONCURRENCY` | `1` | Maximum concurrent deep research jobs on a worker node. |
| `LOCAL_HUB_DIR` | unset | Optional absolute path to a shared local task board directory for cross-app handoffs. |
| `BUILD_PIPELINE_URL` | unset | Optional Build Pipeline URL (`https://` or loopback `http://`) for 1-tap promote-to-project delivery. |
| `RESEARCH_TOPICS` | built-in starter list | Optional comma-separated topic suggestions. Reports still accept any custom topic. |

## Core capabilities

### 1. Visual Report Spec renderer (`frontend/visual-report.js`)

Reports open in a visual-only default layout (`layout: 'visual'`) built by an isomorphic renderer with zero browser-only globals, so the same module runs in the browser, in Node unit tests, and in server-side PDF pipelines:

- **Executive "In short" cards** and **whole-number KPI tiles** at the top of the report.
- **Inline SVG charts** (bar and line charts) and **node-edge flow diagrams**.
- **Auto-visualised tables**: numeric tables convert automatically into inline SVG charts with a collapsible "Show the data" table below; range cells chart at their low end and label that clearly in the title.
- **LaTeX maths support**: inline `$...$` and display `$$...$$` expressions render cleanly with a pluggable `math` hook for KaTeX or MathJax.
- **Lazy asset loading**: images and SVG data figures emit `loading="lazy" decoding="async"` by default and reject unsafe URL schemes.
- **1-tap PDF/Report toggle**: switches between reading layout (`data-view="report"`) and print-ready A4 page flow (`data-view="pdf"`) in one click. Existing reports map 1-to-1 via `specFromMarkdown()` and `GET /api/reports/:id/spec`.

### 2. Lossless report merging and 1-tap promote-to-project

- **Lossless merge (`frontend/report-merge.js`, `POST /api/reports/merge`)**: combine 2 to 10 overlapping reports into a single report while leaving the originals untouched. Every non-empty paragraph, list item, table row, and figure from every input is preserved and verified by `verifyLossless()`. Exact duplicates (after whitespace and case normalisation) fold together, matching tables merge row by row, evidence sections stay at the end, and report threads interleave chronologically with source provenance.
- **1-tap promote-to-project (`server/promote.js`, `POST /api/reports/:id/promote`)**: extracts a structured project brief (`name`, `idea`, `tasks`, and source report reference) from any report. Delivers directly to `BUILD_PIPELINE_URL` when configured, queues a build task in `LOCAL_HUB_DIR` when shared hub mode is active, or returns the ready brief cleanly when running completely standalone.

### 3. Single-tab Reports workspace and Input Engine

- **3-column desktop card grid** (2 columns on tablet, 1 column on mobile) with search, sort (`latest updated`, `name a-z`), glowing-dot status pills (`all`, `draft`, `pinned`), editable topic suggestions, and custom accessible confirmation modals.
- **Ask | Modify composer**: `Auto` default with a compact 2-tap popover for **Mode** (`Auto`, `Fast`, `Think`) and **Node** (`Auto`, `Cloud`, `PC`), universal **Stop** button (`AbortController` + `POST /api/reports/:id/thread/stop`), and strict per-report `scopeKey` (`research:<reportId>`) isolation so discussions never bleed across reports.

## Standalone use and ecosystem interconnectivity

Research Desk runs 100% standalone on localhost with zero external services required. When you want a wider personal stack, it connects cleanly with sibling open-source tools in the [Digital Brain Architecture](https://brain.mohammed-km.in):

- **[Memory Hub](https://github.com/mohd-km/memory-hub)** ([https://hub.mohammed-km.in](https://hub.mohammed-km.in)): shares the `LOCAL_HUB_DIR` task board so research tasks flow from Memory Hub into new report drafts and finished reports route back into project queues.
- **[Input Engine](https://github.com/mohd-km/input-engine)** ([https://input.mohammed-km.in](https://input.mohammed-km.in)): shares the composer contract (`Auto` default, opt-in `Fast`/`Think` and `Cloud`/`PC`, universal Stop, and `scopeKey` isolation).
- **[Agent Council](https://github.com/mohd-km/agent-council)** ([https://council.mohammed-km.in](https://council.mohammed-km.in)): feeds multi-specialist debate outputs and signed decision receipts into structured visual reports for review and archival.
- **[Multi-Node Agent Engine](https://github.com/mohd-km/agent-engine)** ([https://engine.mohammed-km.in](https://engine.mohammed-km.in)): provides multi-provider failover and remote PC or cloud compute workers for deep research runs.
- **[Software Build Pipeline](https://github.com/mohd-km/build-pipeline)** ([https://builder.mohammed-km.in](https://builder.mohammed-km.in)): receives 1-tap promoted research briefs via `BUILD_PIPELINE_URL` or `LOCAL_HUB_DIR`.
- **[Agent Intent Router](https://github.com/mohd-km/agent-intent-router)** ([https://router.mohammed-km.in](https://router.mohammed-km.in)): classifies incoming requests deterministically before routing research queries to the desk.
- **[Telegram Agent Control Desk](https://github.com/mohd-km/telegram-agent)** ([https://telegram.mohammed-km.in](https://telegram.mohammed-km.in)) *(optional standalone)*: independent mobile control front door if you want phone briefings and approvals without changing how Research Desk runs locally.

## Providers, failover, and optional cloud worker

Set `PROVIDER_ORDER` in `.env` to a comma-separated list such as `claude,codex,gemini,openai,ollama`. The engine tries each provider in order until one succeeds and skips rate-limited providers until their cooldown expires. The engine does not include an autonomous browsing tool; it instructs providers to separate evidence from inference and avoid invented citations, so verify cited sources directly.

To offload deep runs to a second machine, install this repo on the worker host, set `WORKER_TOKEN` in `.env`, and run `npm run worker`. Put the worker behind an authenticated HTTPS reverse proxy. On the app machine, copy `nodes.example.json` to `nodes.json`, point `NODES_CONFIG=nodes.json` in `.env`, and set `REMOTE_MIN_FREE_BYTES` if you want a free-RAM floor before remote dispatch. If no worker has capacity, the job runs locally.

## Visual flow

![Desktop preview](docs/screenshot-desktop.png)

```mermaid
flowchart LR
  A[Topic or Question] --> B[Deep Research Report Desk]
  B --> C[Local CLI / Multi-Provider Failover / Cloud Worker]
  C --> D[Visual Report Spec + Inline SVG Charts]
  D --> E[Ask, Modify, or Lossless Merge]
  D --> F[1-Tap PDF Toggle or Promote to Project]
```

## Part of the Digital Brain Architecture

Start with the full system map at [https://brain.mohammed-km.in](https://brain.mohammed-km.in). The Digital Brain is a portable structured knowledge workspace synced across your PC and optional cloud nodes, operated by your coding agents. Every repository below installs standalone in two minutes and connects cleanly around shared local contracts:

| Component | Role in the stack | Live Showcase | Open-Source Repo |
|---|---|---|---|
| **Digital Brain Architecture** | Core portable knowledge workspace, routing, and dual-platform architecture | [https://brain.mohammed-km.in](https://brain.mohammed-km.in) | System architecture |
| **Deep Research Report Desk** **(this repo)** | Visual Report Spec reader, lossless merging, and 1-tap promote-to-project | [https://desk.mohammed-km.in](https://desk.mohammed-km.in) | [https://github.com/mohd-km/research-desk](https://github.com/mohd-km/research-desk) |
| **Personal Agent Memory Hub** | Daily hub for tasks, inline approvals, and multi-agent job tracking | [https://hub.mohammed-km.in](https://hub.mohammed-km.in) | [https://github.com/mohd-km/memory-hub](https://github.com/mohd-km/memory-hub) |
| **Input Engine** | Shared composer contract with mode routing, attachments, and universal Stop | [https://input.mohammed-km.in](https://input.mohammed-km.in) | [https://github.com/mohd-km/input-engine](https://github.com/mohd-km/input-engine) |
| **Agent Council** | Multi-agent specialist debate runtime with adaptive swarms and signed receipts | [https://council.mohammed-km.in](https://council.mohammed-km.in) | [https://github.com/mohd-km/agent-council](https://github.com/mohd-km/agent-council) |
| **Multi-Node Agent Engine** | Multi-provider failover and PC plus cloud compute worker routing | [https://engine.mohammed-km.in](https://engine.mohammed-km.in) | [https://github.com/mohd-km/agent-engine](https://github.com/mohd-km/agent-engine) |
| **Software Build Pipeline** | Staged Idea to Spec to Approve to Build to Verify cockpit for software projects | [https://builder.mohammed-km.in](https://builder.mohammed-km.in) | [https://github.com/mohd-km/build-pipeline](https://github.com/mohd-km/build-pipeline) |
| **Telegram Agent Control Desk** *(optional standalone)* | Independent mobile chat front door with allowlist auth and inline approvals | [https://telegram.mohammed-km.in](https://telegram.mohammed-km.in) | [https://github.com/mohd-km/telegram-agent](https://github.com/mohd-km/telegram-agent) |

## License

MIT
