# T15 · Integrated product acceptance

Status: independent walkthrough pending. Auto is available by explicit choice in new tasks. Existing tasks retain their saved mode. Manual modes are available under **Auto options**. Sending can open Accounts if an Auto goal requires a subscription and none is connected.

## Independent walkthrough

Give a first-time user the task below and a fresh Rivytt profile with Docker available. Record what they do without coaching. Let them use their own authorized subscription and a disposable folder.

> Connect one AI account. In an empty folder, dictate “Build an expense tracker using React and SQLite.” Run the app and add an expense. In the same task, ask Rivytt to fix the supplied mobile expense submission defect. Find the evidence and changes, then decide whether to apply the repair to the private workspace.

Use a session prepared with the synthetic mobile defect from the T15 smoke in `desktop/t10-smoke.cjs`. The repair checks a fresh private build of that revision on both widths. Voice setup, model download, disclosure, new dependency downloads, and publishing are separate decisions.

Record completion, time to first visible response, elapsed time to checked preview or diff, and each decision after Send. Count required consent separately from navigation or repeated setup. Record any wrong route, abandoned step or need for manual help. Verify the source folder and Git refs before and after each run. Repeat routing with ChatGPT only, Antigravity only and both connected.

## Current checks

- Typecheck and renderer build passed. The existing Vite bundle size warning remains.
- Eleven targeted goal tests passed on the final code. Two additional Docker tests passed for interruption and recovery. They verified Stop across both workers and kept completed work when one worker exited.
- The installed run used **Try Auto** from the empty thread and verified the React and SQLite preview, data persistence, the locked workspace, two terminals, Vite HMR and Next.js. It used fixtures and local Docker. A duplicate submission after stopping returned a recovery message and left the workspace stopped. The startup needed one private workspace approval with the dependency cache already prepared.
- The first installed live run used ChatGPT and Antigravity on the synthetic non-Git dashboard. Three calls, including one repair attempt, took 114,663 ms from submission to result. Both module checks passed. The integration check failed and Rivytt withheld the draft. The request omitted the shared metric requirement. The original files were byte-identical afterward.
- The first live follow-up stopped before disclosure. The question started with “Which” and ended with a formatting instruction, so Auto did not recognize it as discussion. The classifier now recognizes that question form.
- The follow-up desktop smoke passed a ChatGPT-only discussion in the disposable Git repository in 7,194 ms and an Antigravity-only discussion in a non-Git folder in 16,769 ms. Each used one subscription call and disclosed no source. These timings cover submission through response validation. They do not measure first visible text.
- The clarified mixed repair stopped in 56,223 ms after two calls. The login candidate verified. Rivytt rejected the analytics candidate at the proposal or local verification scope boundary and withheld the combined result. The source files stayed byte-identical. Keep the scope checks and qualify a repair that passes them.
- The mobile checkout fixture reproduced the mobile failure, passed at both widths after repair, opened fresh preview assets and passed independent diff review. The run used a synthetic provider. The first run exposed hidden verification intent in the collapsed composer. The composer now shows the criterion before Send.
- The Windows candidate installed alongside earlier builds without changing shortcuts. Its manifest SHA-256 is D76009A8F35C41FEC3B652AF9001F76400A3BF509F75829D156934BC7750719F.

The first qualification used seven of eight approved subscription calls. A fresh approval covered the repair-only qualification below. Subscription token spend was unavailable. No API key or remote publication was used. IPShakti was untouched.

## Live repair qualification

The desktop smoke ran the same two-file Node repair three times. Two independent checks and the integration check passed in every run. Each result reached the Changes view. The ChatGPT run used a disposable Git repository. The Antigravity and mixed runs used non-Git folders. The approval checks required both assignments to stay on the pinned provider in the single-provider runs and use different providers in the mixed run. The original source files stayed byte-identical.

| Route | Calls | Submission through verified result |
| --- | ---: | ---: |
| ChatGPT only | 2 | 100,606 ms |
| Antigravity only | 2 | 62,659 ms |
| ChatGPT and Antigravity | 2 | 39,746 ms |

The six calls used subscription logins. No retry or fallback was needed. This measures one run per route and includes local checks. Reproduce with `node test/t11-setup.mjs <fixture-directory> --t15-live` and the desktop smoke runner only after obtaining a new call budget.

## Same-workspace mobile repair

The built-in React and SQLite starter supports scoped repairs to `src/Expenses.jsx` while the workspace runs. Request **Fix mobile Add expense button, expect Saved** on the failing fixture. Rivytt checks the current revision in an isolated build, asks once before sharing the component and synthetic steps, then checks the replacement on both widths. Open Browser to inspect the evidence and source changes. **Apply to private workspace** updates the original private lease after checking its revision. A stopped lease discards any proposal that has yet to be applied.

The installed Windows test reproduced failure at 392 px with a passing desktop baseline, verified the replacement at 392 and 1280 px, and rejected a mismatched review ID. Applying kept the original lease and both SQLite rows. The selected folder stayed empty. The fixture peer received no SQLite rows, server source or styles. This test used no live calls. The test receipt and captures are in `%LOCALAPPDATA%/Temp/rivytt-t15-installed-041831`.

Typecheck, renderer build, generated command check, and 24 targeted checks passed. The installed build's manifest SHA-256 is 024892CE265C393012236E489D31EF75E356D740B8AB16C55E100227AFFF0980. Existing shortcuts were preserved.

## Gates still open

- Have an independent novice complete account setup, real dictation, verification and review. Count avoidable decisions and measure the first visible response in that walkthrough. Leave Auto opt-in until the relevant profile passes.
