# T1.5 · One composer and durable goals

Internal.16 is an unsigned Windows candidate installed alongside prior builds. Existing shortcuts are unchanged. The model is separate from the packaged CPU runtime. The end-to-end speech quality gate is open.

## Desktop walkthrough

1. Open a disposable project. Select **Auto** in the request mode menu. Use **Auto account** or pin a specific login. The choice of mode persists for that task.
2. Enter “Explain how the expense filter works. Do not edit anything.” Check the intent and recipient. Review the exact suggested paths before disclosure. Decline to keep everything local. A real Send can spend subscription quota.
3. Try “Outline a plan for a portfolio.” This uses the read-only chat route. Approval is either once or up to five total submissions within an hour for the same project, route, account and matching scope. Open **Goal history & permissions** to revoke saved approval.
4. In an empty folder request “Build a counter website.” Inspect the private plan. For an existing clean Node fixture try “Fix price.cjs rounding” beside a matching price.test.cjs. Unsupported changes need manual review. No automatic Apply or push.
5. Select **Voice setup** for the separate English model. Its native confirmation shows source, size and removal. The microphone opens a local window. Hold the button or spacebar, release and edit the transcript before Send. Cancel or switch away to discard. Reopen the conversation to inspect its goal history.

## What was measured

- Node regression run passed 35 tests across Core recovery, commands, context, discovery, starter and early T1.5 coverage. Expanded T1.5 tests passed 9/9, including the original five. The first development set had 20 prompts. An explanation containing “strategy” was misclassified as planning. After correction a separate frozen set of 12 passed. These are English rules with a conservative manual fallback. This does not establish general language understanding.
- Source Electron activated Auto, tested missing model handling, canceled an empty transcript, injected editable text at the transcript boundary, sent a question, plan and browser change using an offline Codex peer, double-clicked Send and reloaded history. Three user messages, two approval decisions, one draft, zero owner files. Account routing, including Google-only, used fixtures. No live sign-in, quota or API key required.
- The isolated Electron session loaded the packaged Whisper WebAssembly engine with placeholder model bytes and a fake microphone. It exercised permission denial, silence, recording, cancellation, blur, switching tasks during delayed decoding, duplicate completions and shutdown. The test never invoked speech inference on placeholder bytes. No raw audio is written by the recorder. The production bridge accepts only the final text. The speech window has its own in-memory session and an allowlist of local assets. Default workspace media access stays denied.
- Typecheck, UI build, generated command check, packaged workbench, 125%, 150% and 200% regressions passed. Vite still warns about chunk size. Full Auto interaction was replayed in source Electron. Packaged regressions used the existing workbench and scale harnesses.
- Local evidence under .desktop includes t15-reg.log, t15-goal-check.log, t15-goal-ujyqh4, t15-mic-aFU5Qo, t15-demo.log and t15-release.txt. Keep user profiles, recordings and model files outside Git.

## Open gate

No separate model-download consent was recorded during this run. After opt-in installation, point RIVYTT_MODEL_DIR at the directory containing whisper-tiny.en.bin and run Electron with test/t15-voice.cjs --glossary. The trial generates speech in memory using Windows synthesis and checks six terms, including the negation. Model provenance and SHA-256 are pinned to the [English tiny model](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny.en.bin). Verify actual speech accuracy and the complete dictated demo before closing the phase. No microphone recording from the user is required for the synthetic trial.
