# M3 acceptance evidence

21 December 2026. The acceptance fixtures use disposable Git repositories with staged, unstaged, and untracked changes. [Git CLI](m3-git.md) · [Isolation ADR](adr/0005-m3-git-isolation.md)

`npm.cmd run typecheck` passed. The [full default test suite](../.m3/verification/tests.log) passed 38 tests, including all 9 M3 tests. The 3 opt-in M1 and M2 host tests were skipped in this run.

| Gate | Evidence |
| --- | --- |
| Worktree isolation and owner preservation (A19) | Tasks use separate detached worktrees in a private repository. Tests compare the owner's file hashes, index bytes, config, HEAD, status, and refs across successful and rejected runs. |
| Scope and protected paths (A16–A17) | Tests reject traversal, case aliases, alternate streams, Windows device paths, missing write permissions, metadata, lockfiles, and frozen tests. A real out-of-scope candidate is rejected. A committed symlink is rejected before checkout, and a restricted Node verifier cannot read an outside file or write its snapshot. |
| Dependency snapshots and write reservations (A04, A26) | A dependent candidate is built from verified ancestors and supports file additions and deletions. Competing edits to the same file are dispatched serially. Both candidate commits remain available after a textual conflict. |
| Independent task and regression gates (A05, A18, A25) | The release fixture records a known failing baseline and passes on its exact merged commit. A separate fixture passes its task checks and has a clean Git merge, but its incompatible API fails the integrated test and blocks the branch. |
| Publication and crash recovery (A07–A09) | A subprocess is killed after Git updates the private ref and before SQLite commits publication completion. On restart, two competing coordinators reconcile the existing ref to the same commit. An unexpected ref value is preserved and rejected. |
| Stale base and cancellation | Advancing owner HEAD after candidate verification blocks publication. Cancelling a run with verified task results blocks publication and preserves its artifacts. |

The [published fixture status](../.m3/verified-29a36cfd/status.json) records commit `37c038d91acbb52371868a045ab777da473a8160` and the passing regression evidence for that exact commit. The [before](../.m3/verified-29a36cfd/owner-before.txt) and [after](../.m3/verified-29a36cfd/owner-after.txt) status snapshots match. The fixture also compared original index bytes and refs, and verified that the private published tree excluded the owner's staged and untracked files. A separate [SHA-256 repository fixture](../.m3/sha256-72b7f821/status.json) also published a verified commit.

Git operations in the original checkout are limited to reading committed metadata and objects. M3 applies scoped declarative edits. Tests run trusted Node code under ordinary permission restrictions. Untrusted writable model tools and arbitrary executable test harnesses require a stronger execution boundary.
