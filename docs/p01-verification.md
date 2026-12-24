# P01 · readable conversations

24 December 2026. Rivytt 0.6.1. Scope follows [P01](architecture-next/implementation-phases.md). No provider streaming or session migration was introduced.

## Changes and visible demo

Assistant replies now render headings, lists, emphasis, tables, links and code with react-markdown and remark-gfm. HTML is inert. Images are replaced with labels. Only HTTP(S) links are eligible for an explicit external-browser click. Message content causes no automatic network requests. Code blocks and full messages have copy controls. Windows clipboard line endings may normalize to CRLF. Stored message text remains unchanged.

Open a saved discussion, scroll to a formatted reply, copy code and select text. Narrow the window, open Settings and disable **Format assistant replies** to see escaped source. Enable it again. Press Ctrl+K, type a request and send. The UI acknowledges receipt before waiting for a complete provider response. Duplicate submission is blocked locally as well as by existing request IDs. No simulated streaming appears. Old history still loads in pages of 100.

## Acceptance evidence

The native test uses a temporary fixture folder and fake account. It exercises the actual installed renderer and preload with the existing conversation controller. It never authenticates or uses a real provider. The separate packaged shell smoke exercises the installed executable and dashboard boundary.

|Gate|Result and artifact|
|---|---|
|Existing message bytes|Stored message-array hash unchanged after rendering and copying. Original portfolio Markdown remains unchanged after sending.|
|Malformed input|Unclosed fences render safely. Script, image event handlers, JavaScript and file URLs are inert. Only the intended HTTP(S) anchor exists.|
|No automatic loads|Network interception records zero HTTP(S) requests during the fixture.|
|Copy and selection|Native clipboard checks cover code and original Markdown. Browser selection and focused composer survive.|
|History and view stability|998 saved messages plus a request/reply reach 1,000. Initial render mounts 100. Loading earlier history preserves the viewport anchor. Reading older activity exposes a jump control.|
|Visible demo|Installed dark screenshot, escaped fallback, reply and acknowledgement captures. Narrow light/dark screenshots inspected alongside automated width and focus checks.|
|Keyboard and motion|Ctrl+K reaches composer. Duplicate form submission dispatches once. Effects-off and emulated reduced-motion disable animation.|
|Accessibility|Three axe WCAG A/AA audits report zero violations. Each retains two incomplete checks. These require human review and are not accessibility certification.|
|B1 local acknowledgement|20 synthetic sends. p95 11.0 ms, maximum 11.2 ms on this machine in the final installed trial. First long-history request acknowledged in 23.7 ms.|
|B2 instrumentation|Fixed stage sequence tested with a fake Codex executable. Worker and context markers are opt-in to preserve old one-response IPC callers. Both provider integrations retain identity checks.|
|Compatibility|TypeScript and renderer build pass. Eighteen targeted tests cover accounts, Google-only reasoning, starter, planner, profiles, conversation and Source Control coordination. Thirteen further tests cover desktop lifecycle, local-only Ollama, permissions, archives and emergency stop. Two manual Git tests and the folder lifecycle regression also passed, for 34 distinct tests. The folder regression required the opt-in timing fix.|
|Package|Installed 0.6.1 shell reports packaged true, sandbox/context isolation enabled, no Node access and guarded management IPC. Installer retains prior releases and updates shortcuts.|

Artifacts are local, ignored by Git. [Installed UI result](../.desktop/p01-final/result.json), [screenshots](../.desktop/p01-final/formatted-dark.png), [fallback](../.desktop/p01-final/escaped-fallback.png), [reply](../.desktop/p01-final/reply.png), [packaged shell](../.desktop/p01-installed/packaged-shell-final.json), [regression log](../.desktop/p01-regression.log), [compatibility log](../.desktop/p01-compatibility.log), [timing assertions](../.desktop/p01-timing.log), [provider fixture stages](../.desktop/p01-provider-timing.json), [delivery hashes](../.desktop/p01-delivery.json).

Final installed executable is `C:\Users\Aditya\AppData\Local\Programs\Rivytt\0.6.1-2729acab\Rivytt.exe`. Desktop and Start Menu shortcuts point there. Installer checksums passed and 103 packaged source files match this workspace. The previous 0.6.0 installation remains available. Markdown dependency license notices ship under `desktop/renderer/licenses/Markdown-notices.txt`.

## Timing semantics and limitations

The renderer keeps the last 100 stage records in localStorage under `rivytt-ui-timing`. Records contain schema version, request ID, stage and monotonic elapsed milliseconds. `acknowledged-frame` and `response-frame` are animation-frame callbacks, approximations of presentation opportunity rather than physical display measurements. Errors and context suggestions also count as responses. No stage records claim model first-token latency.

The desktop retains at most 100 chat/draft records in `operation-timing.json` under its user-data directory. Correlation uses the same request ID. Marks separate worker ready, approved-context ready, authentication start/ready, provider start, first wire frame, provider completion and validated response. Parent receipt times measure observed elapsed time and include IPC delay. Final identity validation occurs before the response-validated marker. First frame can be protocol metadata, not text. Missing stages mean the operation did not reach them. Total time is recorded on errors too.

No prompts, source, emails, account fingerprints or credentials enter timing records. Instrumentation cannot fail the operation. No full durable event system is claimed. Ordinary chat remains buffered and provider startup/authentication behavior is unchanged. No real cold/warm provider baseline or CLI comparison was run. Those measurements remain pending. Synthetic timings establish the local path only.

## Rollback and reproduction

Disable **Format assistant replies** in Settings. The setting persists, escaped source remains selectable and the original messages are untouched. No data schema migration occurred. For full release rollback, close Rivytt and launch the previous installed version directly. It uses the same version-1 conversation archive. Timing files are optional and ignored by old releases. Never overwrite owner files during application rollback.

Run `npm.cmd run typecheck`, `npm.cmd run ui:build` and the targeted test files listed above. Run Electron with `test/p01-ui.cjs`, setting `RIVYTT_P01_APP_ROOT` to the installed `resources/app` directory and `RIVYTT_P01_QA` to a fresh fixture output directory. The test opens a visible isolated window and uses synthetic provider responses. Packaging follows `desktop/build.mjs` and its generated installer. Do not substitute real project directories or credentials.

The renderer grew from approximately 253 kB to 442 kB of uncompressed JavaScript, approximately 135 kB gzip. This is the cost of the Markdown parser and GFM support. No general startup-speed improvement is claimed. Existing architecture documents were already untracked before P01 and were left outside implementation commits. IPShakti was not inspected or changed.
