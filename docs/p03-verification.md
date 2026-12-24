# P03: Review source before sharing

Rivytt 0.8.0 implements P03 from `docs/architecture-next/implementation-phases.md`: local discovery, exact discussion ranges, recipient-bound approval, traceable history, citations and revocation. It preserves P01 rendering, P02 connections, existing planning and execution, folder projects and manual Source Control. P04 execution containment is not part of this release.

## Use the feature

1. Open a project and choose **Ask / discuss** and an account.
2. Open **Workspace → Context**. Type a question, then choose **Suggest ranges for my question**. Discovery and preview stay local.
3. Review suggestions, or filter paths and choose lines manually. Add the reviewed ranges. Remove unwanted ranges or exclude a file. Inspect recipient, source bytes and omitted history.
4. Optionally write a short reviewed note for decisions worth retaining. Choose **Approve for [account]**, then send.
5. Open an inline source citation or the reply's **Shared sources**. The viewer checks the original grant and shows its exact approved range.
6. Editing a selected file, changing ignore rules, changing account identity or revoking sharing requires fresh approval. A stale retry fails before starting model generation. Preview the changed file, add the refreshed range and approve again.

Approval alone does not send a request. Editing the selected scope disables Send and revokes previous authority. Account changes do not silently transfer consent. Revocation also interrupts and fences an active discussion, discards its provisional reply and retires the cached conversation connection. A later completion cannot publish success. Revocation cannot erase source already received by a provider.

## Scope and bounds

|Area|Behavior|
|---|---|
|Discovery|Metadata-first inventory, at most 20,000 entries and directory depth 32. Project-local `.gitignore`, `.ignore` and `.rivyttignore` rules apply, including nested rules and supported negations. Dependency/build directories and sensitive paths are excluded. User-wide Git excludes are not imported.|
|Local search|Transparent lexical ranking; at most 64 candidate files and 8 MiB of body reads. Up to six suggestions with reasons. The UI reports files omitted from bounded search and offers manual path selection. No embedding service or model call.|
|Discussion source|Current working files, including uncommitted edits. UTF-8 text only, at most 1 MiB per file; 8 KiB per range, 24 ranges and 64 KiB total approved source. Preview includes numbered lines, byte counts and hashes.|
|Manifest|Project root, revision, recipient identity generation, canonical path spelling, exact line ranges, full-file and range hashes, retrieval reason, exclusions, ignore-policy digest, approved note, source budget and approval time. Stored privately; public message views expose only citation labels. Changes invalidate authority.|
|History|Reconstruction includes only completed messages from the same recipient generation and approved context. At most eight messages, 12 KiB of prior-history JSON and 1,800 UTF-8 bytes per prior message, with omission/truncation counts and message IDs. The current question is sent in full within the existing input limit.|
|Reviewed note|User-curated text, at most 2 KiB, with approval revision and time. It belongs to one conversation and grant. There is no automatic summary or cross-project memory.|
|Native continuity|Connected provider threads manage previously shared turns separately. The reconstruction budget does not cap their resident history. Source, note or permission changes retire the connection. The 16 KiB instruction/reply reserve is an estimate, not measured model admission or usage.|
|Citations|Only source IDs in that particular reply's private receipt resolve. Invented IDs and arbitrary file URLs cannot open source. External edits or new exclusions refuse the old citation; the app never substitutes current text under an old hash.|
|Legacy execution|Plan changes retain existing committed-source/folder-snapshot semantics and original limits. Desktop cloud planning also binds explicit whole-file approval to recipient, source hashes, owner hashes and ignore policy. Existing offline starter and imported-proposal paths remain available.|

Credential detection is heuristic. Known credential paths, credential-like names, binary data and detected credential-like content are refused. A detected secret anywhere in a file blocks even an otherwise clean range from that file. This is defense in depth, not proof that every possible secret is detectable. Users must inspect previews before approval. Symlinks, junctions, hardlinks, traversal, normalization/case aliases and changing file identities are denied. Reads are allocation-bounded and verify identity and size before and after reading.

## Acceptance gates

