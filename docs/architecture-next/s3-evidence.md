# S3 · Verified split handoffs

Unsigned Windows internal.11, installed alongside older versions with shortcuts unchanged. Implementation c860506 and 674f51a. Manifest SHA-256 9909C2607788C1FA0C46C42071F7DF81EBC66F778CB4959886A953C8C58104E9. Synthetic account adapters, real Desktop, Core and Linux Docker checks. No live spend.

## Repeat the visible demo

Run `./test/installed-gates.ps1 -Executable <installed Rivytt.exe> -Cases lead,split` with Docker running. Each case creates its own disposable folder and account fixtures. The script prints their locations. The lead fixture sends one request in **Split 2–4 tasks** with two accounts.

```text
Add currency
Define pricing contract
After 2: Build pricing API
After 2: Build pricing UI
```

1. Review each assignment, recipient, test, permitted handoff and budget. Worker 2 exits during the contract request. Currency still verifies. No dependent request runs. See result.json.1.png.
2. Choose **Resume split**, select the same account for serial execution and approve three remaining calls. API and UI both receive verified contract bytes. Each individual check passes. The shared check detects the UI conversion error. No plan or owner write. See result.json.4.png.
3. Resume, append “with correct cent conversion” to the UI task and approve one call. Three verified outputs get fresh local checks. All five combined checks pass on the same candidate. Review the four-task plan with two dependencies on worker-2. Stop before **Approve plan & create run**. See result.json.png.

Installed runs passed in .desktop/date-ui-WJ7BdL (lead) and .desktop/date-ui-l2AcPE (existing split, queue and fork). Three consent prompts. Five primary calls including the correction, one interrupted partner call. All four original modules remained unchanged.

## Targeted gates

- Five lead tests cover cycles, overlap, missing inputs, recipient changes, refusal, altered checkpoints, owner preservation, slot limits, capacity loss, cancellation, scoped inputs, replan invalidation and targeted retries.
- Eighteen focused regressions across delegation, Core, editor, Git, scheduler and workload passed with Docker enabled. Existing one-slot and two-slot fixture measured 9449 ms and 8582 ms respectively. Peak concurrent proposals were one and two. Timings include checks.
- Four follow-up cases passed, including strengthened Git byte comparison, repeat recovery after a modified artifact, split review invalidation and private checkpoint reload with duplicate request suppression, plus project rotation and FIFO admission. Two reran earlier cases with stronger assertions.
- TypeScript, command schema, UI build and installed cases passed. The UI bundler retains its large chunk advisory. No full-suite or provider latency claim.

## Boundaries

Use existing disjoint modules with matching Node tests and optionally one shared integration test. Use After 1,2: for direct inputs or Then for all preceding tasks. Approval authorizes those generated outputs for the named recipients. A failed account pauses its slot and dependent work. Resume requires a new confirmation. Unambiguous failures identify the worker. For a shared failure without unique attribution, edit the responsible instruction before resuming. Changed instructions invalidate descendants. Changed source or tests require renewed scope approval.

Checkpoints live in the local conversation archive. The renderer receives progress and resume counts, not private partial edits. Digest checks detect drift, not malicious rewrites of the entire local archive. Disable split with RIVYTT_CHECK_DOCKER=0. Final execution and publication keep their separate approval gates.
