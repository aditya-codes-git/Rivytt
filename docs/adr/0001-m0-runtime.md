# ADR 0001 — Windows-native runtime and SQLite

**Status:** Accepted for M1, 21 December 2026.

Use Windows-native Node.js 26 LTS and TypeScript for the product runtime. The M0 fixture uses plain JavaScript to exercise Node, SQLite, and Git directly. Store state and runtime-owned worktrees on the same local D: volume by default. Keep state operations behind Rivytt's own interface. Use SQLite with foreign keys, transactions, and an explicit schema migration policy in the product runtime. The fixture demonstrated recovery with an on-disk WAL database across a real process kill, plus native worktrees on D: with a dirty owner checkout.

Revisit the SQLite binding before shipping or if concurrent readers and writers expose contention. The fixture used the bundled `node:sqlite` binding. The [Node SQLite reference](https://nodejs.org/api/sqlite.html) lists its stability and platform requirements. WSL and Docker remain candidates for an execution boundary. Both were inaccessible to the M0 sandbox, so neither is a runtime dependency.

Git worktrees isolate checkout state. Writable agents require independently enforced filesystem and process isolation. Validate protected paths and shared Git metadata at the execution boundary and validate the actual candidate diff before integration. Prove Windows Job Object containment, or validate an equivalent boundary, before admitting untrusted writable workers. `taskkill /T` succeeded for a live fixture tree in the authorized host context. It cannot establish containment after the parent disappears. [Windows Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects) · [Git worktree documentation](https://git-scm.com/docs/git-worktree)

Keep the scheduler's initial implementation inside Rivytt. Adopt a workflow framework only after it demonstrates transactional claims and stale-result fencing against the same fixture and Git fault window. The SQLite journal owns intent, and Git parentage establishes whether the recorded merge actually occurred. A workflow checkpoint alone leaves that reconciliation problem open.
