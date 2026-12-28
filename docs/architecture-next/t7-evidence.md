# T7 · Continuous GitHub work

Open a task with an assigned worker and an original request. In **Source Control → GitHub**, load a private issue with an open PR on the matching feature branch. Enter the acceptance criterion and approve **Watch PR checks**. Rivytt polls one opted-in task per minute while it runs. Each feature branch can have one watcher. The approved watch survives restart. **Stop watching** revokes the watch and discards any pending observation.

The Board moves a task to **Needs you** when observed CI fails or the current head receives review feedback. Open the card to see the owner, original goal, acceptance criterion and full commit SHA. **Draft follow-up** rechecks the remote and local heads, then opens an Auto draft pinned to the same worker. The draft contains local task context and verified commit metadata. Issue bodies, review messages and CI logs stay outside the handoff. The user reviews the draft and sends it.

The manual actions remain available. On the revised clean commit, run the local check and confirm CI for the same SHA. **Review CI retry** targets the failed GitHub Actions attempt returned for that head. Check feedback can come from other CI integrations. The retry control is specific to GitHub Actions. [GitHub Actions rerun endpoint](https://docs.github.com/en/rest/actions/workflow-runs#re-run-failed-jobs-from-a-workflow-run)

Rivytt asks separately before retry, reply and merge. Merge requires a clean feature branch, a fresh local receipt, green checks and a mergeable PR. It supplies the reviewed SHA to GitHub's merge endpoint. The effect ledger keys the intended write independently from the transient view stamp, so refreshing cannot replay an uncertain write for the same operation. After a timeout, inspect Recovery and refresh GitHub state before deciding what happened.

## Scope

Polling reads the approved GitHub repository and branch. It does not inspect the working tree every minute. Routing and writes recheck local scope. The watcher pauses when GitHub access or the pinned owner changes. Local-only mode makes zero GitHub requests. There is no webhook or automatic publishing.

## Internal.23 verification

- Thirty targeted tests passed across GitHub, Source Control, Core recovery, command schemas and desktop workflows. Twenty-four tests passed in the follow-up regression run after the Source Control admission fix. Typecheck, schema generation check and renderer build passed. The existing renderer chunk warning remains.
- GitHub fixtures verified duplicate and reordered feedback, revoked access, account drift, late observations after Stop, untrusted content containment, protected branches, changed heads, offline zero-request behavior and uncertain write replay denial. Core tests verified durable receipts and no replay after a lost acknowledgement.
- The installed desktop demo moved the failing task into **Needs you**, showed its exact head and acceptance criterion, and opened the scoped Auto draft for its owner. It reviewed a seeded correction through the actual Source Control diff. It denied a merge while the revised head's checks were pending, ran a real local Docker check on that head, then performed exactly three fixture writes after separate approvals for CI retry, reply and merge. The demo used a synthetic GitHub service and made no model calls. No live issue, workflow or PR was changed.
- The desktop demo caught a race between Source Control refresh and GitHub review. The final build preserves the review panel across status refresh and queues read-only status behind active operations. Installed T7 demo and workbench smoke passed on the final build. Existing shortcuts were not changed.
- Local screenshots and result are in .desktop/t7-verified-d6442726. The final install manifest SHA-256 is 79189CC54428A32C370B93B96FA3A3223A1B72F9B5F12F388376BA471824D729.
