# Deep Research Report Desk

A workspace for reading research reports with inline charts, asking follow-up questions and revising or exporting reports.

The standalone edition grew out of the research workspace in the [Digital Brain project](https://brain.mohammed-km.in).

[Try the demo](https://desk.mohammed-km.in) · [Mohammed KM Projects](https://www.mohammed-km.in/projects)

## Try it

Install dependencies, then run `npm run demo`. Demo mode uses fictional sample reports and needs no API keys. For regular use, run `npm run setup`, `npm run build`, then `npm start`.

The app listens on loopback and has no built-in sign-in. Keep it private. Do not expose it directly to the internet. Your `.env` and `data/` stay on your machine and are ignored by Git.

## Single-tab Reports workspace & reader

The workspace opens directly into a single-tab **Reports** view with a serif header, report count badge, and a circular **+** button that opens the centered **New report** modal (including a yellow **Brainstorm** button to start a draft brief, file attachments, **Brief / Deep** depth, **Auto / Fast / Think** mode, **Auto / Cloud / PC** compute node, and the canonical 9-tag topic selector).

Filter and scan reports with the wide search box, compact lowercase sort (`latest updated`, `name a-z`), and single-row glowing-dot pills (`all`, `draft`, `pinned`, plus a topic dropdown using the 9-tag canon: `tools`, `computing & ai`, `physics & energy`, `economics`, `psychology`, `biology`, `math & logic`, `industry`, `history`). Desktop displays a 3-column card grid (2 columns on tablet, 1 on phone). Drafts stay out of the main list and appear only when `draft` is selected. Each card shows a serif title, glowing lowercase topic pill, short summary, `Updated` pill, three square icon actions (Read, Pin, Download), and a monochrome `...` menu with custom in-app confirmation modals (zero native browser dialogs) for saving offline/PDF, downloading Markdown, turning into a draft, or deleting.

Inside a report, the sticky locked header includes a segregated section-jump TOC pill bar and a monochrome `...` menu. Any `Sources`, `References`, or `Evidence` section is separated into a **Sources & evidence** boundary at the bottom of the report.

## Option A Input Engine (Ask | Modify, Isolated Scopes & Stop)

At the bottom of the reader, a centered **Ask | Modify** pill toggle sits beside the **Option A** routing trigger (`Auto` by default, with 2-tap opt-in for `Mode`: `Auto` | `Fast` | `Think` and `Node`: `Auto` | `Cloud` | `PC`). Every report gets an isolated chat scope (`research:report:<id>`, following the `input-scope` pattern) so drafts, routing overrides, attachments, and threads never bleed across reports. **Ask** answers questions about the report (or helps sharpen a draft brief); **Modify** revises the Markdown report in place. A live **Stop** button cancels any in-flight turn (`AbortController` + `POST /api/reports/:id/stop`), and **History** opens the full conversation with delivery ticks, swipe or button quoted replies, in-place Edit and Retry on the latest message, text file attachments, and a custom confirmation modal for clearing history (keeping the report and any applied edits).

With a server-side `GEMINI_API_KEY`, Ask sends the current report, question, and any quoted thread to the Gemini API for a short answer. Set `GEMINI_QA_MODEL` to override the default Flash-Lite model. Requests that need tools, edits, or a fallback go to the configured CLI agents in provider order. If the order has no CLI, the fallback is the Gemini CLI. The public demo uses sample responses.

## Providers and failover

Set `PROVIDER_ORDER` in `.env` to a comma-separated list such as `claude,codex,gemini,openai,ollama`. The app tries each in order until one succeeds. A rate-limited provider is skipped until its cooldown expires, using the provider's retry time when supplied. Cooldowns last for the running process. Set the API keys in `.env` for the providers you want to use, or sign in to a coding CLI first. Gemini uses its API if `GEMINI_API_KEY` is set and its CLI otherwise. Use `gemini-cli` to select the CLI explicitly. `anthropic` selects the Anthropic API; `claude` selects its CLI. Ollama must be running locally. Optional `FAST_MODEL` and `THINK_MODEL` override the default models.

The engine does not have a browsing tool. It asks providers to distinguish evidence from inference and avoid invented citations; check the resulting sources yourself.

## Optional cloud worker

On the worker machine, install the same project and configure its provider order and credentials. Set a strong `WORKER_TOKEN` in `.env`, then run `npm run worker`. The worker defaults to loopback port 8787 and one concurrent job. Configure `WORKER_HOST`, `WORKER_PORT` and `WORKER_CONCURRENCY` if needed. Put it behind an authenticated HTTPS reverse proxy for remote access; do not send the token over plain HTTP.

On the app machine, copy `nodes.example.json` to `nodes.json`, set its HTTPS URL and token environment variable name, and set `NODES_CONFIG=nodes.json` and the matching token in `.env`. Deep research checks worker health, free RAM and available slots before dispatch. Set `REMOTE_MIN_FREE_BYTES` to the required free RAM in bytes. If no worker has capacity, research runs locally. A dispatch error is reported rather than silently repeating a job that may already be running. Worker requests contain the research prompt, so only use nodes you trust.

## Test

Run `npm test`. The project requires Node 22 or later.


## Interactive prototype, screenshots & visual flow

Try the live browser prototype (zero setup, runs in your browser): [desk.mohammed-km.in](https://desk.mohammed-km.in)

![Desktop preview](docs/screenshot-desktop.png)

```mermaid
flowchart LR
  A[Topic or Question] --> B[Deep Research Report Desk]
  B --> C[Local Coding CLI / Multi-Provider Failover / Cloud Worker]
  C --> D[Structured Report + Inline SVG Charts]
  D --> E[Ask or Modify in Place]
  D --> F[Export Markdown / A4 PDF / Digital Brain]
```

## Interconnections with sibling Digital Brain tools

Each open-source repository runs independently on a single machine, and wires cleanly into sibling tools when you want a connected stack:

- **[Input Engine](https://github.com/mohd-km/input-engine)** ([desk](https://input.mohammed-km.in)): Shares the Option A routing UX (`Auto` + opt-in `Fast`/`Think` & `Cloud`/`PC`), `scopeKey` (`research:report:<id>`) chat isolation, `Stop` hook, and custom confirmation modals.
- **[Personal Agent Memory Hub](https://github.com/mohd-km/memory-hub)** ([demo](https://hub.mohammed-km.in)): Point both apps' `LOCAL_HUB_DIR` at the same folder to share the Local Hub task board, quick-task routing, and Idea Recommendation Engine across Memory, Research, and Build.
- **[Software Build Pipeline](https://github.com/mohd-km/build-pipeline)** ([demo](https://builder.mohammed-km.in)): Promote a finished research brief directly into a Build Pipeline project spec via shared `LOCAL_HUB_DIR` routing or copyable Markdown exports.
- **[Agent Intent Router](https://github.com/mohd-km/agent-intent-router)** ([demo](https://router.mohammed-km.in)): Routes incoming research questions and topic tags deterministically at zero LLM tokens before any report generation starts.

Start with the full system map: **[Digital Brain Architecture (brain.mohammed-km.in)](https://brain.mohammed-km.in)**

Think of the Digital Brain as the **DNA of your information**: a portable Markdown folder of memory, rules, and project context synced across your local PC and optional cloud servers, orchestrated by your coding agents (Claude Code, Codex, Gemini, Antigravity). Every repository below installs standalone on your PC in two minutes, and connects cleanly around a shared Digital Brain folder:

| Component | What it does in the system | Interactive Prototype | Open-Source Repo |
|---|---|---|---|
| **Digital Brain Architecture** | Core portable Markdown memory, routing, and dual-platform architecture | [brain.mohammed-km.in](https://brain.mohammed-km.in) | System architecture |
| **Multi-Node Agent Engine** | Routes work across local CLIs, API failover, and PC + cloud compute nodes | [engine.mohammed-km.in](https://engine.mohammed-km.in) | [mohd-km/agent-engine](https://github.com/mohd-km/agent-engine) |
| **Personal Agent Memory Hub** | Daily one-page hub for tasks, 5-type inline approvals, and multi-agent job tracking | [hub.mohammed-km.in](https://hub.mohammed-km.in) | [mohd-km/memory-hub](https://github.com/mohd-km/memory-hub) |
| **Deep Research Report Desk** **(this repo)** | Report-first research workspace with inline SVG charts to ingest new ideas into your brain | [desk.mohammed-km.in](https://desk.mohammed-km.in) | [mohd-km/research-desk](https://github.com/mohd-km/research-desk) |
| **Software Build Pipeline** | Staged Idea -> Spec -> Approve -> Build -> Verify cockpit for software projects | [builder.mohammed-km.in](https://builder.mohammed-km.in) | [mohd-km/build-pipeline](https://github.com/mohd-km/build-pipeline) |
| **Personal Network and People Graph** | Human-first personal CRM for circles, warm intro paths, meeting prep, and opportunities | [people.mohammed-km.in](https://people.mohammed-km.in) | [mohd-km/people-network](https://github.com/mohd-km/people-network) |
| **Telegram Agent Control Desk** | Mobile chat front door with allowlist auth, inline Approve/Decline buttons, and briefings | [telegram.mohammed-km.in](https://telegram.mohammed-km.in) | [mohd-km/telegram-agent](https://github.com/mohd-km/telegram-agent) |
| **Call Agent (Voice Agent Bridge)** | Three-lane PSTN phone assistant with owner, guest, and outbound lanes plus unified call + WhatsApp contact memory | [call.mohammed-km.in](https://call.mohammed-km.in) | [mohd-km/voice-agent-bridge](https://github.com/mohd-km/voice-agent-bridge) |
| **Live Voice Assistant** | Direct browser-to-ElevenLabs WebRTC orb with standing token pool prefetch, hardware AEC barge-in, and warm workers | [talk.mohammed-km.in](https://talk.mohammed-km.in) | [mohd-km/live-voice-assistant](https://github.com/mohd-km/live-voice-assistant) |

## License

MIT

## Local Hub, Ideas and callbacks

Open **Local Hub** to add and track short tasks. The destination app can move a
task between Waiting, Queued, Running and Failed, or mark it Done, or open its title in
that app's draft form. Opening a draft leaves submission to you. Choose a
destination explicitly or let Auto route by the task's verbs. Mixed or
unmatched tasks go to Memory when sharing is enabled.

The app keeps its own board by default. To share the board between compatible
local apps, create a directory for your user and point each app's
`LOCAL_HUB_DIR` at the same absolute path. Only task titles, routing fields,
statuses and callback request records are shared. Existing app workflows keep
their own storage and can run independently.

The **Ideas** lightbulb opens a batch of up to five suggestions. Select one to
fill the input, dismiss it to replenish the tray, or ask for five more. The local feed uses a finite catalog and
remembers issued suggestions across restarts and filters similar suggestions against the app’s current work. Split lines with Shift+Enter.
On a desktop keyboard, Enter submits. Ctrl+Enter or Command+Enter also submits.
Draft text stays in the browser tab until submission.

On a POSIX host, setting `LOCAL_HUB_DIR` exposes **Call me**. A click stores an
explicit request for the local callback worker. Its app context contains only
the app name, surface and optional record ID. The worker's separate adapter
handles the user's designated destination. Repeat clicks for the same context
return its existing status across restarts. Keep the callback records intact
and use a local filesystem that supports hard links and directory fsync. In
demo mode, this button only records a simulated request.
