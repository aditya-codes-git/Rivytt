# M4 repository planning and revisions

`plan map --repository <checkout>` reports the committed base, branch, dirty flag, and bounded inventory of manifests, checks, guidance, configuration, and schemas. For Node manifests it lists script and dependency names. The draft includes relative import hints from selected source files. Uncommitted changes are excluded from the snapshot. Baseline checks run when submitting through M3. Their results remain separate from final verification.

## Draft and submit

Run `node src/cli.ts plan --help` for the command forms and see the [offline example](../README.md#m4-repository-planning). A [scope file](../fixtures/m4/scope.json) is the operator's authorization for exact read and write paths and frozen checks. It also sets parallelism, protected paths, and optional deletion permission. Existing files require explicit read approval before replacement. Final checks come from the scope. The proposal can select only approved task checks.

- `plan draft ... --proposal <file>` validates an imported proposal. The [fixture](../fixtures/m4/proposal.json) works offline.
- `plan draft ...` uses Codex CLI with the existing ChatGPT login. Run `codex login` and choose ChatGPT if needed. `--model <name>` optionally overrides the Codex default model. Codex receives the request, approved source excerpts, and bounded inventory in an empty working directory. Rivytt requests a read-only ephemeral run, disables shell and connected tools, and rejects unexpected tool events. The local validator remains the authority on graph shape, files, checks, and execution scope. Review excerpts for project-specific secrets before sending them. ChatGPT subscription limits apply. [Codex authentication](https://learn.chatgpt.com/docs/auth) · [Using Codex with ChatGPT Plus](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)

Proposals include task goals, acceptance criteria, dependencies, approved read paths and checks, and exact replacement text. A proposal with unanswered questions remains a draft without runnable tasks. `plan submit --draft <file> --state <new-directory>` revalidates the reviewed proposal against the pinned HEAD before invoking M3. The model cannot run tests, launch workers, expand scope, or change Git refs.

## Context and revision

`plan context --state <directory> --task <id>` shows the original request, task goal and acceptance criteria, source blob IDs, scopes, and available dependency evidence. Add `--revision <number>` to inspect an earlier packet. Each writable attempt also stores its packet in its private attempt directory.

Use `plan revise --state <directory> --draft <file> --revision <expected-number>` to revise a planner-managed run before Git integration starts. It pauses claims, waits for active attempts to settle, and commits a new graph revision against the same base and authorization. A run with an unresolved quarantine stays blocked. Existing manual pauses are preserved. Otherwise dispatch can resume through `git work` after the revision commits.

A passed task retains its evidence only if its effective scope, edit, acceptance criteria, verification, and ordered dependency snapshot are unchanged. Changed, reintroduced, or unfinished tasks restart. Invalidation follows dependency edges. Removed tasks leave the active DAG and keep their attempt history. The scheduler keeps old attempt IDs, fences, events, and artifacts. Integration freezes the revision it consumes. Use a new run after integration starts or for a changed base or authorization.
