# ADR 0007 — Benchmark local inference and reserve provider slots

**Status:** Accepted for M5, 21 December 2026.

Select the adapter from the declared workload. Lookup and verification use configured commands. Summary and code tasks use an installed Ollama model qualified for that purpose. Reasoning uses the explicitly configured Codex CLI and its existing ChatGPT login. Failed local admission or inference stops the local route. Rivytt does not change providers automatically.

Bind benchmark qualification to an Ollama version, backend, context limit, tag, and installed model digest. Check current availability, GGUF completion capability, context, and estimated hardware headroom before dispatch. Results include model identity and inference evidence. A configured independent check must validate the model result.

Use a dedicated loopback daemon with cloud disabled and one loaded model and inference request. Read cloud status before sending a prompt. Only loopback connections are allowed. Within a scheduler database, SQLite reserves one Ollama slot and one separate Codex slot across runs. Store local-only authorization in the run policy and enforce it at claim time. An explicit OOM gets at most one smaller-context retry. Quarantine ambiguous generation so the scheduler cannot treat it as confirmed or free its provider reservation.
