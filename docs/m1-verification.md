# M1 acceptance evidence

21 December 2026. M1 uses Node.js 26.13.0, TypeScript 7.1.2 for static checks, and Codex CLI 0.167.0 for the live probe. Runtime source runs directly on Node without production npm dependencies. [CLI usage](m1-cli.md) · [M1 plan](m1-plan.md)

| Gate | Result | Verification |
| --- | --- | --- |
| 1. Validate input and record scope | Passed | The CLI rejected invalid JSON, unsupported capabilities, unapproved commands, missing checks, nonempty write scopes, and paths outside the workspace before dispatch. A second accepted invocation recorded its changed read paths and required capabilities under a different attempt ID. |
| 2. Execute and verify independently | Passed | Deterministic and fake success paths passed. Nonzero and malformed worker results stopped before verification. A subprocess timeout and combined output cap produced explicit stop reasons. A fake worker reported success but the separate verifier returned an unexpected value, so the CLI exited `1` with `verification_failed:intentional_failure`. |
| 3. Verify Codex machine output | Passed | The live read-only task returned `RIVYTT_M1_42` as a structured result, emitted the expected turn completion event and exited `0`. An independent subprocess computed the same value. Fixture tests covered split UTF-8 JSONL, unknown and duplicate events, malformed and oversized input, missing completion and invalid results. Simulated provider failures reached the CLI as distinct `blocked_auth` and `blocked_capacity` outcomes. |
| 4. Cancel and reject late results | Passed | The authorized Windows test showed the worker and its descendant both exited. A test aborting after a success response prevented verification. A simulated tree termination failure returned `unresolved` even when Rivytt could stop the parent. |
| 5. Publish and exercise CLI commands | Passed | Both documented fixture commands ran through the public CLI. The passing command returned `0` and wrote complete process and check evidence. The deliberate failure returned `1` with the failing check's name. |

`npm.cmd run typecheck` passed. The default `npm.cmd test` run passed 11 tests and skipped the 2 opt-in host tests. Both host tests passed in an authorized Windows shell. The standalone M0 workflow also passed its parallel dispatch, crash-recovery, and conflict checks after the M1 changes.

Local run records are available for the [passing CLI fixture](../.m1/cli-6f50613c/success.json), [deliberate verification failure](../.m1/cli-6f50613c/failure.json), [Windows cancellation](../.m1/host-cancel-VDTxwG/attempt.json), [live Codex task](../.m1/host-codex-qcEiZX/attempt.json), and [M0 regression run](../.m0/workflow-Ix9AD5/summary.json).

The Codex gate exercises one real successful turn. Authentication and capacity failures use simulated provider responses. The Windows cancellation result covers a live process tree. Durable attempt recovery, coordinator-crash containment, and writable worker isolation remain later milestone gates.
