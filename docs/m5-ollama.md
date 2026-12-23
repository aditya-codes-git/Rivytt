# M5 Ollama and model routing

Start a dedicated daemon in a Windows PowerShell window. Set `OLLAMA_MODELS` to the directory containing the intended installed models. The example uses the default profile store. These settings apply to the shell and daemon launched from it.

```powershell
$env:OLLAMA_HOST = '127.0.0.1:11436'
$env:OLLAMA_MODELS = Join-Path $env:USERPROFILE '.ollama/models'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_NOPRUNE = '1'
$env:OLLAMA_NUM_PARALLEL = '1'
$env:OLLAMA_MAX_LOADED_MODELS = '1'
ollama serve
```

Run Rivytt in another window. Inventory first, then substitute installed tags in the benchmark command. Use a new output file for each benchmark. Measure CPU and GPU separately. The benchmark skips a model if the hardware guard rejects the estimated load or the daemon is already serving a loaded model. [Ollama cloud controls](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features) · [Ollama generation API](https://docs.ollama.com/api/generate)

```powershell
node src/cli.ts ollama inspect --host http://127.0.0.1:11436
New-Item -ItemType Directory -Force .m5 | Out-Null
node src/cli.ts ollama benchmark --host http://127.0.0.1:11436 --models qwen3:4b,qwen2.5-coder:7b --backend cpu --context 2048 --memory-mib 7500 --out .m5/benchmark.json
```

The benchmark records cold and warm runtimes, tokens, installed digest, quantization, resident memory, and result checks. Qualification covers the tested structured workloads. Model updates or Ollama version changes require a fresh benchmark. Runtime RAM and NVIDIA VRAM limits are conservative estimates, not guaranteed allocations. A start rejected for OOM may get one smaller-context retry. Connection loss or interrupted generation remains unresolved and quarantines the scheduler's inference slot. [Loaded model metrics](https://docs.ollama.com/api/ps)

## Routing and local-only execution

| Workload | Adapter |
| --- | --- |
| `lookup`, `verify` | Named deterministic command in the trusted policy. |
| `summary`, `code` | Installed local model qualified for that purpose. Rivytt prefers an eligible resident model, then the fastest measured profile. |
| `reasoning` | Codex CLI with an explicit launcher and existing ChatGPT sign-in. ChatGPT plan limits apply. |

Set `task.input` to `{ "adapter": "route", "workload": "summary" }` or use another workload from the table. Supply `command` for deterministic routes and `expectedValue` for Codex. Ollama receives the task goal as a bounded prompt. It performs no implicit filesystem reads or tool calls. Use a check with `verifyResult: true` to receive the validated result JSON in `RIVYTT_WORKER_RESULT` and verify it independently. Treat model text as input to the check and avoid evaluating that text as code.

Embed the benchmark's `profile` in `policy.ollama` with `host` and `memoryMiB`. Set policy `localOnly: true` to block Codex across scheduler restarts. `--local-only` also limits a single `run` or `schedule work` invocation. `maxParallel: 1` runs one task at a time. A higher limit still reserves one Ollama and one separate Codex slot per scheduler database. For shared services or heavy deterministic work, declare scheduler resource names and keep subprocess deadlines and output caps in policy.

Build a demo policy and run the [fixture plan](../fixtures/m5/plan.json) after benchmarking a summary-capable model:

```powershell
$profile = (Get-Content -Raw .m5/benchmark.json | ConvertFrom-Json).profile
@{
  version=1; workspace='.'; maxTimeoutMs=90000; maxOutputBytes=65536; localOnly=$true
  ollama=@{host='http://127.0.0.1:11436'; memoryMiB=7500; profile=$profile}
  commands=@{fixture_log=@{executable='node';args=@('-e','console.log("EADDRINUSE")')}}
  checks=@{
    fixture_ok=@{command=@{executable='node';args=@('-e','console.log("ok")')};stdoutEquals='ok'}
    verify_classification=@{verifyResult=$true;command=@{executable='node';args=@('-e','require("node:assert/strict").equal(JSON.parse(process.env.RIVYTT_WORKER_RESULT).value,"port_busy")')}}
  }
} | ConvertTo-Json -Depth 15 | Set-Content .m5/policy.json
$run = node src/cli.ts schedule submit --db .m5/runs.sqlite --policy .m5/policy.json --plan fixtures/m5/plan.json | ConvertFrom-Json
node src/cli.ts schedule work --db .m5/runs.sqlite --run $run.runId --local-only
```

An unavailable local server, failed hardware admission, or missing qualified model blocks the affected task. Other eligible tasks keep running. Use `schedule resume` after resolving a temporary block and `schedule work` to continue. A changed model profile requires a new submission. Local-only planning can use M4's imported-proposal path. The model planner itself uses Codex when invoked without an imported proposal. [M4 planner](m4-planner.md) · [Codex authentication](https://learn.chatgpt.com/docs/auth)
