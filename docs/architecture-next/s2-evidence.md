# S2 · Offline Node changes in internal.10

Unsigned desktop candidate 3b3bcaa. Manifest SHA-256 7F1AF3F63CF8E518FB281D8CD28F5A085CA01E603CF640158D4D0430B1D9C864. Installed alongside earlier versions with shortcuts unchanged. The [two demo timelines](s2-demo.json) count synthetic provider requests and elapsed repair time. No API keys or live subscriptions. Local checks used the real pinned Docker runtime.

## Try the demo

1. Open an empty folder, select **Expense tracker · UI + API** and describe a tracker. Select a connected recipient and review the offline recipe. Confirming a real account may spend subscription quota.
2. Inspect the proposed UI and API edits. Approve the private run, review the exact diff, approve publication, then open the preview. Applying to the owner folder requires a separate decision.
3. Start a new task in that folder. Choose **Locked Node project** and request an inclusive minimum amount filter in the UI and API. Review the proposed paths and test. In the verified preview add 0.99, 1.00 and 1.01. Set the minimum to 1.00. The two remaining entries total 2.01.
4. Restore the filter from its task to recover the original app. Restore the starter from the first task to recover the empty folder. Concurrent changes block conflicting writes.

## Evidence and boundaries

- Installed desktop fixtures selected both modes and answered the approval dialog once per goal. The starter passed in one proposal (13,275 ms). Reopening the same folder failed the new boundary check. A deliberately strict greater-than proposal failed too. Inclusive comparison passed twice on candidate 09732b74b8 (17,372 ms total). No owner writes occurred before application.
- The test harness used the private Git review and approval commands for delivery, checked both module paths in the diff, opened a hidden Electron preview from the published commit and exercised the UI. It compared the restored files byte-for-byte, then verified an empty directory. Local screenshots are in .desktop/date-ui-CHICW7/verified.png and .desktop/date-ui-tjJR4j/verified.png. Capture waits for paint.
- The browser preview runs the same UI settings and query function locally with network disabled. In Docker a separate loopback probe checks static routes, valid and invalid POSTs, boundary equality and denial of server source. The delivered app uses browser storage. Run node server.cjs from its directory and open http://127.0.0.1:3000/ after reviewing the code.
- An early private publication attempt caught a missing completed baseline test. The frozen starter now registers a Node test before loading the generated modules. Both packaged stages passed after the fix.
- Use test/installed-gates.ps1 -Executable <installed-exe> -Cases node,node-filter in that order. The second fixture reopens the first disposable project. The approvals are synthetic. The provider, delivery and preview checks exercise separate layers.
- Existing projects require a clean snapshot, npm lock v3, compatible Node 24.24.0, built-ins and relative imports. No package scripts, dependency installation, registry or external cache access. Unsupported dependencies are rejected. One test, eight workspace packages, twelve files in the graph, five import levels, four editable modules and three requests within 210 seconds. Dynamic import resolution, arbitrary web scaffolding and unrelated ecosystems remain outside this recipe. Existing Vite, HTTP, static starters and manual repair remain available.

## Targeted checks

Typecheck, generated command verification and UI build passed. The main bundle produced a Vite size warning at 510.30 kB. The serial Node run with RIVYTT_CHECK_DOCKER=1 covered test/s2.test.mjs, repair.test.mjs, isolated-check.test.mjs and templates.test.mjs. Nineteen passed. The fixture-dependent publication case skipped in that invocation and passed separately for both installed stages.

The held-out fare workspace exercised a read-only shared rate and rounding across two packages. Other cases covered a dirty checkout, plain folders, excluded imports, junctions, secret canaries, revoked approval, changed inputs, refused installs and fetches, unsupported Node version, network isolation, output flooding, cancellation, repeated proposals, three-request exhaustion, fresh validation, conflict protection and restore. No Rivytt lease containers remained. Local logs use .desktop/s2-tests.log and .desktop/s2-demo.log.
