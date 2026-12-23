# ADR 0008 · Freeze checks and review private Git candidates

## Decision

Enable M6 with owner-approved `quality` settings. Freeze the check paths, Git blob identities and baseline cases before task dispatch. The independent test controller consumes structured `node:test` events from permission-restricted child processes. Compare failures and required test coverage to the pinned baseline. Require an explicit human review receipt for each candidate before merging. Bind each receipt to the task, commit, actual diff, requirement text, and verification evidence.

Require contract and regression evidence for the final integrated commit. Record corrective work in a linked successor run with a new journal and worktrees. Preserve the parent candidate, failed evidence, and review decisions. A successor may only change a task's previously approved edit. It repeats every check and requires new review decisions. Stop on a repeated observed failure locus or a spent budget.

## Consequences

The runtime can resume existing work and retains full evidence from unsuccessful repairs. A repair repeats independent tasks as well as downstream tasks, trading runtime for simple evidence invalidation. The local CLI records the owner's attestation of the reviewer's identity. These gates apply to quality-enabled Git plans and approved planner scopes. Cloud routing and authentication continue to use the existing ChatGPT sign-in path.
