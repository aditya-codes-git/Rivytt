# M1 CLI

```text
node src/cli.ts run --policy <policy.json> --task <task.json> [--report <new.json>]
```

Each invocation runs one task and its required checks within a single deadline. Keep the policy in a trusted location and review every executable and argument it enables. The CLI executes real subprocesses with the caller's permissions. Task envelopes select named entries from the policy. They cannot supply new command arguments. Check scripts may execute code in their configured workspace, so approve fixtures and repositories before running them.

## Version 1 inputs

| Input | Fields |
| --- | --- |
| Policy | `version: 1`, `workspace`, `maxTimeoutMs`, `maxOutputBytes`, `commands`, `checks`, and optional `codex`. Relative workspace and Codex Node entry paths resolve from the policy file. |
| Command | `executable` is `node` or an absolute executable path. `args` is an argument array. Windows requires a native `.exe`, or `node` with a script argument. |
| Check | `command` is a separate, policy-defined subprocess. Optionally set `stdoutEquals` to require an exact match against trimmed stdout in addition to exit `0`. Each task names at least one check. |
| Task | `version: 1`, `id`, `goal`, `readPaths`, `writePaths: []`, `requiredCapabilities`, `timeoutMs`, `checks`, and `input`. Scope paths are workspace-relative with `/` separators. The CLI resolves declared read paths and rejects escapes. |
| Fake input | `adapter: "fake"` and `scenario` of `success`, `nonzero`, `malformed`, or `hanging`. Capability `fixture`. |
| Deterministic input | `adapter: "deterministic"` and `command` naming an approved policy entry. Capability `command`. |
| Codex input | `adapter: "codex"` and `expectedValue` for the structured result. Capabilities `reasoning` and `provider-read-only`. Set `policy.codex.nativeExecutable` to the full Codex binary path or `policy.codex.nodeEntry` to the installed npm launcher script. |

Codex requires the existing provider-managed ChatGPT login in an authorized host context. Rivytt checks the login method before dispatch and omits API-key environment variables from Codex subprocesses. The adapter requests the documented `read-only` sandbox, `never` approval mode, an ephemeral session, JSONL events, and a strict final response shape. It passes the task goal and declared read paths over stdin. Declared paths provide task context and an inspection record. Filesystem enforcement of per-path access is a later milestone. Use synthetic or explicitly approved read-only workspaces in M1. [Codex authentication](https://learn.chatgpt.com/docs/auth) · [Codex CLI command reference](https://learn.chatgpt.com/docs/developer-commands?surface=cli)

Ctrl+C requests cancellation. A cancelled attempt cannot pass verification even if its worker returns a valid result. On Windows, the runtime requests a tree kill for a live process. A failed tree kill or missing exit confirmation produces `unresolved`. Containment after a worker or coordinator vanishes remains a later milestone. [Windows taskkill reference](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill)

## Attempt report

Versioned stdout JSON contains the attempt ID, original validated task, selected adapter capabilities, workspace, limits, timestamps, worker result and normalized events, verification evidence, status, and reason. Each process records its exact executable and arguments, working directory, Node version/platform/architecture, start time, duration, exit code or signal, and bounded output counts. Local runner and verifier stdout/stderr are retained up to the policy's combined per-process byte limit. Treat those reports as local artifacts because trusted commands may print sensitive data. Raw Codex output and provider diagnostics stay out of the report. Validated result values and normalized event types are retained.

`--report` creates a new file exclusively. An interrupted standalone process may leave an empty output file. Use the [durable scheduler](m2-scheduler.md) for journaled attempts and restart recovery.

| Exit | Meaning |
| --- | --- |
| `0` | Worker succeeded and all checks passed. |
| `1` | Worker, protocol, or verification failed. |
| `2` | Input was rejected before dispatch. Errors go to stderr. |
| `3` | Codex authentication is blocked. |
| `4` | Codex capacity is blocked. |
| `5` | Cancellation could not establish process exit, or the CLI could not finish. |
| `124` | Deadline expired and termination was confirmed. |
| `130` | Cancelled without accepting a late result. |

## Authorized host verification

The default suite skips host tests. Run the Windows cancellation test with `RIVYTT_TEST_HOST=1`. To also exercise the one-prompt Codex smoke test, set `RIVYTT_TEST_CODEX_NODE_ENTRY` to the npm-installed Codex entry point. The probe uses only a synthetic arithmetic task in its disposable workspace and saves evidence under `.m1/`.

```powershell
$env:RIVYTT_TEST_HOST = '1'
$env:RIVYTT_TEST_CODEX_NODE_ENTRY = Join-Path ((npm.cmd root -g).Trim()) '@openai/codex/bin/codex.js'
npm.cmd run test:host
```
