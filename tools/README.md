# Development tools

Run these commands from the repository root with Node.js 26 on Windows.

| Directory | Purpose |
| --- | --- |
| [feasibility](feasibility/) | Original M0 experiments, synthetic workers, process lifecycle checks, and the workflow fixture |
| [benchmarks](benchmarks/) | Original M9 workload comparisons, scheduler soak, and subscription account probes |

## Local fixtures

```powershell
node tools/feasibility/workflow.mjs
node tools/benchmarks/benchmark.mjs --rounds 1
```

The benchmark uses reference edits by default. Both commands create disposable project copies and write evidence under the ignored root `.m0/` or `.m9/` directories.

## Optional probes

Framework experiments need separately installed dependencies under `.m0/frameworks/`. The Ollama probe needs an available local installation and model. See [feasibility notes](../docs/m0-feasibility.md).

Scripts named `check-login`, `parallel-logins`, and `scheduled-logins`, plus the benchmark's `--chatgpt` option, can access subscription accounts or spend quota. Run them only with an authorized disposable profile and explicit call budget. The `secondary-codex` launcher requires its designated fixture profile.

Keep production code under `src/` and `desktop/`, tests under `test/`, and reusable synthetic projects under `fixtures/`.
