# Deep Research Report Desk

A workspace for reading research reports with inline charts, asking follow-up questions and revising or exporting reports.

The standalone edition grew out of the research workspace in the [Digital Brain project](https://brain.mohammed-km.in).

[Try the demo](https://desk.mohammed-km.in) · [Mohammed KM Projects](https://www.mohammed-km.in/projects)

## Try it

Install dependencies, then run `npm run demo`. Demo mode uses fictional sample reports and needs no API keys. For regular use, run `npm run setup`, `npm run build`, then `npm start`.

The app listens on loopback and has no built-in sign-in. Keep it private. Do not expose it directly to the internet. Your `.env` and `data/` stay on your machine and are ignored by Git.

## Report Q&A and history

Open a report and choose **Ask**, **Research with tools**, or **Modify in place**. **History** opens the full conversation. Reply to either side of an exchange to quote it and carry its context forward. Sending without a quote starts fresh. Tap the trash icon twice to clear the conversation and keep the report, including any applied edits.

On phones, swipe horizontally between **New research** and **Library**. The top header stays pinned while scrolling, and the report Q&A bar adjusts above the on-screen keyboard and keeps unsent follow-up drafts per report. When you delete a report from the Library, a confirmation shows its title before you commit.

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

## Part of the Digital Brain Architecture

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
| **AI Voice Desk Bridge** | Real-time phone front door with strict Owner vs. Guest lanes and mid-call tool calling | [voice.mohammed-km.in](https://voice.mohammed-km.in) | [mohd-km/voice-agent-bridge](https://github.com/mohd-km/voice-agent-bridge) |

## License

MIT
