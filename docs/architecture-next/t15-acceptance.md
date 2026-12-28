# T15 · Integrated product acceptance

Status: in progress. Auto is available by explicit choice in new tasks. Existing tasks retain their saved mode. Manual modes are available under **Auto options**. Sending can open Accounts if an Auto goal requires a subscription and none is connected.

## Independent walkthrough

Give a first-time user the task below and a fresh Rivytt profile with Docker available. Record what they do without coaching. Let them use their own authorized subscription and a disposable folder.

> Connect one AI account. In an empty folder, dictate “Build an expense tracker using React and SQLite.” Run the app and add an expense. Then ask Rivytt to fix a mobile checkout in the supplied failing fixture. Find the evidence and changes and stop before applying them.

The mobile fixture is defined in [the T5 demo](t5-evidence.md). This exercise uses two projects. Repair of the newly created React workspace in the same task remains a separate gate. The local starter matches the documented expense tracker profile. Voice setup, model download, disclosure, new dependency downloads, and publishing are separate decisions.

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

Seven of eight approved subscription calls were used. Subscription token spend was unavailable. The remaining call does not cover another complete mixed attempt. No API key or remote publication was used. IPShakti was untouched.

## Gates still open

- Qualify checked changes with each provider alone and a complete mixed change. The single-provider results above qualify discussion only.
- Qualify same-task mobile repair of the running starter. The current natural-language browser repair uses a fresh project snapshot.
- Have an independent novice complete account setup, real dictation, verification and review. Count avoidable decisions and measure the first visible response in that walkthrough. Leave Auto opt-in until the relevant profile passes.
