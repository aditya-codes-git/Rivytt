# P04 isolation gate and independent regression work

**Status** P04 incomplete. P05–P13 have not passed their entry gates. Keep the installed 0.10.5 build unchanged. Candidate packages are local, unsigned QA builds using the existing version. No live account, API key, remote repository or real project is needed for these tests.

## Resume here

Docker Desktop's Linux engine pipe was unavailable. Starting a shared engine can restart unrelated containers. Use a confirmed clean environment. The runner targets the local Docker Desktop Linux named pipe, not arbitrary Docker contexts. Do not enable a release based on Node permissions, a mock, or an image name.

1. Review the profile in desktop/isolated-check.mjs and verify the official Linux amd64 Node 24 Alpine image and digest. The candidate digest came from the Docker Hub tag manifest. Image provenance and runtime enforcement remain unqualified. No automatic pull.
2. On a clean test engine with the exact digest installed, set RIVYTT_CHECK_DOCKER=1 only in the test process. Run node --test test/isolated-check.test.mjs. Review CLI metadata on the target Docker version. A skip does not count.
3. Prove independent containment beyond the built-in Node probe, including host sentinel reads/writes, descendant teardown, output flooding, forced interruption during create/start/remove, stale files and owner hashes. Resolve any unconfirmed containers by exact ownership before retry. Review receipt durability and limits. Run the positive desktop demo, B4 and B5. Keep execution disabled until qualified.
4. Resume the ordered [phase plan](implementation-phases.md) after the P04 gate. Later prerequisites include signing and rights, clean Windows and independent users, a disposable authorized forge, and separate paired-host consent. No automation, publication or remote pairing was enabled.

## Reusable changes and evidence

- P04. Versioned commands, bounded input snapshots, approval digest and single-use ticket, local container runner, cancellation and receipt metadata. Three unit tests passed. Docker test skipped. Packaged negative demo passed in .desktop/restricted-check-9gTzPM/result.json with a screenshot. Candidate .desktop/candidate-1798276709582. The test driver is test/check-setup.mjs with desktop/check-smoke.cjs.
- P05 review only. Main keeps one packet. Renderer loads 16,384-character or 250-line pages. Oversize packets block. Review pagination and existing local bare Git and folder checks passed, five tests. Repair loop and delivery gates remain.
- P06 existing starter only. Ephemeral per-window origin, GET/HEAD, exact assets, expiry and cleanup. Grant test and native Electron click, CSS, reload and Node isolation test passed. No template or HTTP runtime qualification.
- P07 conversation only. First event schedules a refresh without allowing new events to postpone it. One in-flight read, settled prefix digest with full resync. Two replay and continuous event tests passed. No supervised Core migration. Provider-side authentication remains unchanged. Google remains buffered.
- P08 presentation only. Shared board and sidebar attention projection for the selected run. Four task-view tests passed. No durable cross-task projection, queue, fork or delegation.
- P09 internal packaging only. Four Electron fuses checked after writing, default ASAR removed and unexpected assets blocked. Release audit test passed. Disabling file protocol compatibility broke local module startup. Kept compatibility enabled. RunAsNode disabled required spawning bundled Node with IPC directly. Packaged synthetic provider smoke passed all five scenarios in .desktop/candidate-1798276578468/providers/result.json before the restricted-mode UI changes. No live latency, signature, usability or public release claim.
- P10–P13 remain gated. Do not expose a network listener or transfer credentials.

Reference choices from the existing Orchestrator comparison were settled transcript replay, needs-attention surfacing and scoped preview access. No third-party implementation was imported. Preserve the separate research files outside implementation commits.
