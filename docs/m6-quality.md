# M6 verification and repair

Add a `quality` object to a Git plan or an owner-approved planner scope. Use `requirements` for the original acceptance criteria, `contractChecks` for tracked Node test files, and `frozenPaths` for tracked test helpers and data. `maxRepairs` defaults to three and accepts zero through three. Existing plans without `quality` keep their M3 verification workflow.

```powershell
$demo = Join-Path $PWD ".m6/demo-$([guid]::NewGuid().ToString('N'))"
$state = Join-Path $demo run
node fixtures/m3/create.mjs (Join-Path $demo owner)
node src/cli.ts git submit --state $state --repository (Join-Path $demo owner) --plan fixtures/m6/plan.json
node src/cli.ts git work --state $state
node src/cli.ts git review --state $state --task api
node src/cli.ts git review --state $state --task web
```

The first `git work` runs isolated task checks. It exits `3` with `review_required` while decisions are missing. Give the independent reviewer the export for each task. The packet contains the original requirements, actual candidate diff, exact commit, frozen manifest reference and independent check evidence.

An authorized owner imports each reviewer's receipt with `git review --state $state --task <id> --receipt <file>`. Supply the actual values from the packet and the reviewer's written findings.

```json
{
  "task": "api",
  "commit": "<packet commit>",
  "packetHash": "<packet hash>",
  "reviewer": "<reviewer name>",
  "verdict": "approved",
  "notes": "<findings tied to the requirements and diff>"
}
```

Use `rejected` to block integration. Rivytt binds the decision to the packet and records it durably. The person importing the receipt attests to the reviewer's identity and independence. No provider or hosted identity service is needed.

Run `git work` again after all review approvals. Rivytt runs contract and regression tests against the exact merged commit. When both pass, [approve private publication](m7-operations.md#approval-and-publication). `git status` exposes the gate, its evidence hash, and the published commit. The evidence contains exact commands, worktrees, versions, permissions, timestamps, durations, exit codes, test counts and diagnostics. Failures that match the base are recorded separately from introduced or resolved failures. Required skips, missing coverage and inconclusive runs block publication.

## Repair a failed check

Run `git diagnose --state $state --task <id>` and inspect the returned evidence. For a failed integrated gate, select the task whose edit needs correction. For a failed task check, use that task. A proposal contains `commit`, `evidenceHash`, `reason`, and `edits` with `path`, `before`, and `after`. Use the exact failing commit and evidence hash, and use the failed commit's full file content as `before`.

```powershell
node src/cli.ts git repair --state $state --task <id> --proposal <repair.json>
```

Run `git work` on the sibling `directory` returned by `git repair`. A successor starts from the same pinned owner base, applies the approved edits with the scoped correction, and reruns task, review, contract and regression gates. It retains the link to the failed commit and evidence. Earlier review receipts are bound to their original run. Rivytt permits one successor per failed run and at most three repairs along the lineage. A repeated failure signature stops the lineage even when a changed output value reaches the same failing assertion. Environmental and gate-integrity failures require separate resolution. The repair command accepts explicit proposals and does not dispatch model calls.

After a successor opens, run `git cancel` against the successor's state directory to stop its active work. The failed parent remains available for inspection.
