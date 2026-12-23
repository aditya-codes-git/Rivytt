# M7 operational controls

## Approval and publication

Quality-enabled Git runs pause with `approval_required` after independent review and final verification. Inspect the exact candidate and gate evidence in `git work` or `git status`, then record a decision.

```powershell
node src/cli.ts git approve --state $state --commit $verifiedCommit
node src/cli.ts git work --state $state
```

`git reject` uses the same flags. The journal binds each decision to the run revision, owner base, private ref, verified commit and evidence hash. Approval expires after one hour. The runtime rechecks the binding and owner HEAD when it updates the ref. An interrupted update reconciles the same ref without creating it twice. Restoring unpublished state requires a fresh approval. The earlier Git plan format still integrates to its private ref under the M3 rules.

The CLI exposes publication only to the run-owned private ref. Pushes, deployments, protected-ref writes and arbitrary destructive commands are outside that interface.

## Execution boundaries

Add `"sandbox": "node-read-only"` to a local execution policy for scoped Node commands and independent checks. Declare exact files in `task.readPaths`. The sandbox rejects directory grants, filesystem writes, network access and child processes. Existing owner-authored policies can still run trusted native commands. Treat those commands as local code with the operator's OS permissions.

Ordinary subprocesses receive an allowlisted environment. Sensitive path names are excluded from task read grants and Git snapshots. Recognized credential formats are redacted from diagnostic output. Codex starts outside the owner checkout with tooling disabled and receives only the approved text files, up to 64 KiB. The runtime rejects tool activity in its output and uses the owner's ChatGPT sign-in. Provider credentials stay at their existing location.

## Stop and inspect

```powershell
node src/cli.ts ops inspect --db $db --run $runId
node src/cli.ts schedule events --db $db --run $runId --after $cursor
node src/cli.ts ops stop --db $db
node src/cli.ts git cancel --state $state
```

`ops stop` fences dispatch in existing scheduler runs through one transaction and waits up to 25 seconds for recovery. Use `--wait-ms` to set the wait through 65 seconds. The result identifies `cancel_requested`, `cancelled`, or `unresolved`. Unconfirmed termination quarantines the attempt and retains its resources. For Git runs, `git cancel` also fences publication. Existing pause and resume commands remain available for scheduler runs.

`ops inspect` reports queue depth, run and attempt timing, completion and first-pass rates, resource reservations, recovery counters, sealed evidence, check status and available Ollama usage. The event cursor supports replay through `schedule events`. Git status includes merge conflicts, regression gates, the private ref and approval history. Provider monetary cost is unavailable through the current adapters.

`ops log-info` resolves one terminal attempt's executor log. `ops cleanup-log` requires the same run and attempt plus `--approve-hash` from `log-info`. Rivytt records the decision and removal, and retains the independently sealed attempt report. The cleanup command accepts no folder or raw file path.

## Back up and restore

```powershell
node src/cli.ts ops backup --db $db --to $archive
node src/cli.ts ops backup --state $state --to $gitArchive
node src/cli.ts ops verify-backup --from $archive
node src/cli.ts ops restore --from $archive --to $db
```

Take snapshots with no active or quarantined attempts. A Git integration must be quiescent. A scheduler archive contains the committed SQLite snapshot and its owned attempt evidence. A Git archive also includes the integration journal, private Git data, worktrees, plan state and recorded verification files. Archive each linked repair run separately. Keep archives private because they contain repository data and execution evidence.

Restore into the original, unoccupied path so pinned commands, worktree references and evidence paths resolve. Stop and retain the prior state elsewhere before restoring. The verifier checks SQLite integrity and hashes before restore, and writes use exclusive creation. An interrupted restore leaves a marker that fences dispatch. Preserve or move the partial restoration before retrying at the original path. Archives are bounded to 2 GiB and 30,000 files. The owner checkout and provider credentials are outside the archive.
