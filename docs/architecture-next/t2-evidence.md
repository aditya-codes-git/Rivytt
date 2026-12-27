# T2a · Private Node repair

Internal.17 adds a limited Auto repair route. Open a clean folder or checkout, select Auto, describe a fix and review the recipient, paths and check. Try the invoice example in test/t2-fixture.cjs. Inspect Changes and Goal history & permissions after the repair. Applying remains separate.

## Measured scope

One identifiable .test or .spec file using node:test and one to four directly imported JS modules. The existing private workspace, typed replacement proposal, scope question and Docker broker stay in charge. No arbitrary model commands. A missing match routes to manual review. The import scan is conservative and cannot resolve general dependency graphs. The test body stays local. The worker sees approved source, allowed paths, the goal and pass/fail counts. Retries include previous proposed edits.

The budget is 210 seconds, one inspection, up to three provider requests, three proposal compilations and five checks. Each step reserves a slot through Core before execution. SQLite retains hashes, timestamps, statuses and check counts. An interrupted request stays uncertain. The journal does not replay an unfinished provider call. Repeated failure, stale source, changed test, missing evidence or blocked access stops delivery. Verification covers the frozen test. Requirements outside that test need human review. Test output alone cannot attest to the honesty of arbitrary project code.

## Evidence

- Source Electron with offline peer, test/t15-desktop.cjs --repair. One approval, two unchanged owner files plus unchanged test, six steps, before/after content in Changes. Local captures under .desktop/t15-goal-5TsdOW. The synthetic peer received no test body.
- test/t2-pilot.mjs ran once offline and once with approved subscription profiles in isolation. Both live workers received the same disposable invoice bug. Three held-out cases failed initially. Both fixed two files in one request, then passed 3/3 on the candidate and 3/3 on a fresh run. Restart returned identical histories. ChatGPT provider step took 16,001 ms and Antigravity 22,241 ms. These single observations include CLI overhead. No latency distribution inferred. Two of six authorized requests used. Run offline by default. Obtain fresh permission before setting RIVYTT_LIVE_PILOT=t2-repair.
- With RIVYTT_CHECK_DOCKER=1, 30/30 tests across core, isolated-check, repair and t15 passed. Includes cancellation and detached descendant cleanup, network isolation, repeated failures, changed inputs, approval conflicts and recovery. Five additional t2 tests passed including simulated Core loss after reservation, duplicate rejection, clock exhaustion, cancellation, modified check, external import, missing module and denied network. The real Node runner initially reported an empty file as one pass. The broker now rejects its file-level fallback and ambiguous totals. See .desktop/t2-reg.log and .desktop/t2-unit.log.
- Typecheck and UI build passed. The live pilot preceded the final empty-file and capability guards. The final Electron demo and real Docker denial tests exercised those changes without extra subscription use.
- Installed candidate 0.11.0-internal.17-b3ae17cc passed workbench and 125%, 150% and 200% scaling. Existing shortcuts unchanged. Manifest SHA-256 C106A89E74EB434C869BF1E83F7056A13B230D565BF8522AC2369189392A4BA5.

## Remaining T2b

Dependency preparation and separately pinned Python and Go execution still require their own approval boundaries, demos and denial evidence. Network installs require fresh scope. No new language runtime or dependency installation was authorized here.
