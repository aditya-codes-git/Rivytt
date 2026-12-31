# M0 feasibility report

21 December 2026. Proceed to M1 with a Windows-native CLI, SQLite, deterministic workers, and a bounded read-only Codex adapter. Use the [M1 plan](m1-plan.md) as the implementation gate. [Runtime ADR](adr/0001-m0-runtime.md) · [Provider ADR](adr/0002-m0-provider-boundary.md)

## Capability matrix

| Capability | Evidence | M0 decision |
| --- | --- | --- |
| Windows runtime | Windows build `10.0.26300`, Node `26.13.0` LTS, Git `2.56.0.windows.4`, 16 available logical CPUs, 23.7 GiB RAM. D: had about 50.1 GiB free. | Use native Node on D:. [Node release schedule](https://github.com/nodejs/Release) |
| SQLite | Bundled SQLite `3.54.0`. An on-disk WAL database retained both candidate commits and a pending integration intent after the fixture process was killed. | Use SQLite. Prove transactional multi-worker claims and fencing in M2. [Node SQLite reference](https://nodejs.org/api/sqlite.html) |
| Git worktrees | Both write tasks ran in separate worktrees on D: from the same base. Integration used a third worktree. The fixture owner's branch and dirty file stayed at their original hash and contents. | Use Git worktrees for checkout isolation, plus a separately verified execution boundary. [Git worktree reference](https://git-scm.com/docs/git-worktree) |
| Windows process control | In the authorized host context, `taskkill /PID … /T /F` ended a disposable worker and grandchild. The managed shell returned a credential error for the same probe. | Support capability detection and fail closed on unresolved cancellation. Job Object containment and coordinator-crash behavior remain unverified. [Windows Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects) |
| WSL and Docker | Both clients are present. WSL refused access in the managed shell. Docker `29.9.2` could not access the engine pipe from that shell. | Defer using either as an execution dependency. |
| Codex CLI | Installed `0.167.0`. `login status` reported the existing ChatGPT login. An ephemeral, read-only synthetic turn exited `0` and emitted `thread.started`, `turn.started`, `item.completed` with the expected text, and `turn.completed`. The managed shell could not open the CLI state DB or start its in-process app-server. | Run the M1 read-only adapter in an authorized host context. The installed help advertises schema output and explicit session resume. Live schema enforcement, resume, provider-side cancellation, and writable sandbox enforcement still need separate checks. [Codex CLI reference](https://learn.chatgpt.com/docs/developer-commands?surface=cli) |
| Codex SDK and app-server | SDK docs describe typed automation and streaming. The installed app-server help exposes stdio and protocol-generation commands. No live SDK or app-server session was launched. | Defer SDK and app-server adoption. [SDK](https://learn.chatgpt.com/docs/codex-sdk) · [App-server](https://learn.chatgpt.com/docs/app-server) |
| GPU | NVIDIA RTX 4050 Laptop GPU, 6,141 MiB VRAM. `nvidia-smi` showed 4,406 MiB free at discovery. | Start at one local inference request with a bounded context. Measure hardware use and verify quality before expanding. |
| Ollama | `0.40.25` served `/api/tags`, `/api/show`, and CPU inference on a temporary loopback endpoint. The configured D: model store served zero tags. The default store under the user's profile served four tags. | Use an explicit model store and probe it at startup. Benchmark GPU startup and model quality in M5 before enabling model routing. [Ollama API reference](https://github.com/ollama/ollama/blob/main/docs/api.md) |

## Ollama model inventory and timings

All four models reported `Q4_K_M`. Context lengths and tool support below are reported model metadata. Effective context capacity and tool-call behavior on this laptop remain unverified.

| Installed tag | Context metadata | Advertised capabilities | M0 inference |
| --- | --- | --- | --- |
| `qwen3:4b` | 262,144 | Completion, tools, thinking | CPU returned valid JSON at the larger output budget, but failed the exact expected-value check in both samples. |
| `qwen2.5-coder:7b` | 32,768 | Completion, tools, insert | Passed both CPU samples, 14.38 s cold and 1.43 s warm, measured at 2,048 requested context and a 128-token output cap. |
| `qwen3-vl:4b` | 262,144 | Completion, vision, tools, thinking | Inventory and metadata only. |
| `qwen3-agent:latest` | 262,144 | Completion, tools, thinking | Inventory and metadata only. |

Both text models exceeded the 45-second deadline with automatic GPU offload during runner startup. CPU inference established transport and basic structured-output feasibility. The exact-response cases are smoke tests for result validation. They cannot establish general coding or summarization quality. The first startup attempt against the D: store hit access errors while Ollama attempted automatic pruning. The reproducible probe disables pruning and cloud use and runs against an explicit model store. No model downloads or moves were required. [Ollama generation API](https://docs.ollama.com/api/generate) · [Ollama pruning setting](https://github.com/ollama/ollama/blob/main/envconfig/config.go)

GPU, CPU, and D: store results are under `.m0/ollama-09b5fb1531554ce08e7b9855e443a9c9/`, `.m0/ollama-a6760680680c4ea499c313d41230b175/`, and `.m0/ollama-dc8326747a1e4135a7780b85691d7031/`. Reproduce the CPU smoke test in an authorized Windows shell:

```powershell
& ./tools/feasibility/ollama-probe.ps1 -ModelsPath (Join-Path $env:USERPROFILE '.ollama/models') -Benchmark -CpuOnly -InferenceTimeout 60
```

## Workflow test evidence

- The requested final acceptance test failed on the fixture base. Independent fake-worker processes edited `api.mjs` and `web.mjs`, and both started before either candidate was reported. The coordinator staged each change and checked that the only change matched its allowed fixture path before committing it.
- The first coordinator persisted both candidate IDs and an integration intent, merged the API commit, and was killed before recording the merge result. On restart, the coordinator matched both Git parents to the recorded intent. It integrated the UI candidate next. The final branch had exactly two first-parent integration commits, with verification starting once, after both integrations.
- Final candidate `7002bd310e81e1327dc79d05af0df0ad04ff5b8f` passed the frozen HTTP API and view acceptance test. A second candidate merged cleanly but returned the wrong API type and failed the same test. A same-line conflict was detected and aborted, preserving the verified branch and original dirty checkout.
- The evidence from that run lives under `.m0/workflow-emngVr/` in `summary.json`, `run.sqlite`, `baseline.json`, `verified.json`, and `semantic-rejection.json`. Re-run with `node tools/feasibility/workflow.mjs`. Each run preserves its own fixture and evidence with fresh commit IDs.

The harness tests a fixed two-worker graph. Node verifies the real loopback HTTP response, served browser module, and view output. A browser itself was outside the test. General DAG validation, stale-attempt fencing, cancellation during active Git mutation, and recovery while a writable worker may still be alive remain product gates. The crash case occurs after Git has finished its mutation and before SQLite records completion. Fake workers are trusted fixture code. Their path checks establish diff validation only.
