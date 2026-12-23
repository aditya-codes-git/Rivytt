# M3 Git task and integration CLI

```text
node src/cli.ts git submit --state <new-directory> --repository <owner-checkout> --plan <file>
node src/cli.ts git work --state <directory>
node src/cli.ts git status --state <directory>
node src/cli.ts git cancel --state <directory>
```

Use the repository checkout root and a new state directory outside that checkout and its Git metadata. `submit` snapshots the committed HEAD, runs the frozen final checks against the baseline, and submits the task graph to the M2 scheduler. A baseline failure is recorded separately. Final publication requires a passing final check. A failed or interrupted submission can leave a private state directory before its run metadata is written. Start with a fresh directory if that occurs.

`work` starts or resumes the same run. It prepares dedicated Git candidates, checks assigned paths and resulting trees, and uses M2 to reserve overlapping paths and named resources until the attempt resolves. Dependencies must pass their checks before a dependent task can build against their merged snapshot. Candidate, verification, and Git status records live in the state directory. Writable model sessions remain outside this CLI.

## Plan format

See the [fixture plan](../fixtures/m3/plan.json). Set `version` to `1`. Set `maxParallel` from 1 to 16. Supply one or more `finalChecks` and 1 to 64 task entries.

| Field | Meaning |
| --- | --- |
| `id`, `dependsOn`, `resources` | Task identifier, optional dependency IDs, and optional exclusive M2 resource names. |
| `writePaths` | Exact repository-relative file paths assigned to the task. Use `/` separators and the tracked spelling. |
| `edits` | `{ "path", "before", "after" }` records. Before and after are exact UTF-8 contents. Use `null` for an absent file, which supports both creation and deletion. |
| `checks`, `finalChecks` | Tracked Node test files from the original base. Task checks verify individual candidates. Final checks verify the serialized merged commit. All listed tests must run and pass. |
| `protectedPaths` | Additional repository-relative files or directories to freeze. Git metadata, configured instruction directories, common manifests and lockfiles, and all declared checks are protected by default. |

The runtime rejects aliasing paths, traversal, Windows device paths and streams, file/directory scope overlaps, and snapshots with symlink or gitlink entries. Node tests run with read permission for the private snapshot and without file-write, network, or child-process permissions. These checks are trusted local code. Tests that require a writable filesystem, network, or another runtime are outside the M3 verifier. [Node permissions](https://nodejs.org/api/permissions.html)

## Results and recovery

| Result | Effect |
| --- | --- |
| `passed` | The verified tip is available under `refs/heads/rivytt/<run-id>` inside `<state>/objects.git`. The owner repository's checkout and refs remain untouched. |
| `merge_conflict` | The journal records the conflicting merge and retains both candidate refs for inspection. |
| `regression_failed` | Git produced a clean merge and the final tests rejected its exact commit. Publication is blocked. |
| `stale_base` | Owner HEAD advanced since the snapshot. The completed evidence is retained and publication is blocked. Use a new run to work from the new HEAD. |
| `cancelled` | The durable cancellation record blocks new publication. M2 handles live workers and retains existing evidence. An already-published ref stays available. |

If a coordinator exits after the ref update but before recording completion, rerun `work`. Rivytt checks the existing ref against the journaled publication intent. A matching update is acknowledged once. An unexpected ref is rejected. [Integration ADR](adr/0005-m3-git-isolation.md)

Inspect the published history with `git --git-dir <state>/objects.git log <branch>`. Publication stays in the private repository for review.
