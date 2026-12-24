# P02 · provider connections and interruption

24 December 2026. Rivytt 0.7.0. [Phase requirements](architecture-next/implementation-phases.md). Implementation preserves subscription sign-ins and version-1 conversation archives. Planning and app generation retain their restricted proposal workflow. P02 adds discussion session behavior, not autonomous tools.

## What users see

Open a project and choose **Ask / discuss**. Select a ChatGPT or Google account using the existing provider picker. Codex model choices come from the connected CLI catalog. Effort choices appear only for a selected model that advertises them. Google currently shows disabled model and effort overrides with an explanation. There is no provider fallback.

While waiting, Rivytt names the current stage and selected account. A qualified Codex connection displays provisional Markdown as actual answer deltas arrive. Reasoning events are never displayed. Full acceptance waits for completion, schema validation and a second identity check. **Stop response** remains available during a turn. Interrupted partial text is marked incomplete and cannot satisfy any plan or approval. Errors discard provisional content. Final replies record the account label and resolved model when available.

Codex reuses a thread while its qualified host remains alive and approved source, model and effort are unchanged. The footer describes whether that reply reused a thread. After cancellation, process loss, changed scope or app restart, the next request reconstructs context from approved history. Google uses independent buffered turns. It does not claim live deltas or native continuity.

## Supported contracts and limits

|Area|Implemented boundary|
|---|---|
|C1 command ownership|Existing request IDs plus one active turn per conversation. Interrupt must name the current request. Late results and snapshots cannot complete a cancelled turn.|
|C2 delivery|Trace IDs fence worker messages. Native thread and turn IDs fence notifications. A process epoch and increasing view sequence prevent older poll responses replacing newer UI state. Notifications trigger coalesced reads, with polling retained for recovery.|
|C3 negotiation|Codex CLI **0.167.0** only for native threads. Probe version, initialize, verify ChatGPT identity and request the official model catalog. Confirm read-only sandbox, restricted tool network and no approvals on thread creation. Unknown versions use the restricted CLI path. Unsupported model or effort is rejected.|
|Account ownership|Worker cache keys include conversation and full registered profile configuration. Provider environment pins CODEX_HOME and file/auto credential mode, strips API keys and retains official authentication. Account comparison uses the same identity fingerprint as existing profiles. Normal startup notifications trigger verification rather than being mistaken for account changes.|
|Session binding|Private versioned optional metadata records thread, profile generation, adapter version and resolved model. Threads are ephemeral. Restart marks bindings unavailable and preserves transcripts. No credential copying or provider thread replay is attempted.|
|Lifecycle|At most four cached conversation/profile helpers, five-minute idle expiry, one active desktop operation. Account registry updates retire hosts. Explicit app quit terminates owned helper trees. Catalogue work queues behind user work and cannot cause account-switch failures.|
|Stop|Abort the provider or interrupt and close the native connection. Main has a three-second process-tree fallback. Unconfirmed shutdown quarantines new operations until restart. Completion after the cancellation fence is ignored.|
|Output pressure|64 KiB native frame limit, 1 MiB active output cap, 2,048 events per turn, 24,000 raw answer characters, 12,000 accepted answer characters. Snapshot coalescing uses 50 ms intervals. The existing Google byte and protocol limits remain.|
|Permissions|Discussion uses private temporary cwd, disabled shell/web/MCP/plugins and inherited tool restrictions. Unexpected tool items or permission requests terminate the native turn. This is the existing restricted trust boundary, not a new OS sandbox.|
|Compatibility|New archive fields are optional. Raw stored replies and original project files remain intact. Old versions retain their original workflow. No database migration, account migration, API key or new dependency is required.|

Code owners are `src/planner/session-host.ts`, `src/planner/provider.ts`, `src/codex-profile.ts`, `src/antigravity.ts`, `desktop/{main.cjs,operation.mjs,workspace.cjs,conversations.cjs,preload.cjs}` and the renderer. Native policy and protocol definitions were checked against locally generated CLI schemas under `.desktop/p02/protocol/`.

## Visible acceptance demo

The packaged smoke uses a separate user-data directory, fake credentials, a deterministic protocol peer and an empty owned project folder.

1. Open the saved fixture discussion and choose ChatGPT. Select the discovered fixture model and inspect its effort choices.
2. Send a question. Observe provisional text before completion and inspect the resolved model.
3. Ask a related question on the warm thread. Stop after partial text appears. Verify the provider PID has exited, the message is incomplete, and late completion is absent.
4. Reload and reopen the discussion. Interrupted history remains visible. Choose Google. Both overrides are disabled and buffering is explained.
5. Ask a question, then interrupt a second generation. Confirm the Google path remains buffered and the original account is unchanged.
6. Inspect the same controls at narrow width, in both themes and with effects off. Run the accessibility audit and preserve screenshots.

## Gate evidence

