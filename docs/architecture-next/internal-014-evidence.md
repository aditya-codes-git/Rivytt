# Internal.14 qualification update

This Windows candidate extends [internal.12](s4-s7-evidence.md). The local load protocol remains [S7](s7-protocol.md). This run had separate permission for eight synthetic calls per subscription. Seven per provider were used. No API keys, private projects or new remote writes were needed.

## S4 and S5

Open a disposable Node web project with a broken button. In Browser preview choose **Start Node server**. Check readiness and logs. Change styles.css in the isolated terminal and watch the preview refresh. Switch panes and reconnect. Right-click the button and describe the expected newly visible text. **Fix and verify** reproduces the failure, asks before sharing source and tests the proposed change in a separate browser. Review the plan and run independent checks before applying anything. Stop the terminal to release its container.

The supported server is a dependency-free server.cjs listening on process.env.PORT inside the existing ten-minute networkless Docker lease. The bridge permits bounded web assets and simple JSON API requests. No host port opens. Arbitrary frameworks, dependency installation and general browser automation remain outside this demo. Private terminal edits stay in that lease. Visual repair targets the reviewed source snapshot. Screenshots stay local.

Both subscription-backed button trials passed the fresh interaction check and produced a plan without modifying the original. Total elapsed including setup and failing baseline was 26.37 s for ChatGPT and 39.81 s for Google. An earlier hidden-window capture failed during setup. The fixture now waits for a usable surface. The desktop replay uses a synthetic provider.

GitHub feedback stays bound to the responsible worker across chat switches. Refresh manually to pull new feedback. The prior disposable repository pilot remains the live evidence. No webhook or background polling claim.

## S6 discussion timing

Three calendar turns per route per provider. All twelve answers correct. Times in milliseconds. Direct means Rivytt's adapter without Core. Each route started with a fresh session. Google turns are independent and buffered.

| Route | First completion | Second | Third |
| --- | ---: | ---: | ---: |
| ChatGPT Core | 8083 | 2021 | 2560 |
| ChatGPT adapter | 5899 | 2772 | 2925 |
| Antigravity Core | 12023 | 11834 | 11673 |
| Antigravity adapter | 13936 | 11817 | 12788 |

ChatGPT Core first usable text arrived at 7941, 1903 and 2432 ms. First text flushes immediately. Google discussion skips schema finalization while proposals retain structured validation. Google's observed Core median fell from 19521 ms in the earlier two-turn pilot to 11834 ms here. Provider variation and sample size prevent attributing that difference to the change alone. The old buffered ChatGPT route is not comparable. No provider p95 or raw CLI parity claim.

## S7 failure record

Two synthetic terminal-load trials stalled on the turn following a stop after 75 and 20 completed samples. A trace replay caught a capability reply reaching Core before the worker cleared its busy flag. Its rejection also carried the previous request ID. Persistent replies now release the worker synchronously and overlapping calls receive their own trace. The regression covers a forced overlap and twenty immediate follow-ups. No automatic retry was added.

Keyboard fixture setup initially lacked a standalone test and then failed the baseline test count. The corrected fixture runs a named Node test. The keyboard path asks a question, interrupts a follow-up, approves a private check, edits a private copy, reviews and approves a plan and starts work. It asserts a passing worker and unchanged original. Native confirmation is simulated. Independent novice and screen-reader sessions are still required.

## Targeted validation

- Internal.14 installed alongside previous builds with shortcuts unchanged. Manifest SHA-256 C98C1B25E34DA2762493A10F0B4165FED900FE6D667CFF490703B8146E6A9EFD. All eight installed cases passed in s14-demo.log. Split, visual repair with reload and two confirmations, workbench with no missing toggles, 125/150/200% scaling, recovery in 742.6 ms and positive Docker checks. The long Docker check fenced locally in 4.9 ms and took 373.4 ms to stop. No labeled Rivytt containers remained.
- 47 targeted tests passed on internal.13. After the worker fix, all 23 tests in the overlapping Core, provider and command subset passed, including the new regression. No full-suite claim.
- Source Electron with the handoff fix, synthetic turns and real Docker PTY output of 411,442 characters. Across 100 turns, acknowledgement p95 was 33.4 ms (max 109.6), usable partial receipt to second frame p95 was 46.6 ms (max 109.1). Twenty stop confirmations took at most 42.5 ms. Eighty uninterrupted responses reached the final frame in a median 862.6 ms. These are frame estimates. The final busy-error trace correction was verified separately by the overlapping request test.
- The earlier workload measured 428 ms discovery, 152 ms for 100 transcript updates and 1 ms worst local read/status during 720,625 terminal characters. SQLite-full simulation preserved history and blocked dispatch. Core kill after dispatch recovered once without replay. These fixtures do not simulate host-wide storage loss.
- Reproduce locally with Electron running test/s7-sample.cjs and then node test/s7-report.mjs with the printed directory basename. Use --keyboard separately. Fixtures and private logs stay outside version control. Local evidence under .desktop includes s7-load-PmrFGI, s7-load-5sPMlj, paired-93gtJP, visual-GIlqpy, visual-SsyEjH, s13-reg.log and s14-reg.log.

## Still open

Independent users must attempt the keyboard workflow without coaching, including a screen-reader trial. Record assistance, disclosure comprehension and recovery failures. Use a disposable Windows VM with Docker for actual disk exhaustion and engine outage. Complete held-out project and mixed workload trials with matched raw CLI and tool baselines before qualification. No further subscription usage is scheduled.
