# M5 acceptance evidence

21 December 2026. [Ollama and routing guide](m5-ollama.md) · [Routing ADR](adr/0007-m5-local-routing.md)

| Gate | Evidence |
| --- | --- |
| Discover actual hardware and models | [Inventory](../.m5/live-65e54903/inventory.json) records Ollama 0.40.25, installed tags, context metadata, quantization, 24,283 MiB RAM, and RTX 4050 Laptop GPU with 6,141 MiB VRAM. The [daemon status](../.m5/live-65e54903/cloud-status.json) confirmed disabled cloud features. |
| Qualify and measure local workloads | At 2,048 tokens, [Qwen3 4B](../.m5/live-65e54903/cpu.json) passed both summary cases and one of two coding cases. [Qwen2.5 Coder 7B](../.m5/live-65e54903/cpu-coder.json) passed both summary and coding cases once more RAM was free. Both CPU profiles reported zero resident VRAM. |
| Route by capability and verify independent results (A11, A15, A25) | Deterministic lookup and verification bracketed Ollama summary inference. The result-checking command validated the model's structured result. Unqualified models, changed digests, and malformed results were rejected. The [live coding task](../.m5/live-65e54903/coder-attempt.json) independently computed and verified the returned JavaScript result. |
| Bound model allocation and recover from OOM (A12, A26) | Under pressure, the [initial GPU probe](../.m5/live-65e54903/gpu.json) skipped both models before inference. A [GPU recheck](../.m5/live-65e54903/gpu-recheck.json) admitted Qwen3 4B after VRAM became available, but its first generation hit the 60-second deadline. GPU remains unqualified. The tests confirmed preflight rejection, exactly one reduced-context OOM retry, and quarantine of unconfirmed generation. Separate Ollama and Codex reservations each allowed one attempt across runs in a single journal. |
| Prove one-worker and local-only operation (A14) | The [live scheduler workflow](../.m5/live-65e54903/workflow.json) passed all three tasks with `maxParallel: 1`, a local-only policy, one Ollama attempt, and zero Codex attempts. A mixed simulated plan kept its cloud task pending under the same policy. |
| Keep authorized cloud and local work independent (A13) | A simulated ChatGPT quota failure blocked its cloud task while Ollama passed its independent check. A separate [live Codex host test](../.m5/verification/chatgpt-plus.log) verified a synthetic result using the existing ChatGPT sign-in. Codex still requires that login and omits API-key variables. |

Benchmarks qualify these narrow structured tasks and report the hardware at the time of measurement. They do not establish general coding quality or authorize writable model tools.

`npm.cmd run typecheck` passed. The [regression suite](../.m5/verification/tests.log) passed 49 tests and skipped three opt-in host cases. The ChatGPT sign-in case passed in the separate host run linked above.