|Gate|Evidence|
|---|---|
|Live delta before completion and warm reuse|Native conformance peer and actual Codex subscription calls. The related question returned the remembered fixture word without including it in the second prompt. Two real delta callbacks arrived on each successful turn.|
|Both existing ChatGPT identities|Official account/read succeeded separately for both registered homes. No emails, credentials or tokens appear in the stored probe report. One profile received generation probes.|
|Google without Codex|Actual generateGoogle calls used only the Google profile and supplied history. Both related answers passed the fixture check. The independent Google path and absent-Codex behavior also remain covered by existing tests.|
|Interruption and late work|Native interrupt test, both-provider controller race tests, packaged Stop interaction and fixture provider PID termination. Cancellation preserves partial text as incomplete and rejects subsequent success.|
|Invalid identity or expired auth|Wrong identity, post-turn identity change and null account peers fail. Startup account notifications with the correct identity remain valid. Existing provider profile tests remain green.|
|Unavailable model or effort|Unknown model and unadvertised effort fail before turn dispatch. Disabled controls are checked in the Google native demo. Missing/older CLI disables native negotiation.|
|Stale events, disconnect and flood|Wrong thread/turn deltas are ignored. Disconnect, malformed envelope, tool request and oversized frame peers fail without automatic resubmission. Closed connections ignore further frames.|
|Scope, recovery and package|Project hashes and legacy workflow tests, optional binding metadata, unchanged archive version, native installed smoke and preserved prior installations.|
|Accessibility|Desktop and narrow light/dark axe checks report zero violations in the source acceptance run. Two incomplete checks per screen still require human review. Final packaged results are linked below.|

The broader regression run passed 38 tests across providers, profiles, planner, starter, conversation, native conformance, desktop lifecycle, manual Git, folder restore, local-only Ollama, permissions and operations. The final focused regression passed nine tests, including a new abort-during-authentication test and expanded policy and malformed-frame cases. TypeScript and renderer builds pass. P01 native acceptance also passed against 0.7.0, including 1,000 messages and a 20-send acknowledgement sample with p95 9.4 ms on this machine.

## Measured provider probes

These are small real fixtures, not a comparative benchmark or percentile distribution. Account reads and catalogs do not generate model output. Generation used brief word-memory prompts and low effort on the catalog-advertised `gpt-5.6-luna`. Each provider also received a cancellation probe. No private project source was sent.

|Provider and turn|First usable text|Completion|Continuity|
|---|---|---|---|
|Codex, first thread turn after discovery|3,525 ms|3,560 ms|New ephemeral thread|
|Codex, related turn|1,651 ms|1,710 ms|Same warm thread|
|Google, first turn|Buffered|17,888 ms generation process|Reconstructed history|
|Google, related turn|Buffered|12,334 ms generation process|Reconstructed history|

One initial Google probe reached a Windows temporary-directory cleanup error. Cleanup now retries only its exact owned directory asynchronously for known handle-lock errors. A validated result is no longer hidden by that cleanup failure. Persistent locks can still leave an owned temporary directory after retries. A durable cleanup janitor belongs to P07. This cleanup has no permission to traverse user projects.

Timing logs retain P01 semantics and add `provider-first-text` and the renderer's `partial-response-frame`. The latter is an animation-frame callback after partial text enters the view, not a physical screen measurement. First wire frame can be metadata. Real completion figures do not include all UI or startup costs. Direct CLI comparison, broad cold/warm sampling and capacity benchmarks remain pending. Native warm continuity and model controls for Antigravity remain unqualified and disabled.

## Artifacts and reproduction

Local artifacts are ignored by Git.

- [Real identity/catalog probes](../.desktop/p02/live-probe.json)
- [Real Codex turns and interruption](../.desktop/p02/live-demo.json)
- [Real Google turns and interruption](../.desktop/p02/google-demo.json)
- [Conformance and replay](../.desktop/p02/conformance.log), [synthetic cold/warm timing](../.desktop/p02/replay-timing.json)
- [Full regression](../.desktop/p02/regression-full.log), [final core regression](../.desktop/p02/final-core.log)
- [Source native demo](../.desktop/p02/native-source2/result.json)
- [Final installed demo](../.desktop/p02/installed-final/result.json), [live view](../.desktop/p02/installed-final/result.json.live.png), [Google buffering](../.desktop/p02/installed-final/result.json.google-buffered.png), [interrupted history](../.desktop/p02/installed-final/result.json.interrupted.png), [delivery hashes](../.desktop/p02/delivery.json).
- [P01 compatibility acceptance](../.desktop/p02/p01-compatibility/result.json).

Run `node --test test/p02.test.mjs` for protocol and cancellation coverage. Run `node test/p02-prepare.mjs <fresh-output-directory>` for native fixture setup. Launch the installed executable with RIVYTT_DESKTOP_SMOKE pointing to the result JSON, RIVYTT_DESKTOP_SETUP_FIXTURE pointing to the generated setup JSON, and RIVYTT_WORKSPACE_SMOKE=1. That path uses isolated fixture data and never reads normal account credentials. Remove the variables for ordinary use. Existing P01 acceptance remains available through `test/p01-ui.cjs`.

## Rollback

Disable **Use qualified Codex thread connections** in Settings for subsequent requests. The restricted CLI route remains available. Google keeps its existing buffered adapter. A stopped thread never resumes automatically. Full release rollback uses the previous installed executable, with user data retained. Do not rewrite conversation archives or delete project files. Existing untracked architecture documents remain outside implementation commits. IPShakti was not inspected, indexed or changed.