|P03 gate|Verification|
|---|---|
|No source body before consent|Operation-level capture verifies missing grants fail before the fake provider starts. Native installed demo checks no capture exists before approval and Send. Local previews never enter provider payloads automatically.|
|Secrets and excluded files absent|Captured request contains only the approved large-file excerpt. Dummy secret, ignored file, removed test file and unselected lines are absent. Local ignore, credential, binary and exclusion fixtures pass.|
|Stale hashes invalidate|File edits, altered preview hashes, policy changes and changed recipients fail validation. The installed demo edits the selected file externally and confirms no extra provider call, followed by fresh review and reapproval.|
|Citations resolve exactly|Installed reply opens lines 1491–1530, containing validation at line 1500. Tests reject fabricated IDs, stale content and excluded citations. IDs are resolved against the originating message's receipt.|
|Budget, omissions and recipient|Context panel shows recipient, ranges, bytes and reconstruction omissions. Tests enforce source/note/history limits, preserve the complete current question, and exclude other-recipient or revoked-scope history.|
|Path tricks|Tests cover case mismatch, traversal, a hardlink and a Windows junction. Canonical discovery rejects linked or unsupported entries.|
|Manual scope and revocation|Native demo adds two reviewed ranges, removes one, approves one, refreshes after an external edit, reapproves and revokes. Controller tests fence late events after revocation.|
|10k-file B3 discovery|10,000 eligible files: metadata discovery 257.8 ms, within the 1 s target on this local Windows SSD fixture. Body search reads 1,408 bytes from 64 files and reports 9,936 unsearched files. Large plain folders open for discussion without requiring a Git repository. This is a local fixture measurement, not a universal latency guarantee.|
|Rollback and regression|Installed native demo switches to whole-file discussion, excludes the oversized file and approves the complete small test file. P02 installed native acceptance passes both fake provider paths, live deltas, warm reuse, Stop and late-result fencing. P01 compatibility evidence is recorded below.|

The broad regression passed 45 tests across existing providers, profiles, planner, starter, permissions, operations, folder restore, Source Control, desktop lifecycle and Ollama local-only behavior. The final focused run passed 12 tests across P02 and P03 after the bounded-read fix. TypeScript and renderer builds passed. P03 installed acceptance passed in desktop, narrow dark and narrow light layouts, with zero automated accessibility violations. Three incomplete accessibility checks per P03 screen still require human review; automated audits do not establish full screen-reader usability.

P01 installed compatibility also passed: formatted output, copy, unchanged 1,000-message history, pagination, keyboard behavior, duplicate-send protection, both themes and 20 acknowledgement samples. Local acknowledgement p95 was 15.4 ms; maximum was 213.1 ms. The fixture disables Windows native-window occlusion and refocuses after reload so frame callbacks remain measurable. It retries only the transient `UnknownVizError` screenshot failure. These fixture changes do not alter production rendering or suppress test assertions. P02 installed compatibility passed independently. All 191 installed release files match the manifest; 109 packaged source files match this checkout. Both desktop and Start-menu shortcuts target 0.8.0. The runtime `ignore` dependency and its license are present.

All P03 provider responses used deterministic fake CLI fixtures with isolated user data. No paid model generation, API key or normal account credential was needed. The installed app keeps subscription-login routing; Google remains usable without Codex. IPShakti was not inspected, indexed, tested or changed.

## Evidence and reproduction

Local artifacts are ignored by Git.

- [Final focused tests](../.desktop/p03/final-focused.log), [broad regression](../.desktop/p03/regression.log), [10k-file discovery](../.desktop/p03/discovery.json).
- [Source native demo](../.desktop/p03/native-complete/result.json), [installed native demo](../.desktop/p03/installed/result.json).
- [Approved scope](../.desktop/p03/installed/result.json.approved.png), [citation viewer](../.desktop/p03/installed/result.json.citation.png), [stale-source refusal](../.desktop/p03/installed/result.json.stale.png).
- [Whole-file fallback](../.desktop/p03/installed/result.json.whole-file-fallback.png), [narrow dark](../.desktop/p03/installed/result.json.narrow-dark.png), [narrow light](../.desktop/p03/installed/result.json.narrow-light.png).
- [P02 installed regression](../.desktop/p03/p02-compatibility/result.json), [P01 installed regression](../.desktop/p03/p01-final/result.json), [delivery hashes and shortcuts](../.desktop/p03/delivery.json).

Run `node --test test/p03.test.mjs test/p02.test.mjs`. Prepare a new native fixture with `node test/p03-prepare.mjs <fresh-output-directory>`. Launch the installed executable with `RIVYTT_DESKTOP_SMOKE` pointing to the result JSON, `RIVYTT_DESKTOP_SETUP_FIXTURE` pointing to its setup JSON and `RIVYTT_WORKSPACE_SMOKE=1`. This explicitly selected smoke path uses only its fixture account and project. Remove these variables for ordinary use.

## Rollback

Turn off **Use line ranges for discussion context** in Settings. The previous grant is revoked and the manual whole-file selector requires fresh approval. Original limits remain: 8 KiB per complete file, 24 files and 64 KiB total. Re-enabling ranges also requires fresh approval. Existing planning/execution controls retain their limits.

Conversation archive version 1 remains readable; new private fields are optional. No database migration or account migration occurs. The previous 0.7.0 installation remains available for a full binary rollback, with user data preserved. Pre-existing untracked architecture planning documents remain outside implementation commits.
