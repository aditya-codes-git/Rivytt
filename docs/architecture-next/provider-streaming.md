# Provider streaming and latency

## What ships

Antigravity uses the existing restricted CLI. The discussion adapter reads supported `agent_response` deltas and sends bounded provisional text through the same Core-to-chat path as Codex App Server. A final-only Antigravity response is shown after validation. Structured worker proposals remain buffered. The chat shows provider activity and local delivery stages as they occur.

The renderer acknowledges a send without delaying dispatch for a paint. The provider host sends the first usable snapshot immediately and coalesces subsequent snapshots at 16 ms. The chat renders provisional text without formatting and replaces it with one validated reply. Live snapshots do not force archive writes. Stop, account identity, and turn ownership still fence late output.

Antigravity reuses the existing account-scoped model catalog to resolve a selected variant. Missing or expired catalog entries use the normal model lookup. Before and after identity checks stay in place. A missing Microsoft Store Codex executable can resolve through the existing local CLI discovery path. The saved account binding and native qualification checks still apply.

## Verification

- `node test/provider-streaming.mjs <installed-exe> --samples=20` checks two installed fixture routes, first-delta paint, acknowledgement, and cancellation. The Antigravity fixture also checks model lookup and generation counts.
- `node test/provider-streaming.mjs <installed-exe> --live --paired` compares two installed turns per provider with the same subscription, model, effort, prompt, and reconstructed context through the direct adapters. Use live options only with authorization. `--live --once` runs one installed turn per provider.
- `node test/project-queue.mjs <installed-exe>` exercises structured delivery, independent verification, saved preview, account pinning, and restart.

## Live baseline

The paired baseline preceded the Antigravity catalog optimization. Samples used synthetic café menus. Times below are milliseconds. The direct baseline uses Rivytt’s provider adapter outside the desktop app with the same request contract. It measures app overhead and does not compare against either provider’s graphical interface.

| Provider and session | Installed first delta painted | First delta to paint | Added dispatch time |
| --- | ---: | ---: | ---: |
| Antigravity, first independent request | 18,268 | 47 | 767 |
| Antigravity, second independent request | 17,396 | 45 | 214 |
| Codex, reconstructed | 7,117 | 37 | 806 |
| Codex, warm | 1,727 | 47 | 111 |

These live observations are too few for a live p95. Google has independent requests even when the app and account are warm.

## Installed fixture results

The final packaged app passed 20 synthetic turns per provider. Acknowledgement p95 was 31 ms on both routes. First-delta-to-paint p95 was 44 ms for Antigravity and 91 ms for Codex. Each route also passed a stop during live output with the unsent draft and scroll position preserved. The Antigravity fixture performed one model lookup across the batch, with one generation per submitted turn.

## Final installed subscription check

The final build streamed text before completion on both subscriptions. Antigravity dispatched in 1,330 ms after model catalog reuse, compared with 7,661–7,883 ms in the installed baseline. First-delta paint took 27 ms after receipt, with the first text visible at 10,821 ms. Codex dispatched in 2,517 ms on a reconstructed session. First-delta paint took 32 ms after receipt, with text first visible at 5,728 ms. Codex recovered the missing Store executable through qualified CLI discovery using the existing subscription binding.

The packaged queue and structured build regression also passed. It kept both provider destinations, resumed across two restarts, and saved the verified app once in the same folder.
