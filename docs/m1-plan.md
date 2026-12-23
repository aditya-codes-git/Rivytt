# M1 — CLI and worker contract

M1 delivers a single-task CLI through the same adapter boundary for fake, deterministic, and authorized Codex work. Preserve the M0 fixture as a separate feasibility check.

| Order | Work | Acceptance gate |
| --- | --- | --- |
| 1 | Define versioned task envelopes, capabilities, attempt IDs, result statuses, verification commands, and normalized worker events. Add a validated CLI entry point. | Reject malformed and unsupported input before launch. Changes to declared scope or required capabilities are visible in the task record. |
| 2 | Implement a deterministic adapter and a fake adapter with controlled outcomes. Capture bounded output and retain exact command, cwd, timing, environment version, and exit status. | Fixtures deterministically reproduce success, nonzero exit, timeout, malformed result, and false worker success. Only independent evidence can satisfy a required check. |
| 3 | Implement Codex as a single authorized, read-only adapter using the supported CLI and machine output. | A synthetic task yields the expected structured result and a successful process exit. Tests cover partial, unknown, duplicate, malformed and oversized event input. Auth and capacity failures produce distinct blocked results. |
| 4 | Wire lifecycle and cancellation into all three adapters. Keep resource and provider settings explicit. | Cancel a running fake worker and descendant in the supported Windows host context. A late result cannot be accepted. A cancellation that cannot establish process exit is reported as unresolved. |
| 5 | Publish the CLI usage and evidence output format. | A fresh fixture run succeeds using the documented commands. The same CLI reports a meaningful failure for a deliberately failed check. |

M2 owns the general dependency scheduler, leases and multi-process recovery. M3 owns writable model tasks, production isolation and safe integration. M1 will keep real model tasks read-only until those controls are verified.
