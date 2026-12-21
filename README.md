# Deep Research Report Desk

A workspace for reading research reports with inline charts, asking follow-up questions and revising or exporting reports.

The standalone edition grew out of the research workspace in the [Digital Brain project](https://brain.mohammed-km.in).

[Try the demo](https://desk.mohammed-km.in) · [Mohammed KM Projects](https://www.mohammed-km.in/projects)

## Try it

Install dependencies, then run `npm run demo`. Demo mode uses fictional sample reports and needs no API keys. For regular use, run `npm run setup`, `npm run build`, then `npm start`.

The app listens on loopback and has no built-in sign-in. Keep it private. Do not expose it directly to the internet. Your `.env` and `data/` stay on your machine and are ignored by Git.

## Single-tab Reports workspace & charts-first reader

The workspace opens directly into a single-tab **Reports** view with a serif header, report count badge, and a circular **+** button that opens the centered **New report** modal (including a **Brainstorm** button to start a draft brief, file attachments, **Brief / Deep** depth, and the **Option A Input Engine** routing trigger).

Filter and scan reports across a responsive **3-column desktop card grid** (2 columns on tablet, 1 column on mobile) using the search box, sort dropdown (`latest updated`, `name a-z`), glowing-dot status pills (`all`, `draft`, `pinned`), and the editable report topics with starter suggestions. Drafts stay out of the main list and appear only when `draft` is selected. Each card shows a serif title, topic pill, short summary, `Updated` pill, three square icon actions (Read, Pin, Download), and a `...` menu backed by custom accessible confirmation modals (zero native browser `alert`/`confirm` dialogs) for saving offline/PDF, downloading Markdown, turning into a draft, or deleting.

Inside a report, the sticky header includes a section-jump TOC pill bar and a `...` menu. Reports use **charts-first framing**: inline SVG visuals surface in a dedicated lead visual block at the top of the article ahead of prose sections, while `Sources`, `References`, or `Evidence` sections separate cleanly into the **Sources & evidence** boundary at the bottom.

## Option A Input Engine (Ask | Modify, scoped chats & Stop)

At the bottom of the reader, a centered **Ask | Modify** pill toggle sits above the **Option A Input Engine** composer:
- **Zero-clutter default (`Auto`)**: opens a compact 2-tap opt-in popover for **Mode** (`Auto` | `Fast` | `Think`) and **Node** (`Auto` | `Cloud` | `PC`), updating the trigger label (for example `Auto`, `Think`, `PC`, or `Think · PC`).
- **Universal Stop button**: cancels an in-flight request immediately via client `AbortController` and `POST /api/reports/:id/thread/stop`, restoring idle state cleanly.
- **Strict per-report `scopeKey` isolation**: every send, edit, retry, and stop call carries `scopeKey: research:<reportId>`, validated on the server so report conversations never bleed across reports.
- **History**: opens the full conversation with delivery ticks, swipe or button quoted replies, in-place Edit and Retry on the latest message, text file attachments, and a custom confirmation modal for clearing history (keeping the report and any applied edits).

With a server-side `GEMINI_API_KEY`, Ask sends the current report, question, and any quoted thread to the Gemini API for a short answer. Set `GEMINI_QA_MODEL` to override the default Flash-Lite model. Requests that need tools, edits, or a fallback go to the configured CLI agents in provider order. If the order has no CLI, the fallback is the Gemini CLI. The public demo uses sample responses.

## Connecting with sibling tools

Research Desk works standalone on localhost and connects cleanly with sibling open-source tools in the Digital Brain stack:
- **[Input Engine](https://github.com/mohd-km/input-engine)** ([demo](https://input.mohammed-km.in)): shares the Option A composer contract (`Auto` default + opt-in `Fast`/`Think` & `Cloud`/`PC`, universal Stop, and `scopeKey` isolation).
- **[Memory Hub](https://github.com/mohd-km/memory-hub)** ([demo](https://hub.mohammed-km.in)): shares the `LOCAL_HUB_DIR` quick-task board so research tasks route from Memory Hub straight into a new report draft.
- **[Build Pipeline](https://github.com/mohd-km/build-pipeline)** ([demo](https://builder.mohammed-km.in)): turn validated research conclusions into a staged software project via the shared Hub task board.
- **[Agent Intent Router](https://github.com/mohd-km/agent-intent-router)** ([demo](https://router.mohammed-km.in)): routes incoming prompts into research workflows deterministically before launching deep synthesis.
- **[Multi-Node Agent Engine](https://github.com/mohd-km/agent-engine)** ([demo](https://engine.mohammed-km.in)): provides multi-provider failover and remote PC/cloud compute workers for deep reports.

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

## Part of the Digital Brain Architecture

[Digital Brain Architecture](https://brain.mohammed-km.in/) maps both workflows.

[Memory Hub](https://hub.mohammed-km.in/), [Research Desk](https://desk.mohammed-km.in/) and [Build Pipeline](https://builder.mohammed-km.in/) share a cross-app Hub and quick-task routing. One Idea Recommendation Engine suggests tasks, projects, research and builds.

In the connected system, one tap on the Three-Bar Pulse button in [Input Engine](https://input.mohammed-km.in/) morphs in-place into the [Live Voice Assistant](https://talk.mohammed-km.in/) liquid-silver WebRTC orb with active app context preloaded, while [Call Agent](https://call.mohammed-km.in/) handles three-lane PSTN phone calls with unified call + WhatsApp contact memory.

Each open-source edition runs independently.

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

Set `RESEARCH_TOPICS` to a comma-separated list to replace the starter suggestions. Enter any topic in the report form. Existing topics stay available in the filter.
