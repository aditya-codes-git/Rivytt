# ADR 0002 — Codex CLI as the first provider adapter

**Status:** Accepted for a bounded M1 read-only adapter, 21 December 2026.

Use supported `codex exec --json` with the existing provider-managed login and a documented sandbox mode. The installed CLI returned a successful synthetic turn as JSONL. The adapter must match exact success conditions across structured output, known terminal events and process exit. The adapter owns its run deadline, child-process lifecycle and bounded output capture. Preserve unknown events without interpreting them as state transitions. A cancelled attempt remains ineligible for acceptance even if output arrives later. [Codex CLI reference](https://learn.chatgpt.com/docs/developer-commands?surface=cli)

Use a single supported authentication context per configured adapter. Keep credentials and tokens in provider-managed storage. When capacity or authentication is unavailable, pause affected tasks and leave eligible local work schedulable. Account pooling and rotation to bypass limits are outside Rivytt's provider policy. The posted Sign in with ChatGPT terms apply when an application integrates that sign-in flow. Rivytt's M1 design invokes the supported CLI and does not implement its own sign-in. [Sign in with ChatGPT Terms](https://openai.com/policies/sign-in-with-chatgpt-terms/)

Defer the SDK until it offers a verified advantage over the subprocess interface for typed streaming or session control. Defer app-server until Rivytt needs interactive approvals or a richer client. Do not require provider-side resume for correctness. Claim, cancel, and recover attempts from Rivytt's durable state. [Codex SDK](https://learn.chatgpt.com/docs/codex-sdk) · [Codex app-server](https://learn.chatgpt.com/docs/app-server)
