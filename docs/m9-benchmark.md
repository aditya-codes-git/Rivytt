# M9 workload benchmark

The benchmark creates a disposable Git checkout of the parcel dispatch project. It implements two independent features, rate quotes and manifest counts, against one HTTP and browser contract. The base deliberately fails feature checks. The candidate must pass all eight checks before its private ref can publish.

```powershell
node tools/benchmarks/benchmark.mjs --rounds 2
node tools/benchmarks/benchmark.mjs --chatgpt --rounds 2
```

The first command replays the reference edits. The second asks one Codex worker to author both edits in a single proposal through the existing ChatGPT sign-in. Rivytt validates edits and checks against the approved fixture scope. If the proposal passes verification, each comparison arm replays its exact edits. A rejected or unavailable model result is reported separately and the comparisons use the reference edits. The harness accepts no checkout argument and creates work under `.m9/`.

Each comparison begins with a fresh run at the same owner commit. The single-bundle arm combines both edits and both task checks. The serial and parallel DAGs assign one feature and its task check to each of two nodes, keeping that graph identical across the worker-count comparison. All three run the same final suite. Timing includes plan submission, isolated execution, verification and private publication. The one-author result includes proposal time. There is no interactive review delay in these disposable fixtures. The benchmark rotates arm order, records observed attempt overlap and measures quality from passing checks at the exact published commit. An additional case confirms that two independently tested competing edits produce a merge conflict with no publication. A loopback smoke test separately exercises the trusted reference build's page, browser module, quote and manifest routes.

This workload measures orchestration on one small project. Compare the serial and parallel DAGs for scheduler effects. Use the single-bundle arm to see the cost of splitting the same work. The live authoring measurement includes one model call and does not estimate variation across model runs, bigger repositories, or other hardware.

Git runs now use the process-isolated structured test verifier for every plan. A run needs actual passing tests in every selected file. A verifier invocation is bounded to 18 seconds, 256 result events, 32 KiB of test diagnostics, and 128 KiB of captured runner output. Scheduler plans can set `launchLeaseMs` from 1,000 to 60,000 milliseconds independently of `leaseMs`. If omitted, the scheduler keeps the existing lease behavior. New Git runs allow 20 seconds for executor startup and continue to use a 10-second running lease. Startup grace cannot extend a running worker's fence.

## IPShakti opt-in

The benchmark, fault scenarios, and regression suite run against fixtures. IPShakti remains outside this work. Onboarding starts only after explicit authorization identifies the checkout and approves a dedicated branch, exact read and write scopes, a baseline, and release checks. Legal evidence or regulated-domain changes also require the review called for in the project specification. Record the approval for the exact integrated commit before any publication and obtain separate authorization for any remote action.
