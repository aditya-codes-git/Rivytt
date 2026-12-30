# Phase 2 qualification

## Installed walkthrough

1. Open a disposable empty folder in Auto, choose a connected provider and leave Approve for me selected.
2. Send “Build an offline expense tracker with editable expenses, date and category filters, totals and persistent data. Make it work on mobile.”
3. Wait for the two browser sizes and integrated checks. Choose **Open app**. Use the saved index.html for persistent personal data. Each internal preview has its own disposable browser storage.
4. Send “Add CSV export.” in the same session with the same account. Open the new preview and export filtered rows. The original files stay unchanged until **Apply to folder**. A changed base or verifier blocks submission.
5. For an unrelated app try “Build an offline tip calculator. Split a bill between people. Put the calculation in src/split.js and layout in styles/grid.css.”

The seeded failure qualification uses deterministic local provider processes. It intentionally introduces one filter defect. Production accounts may return different code and do not receive an injected defect.

## Live installed results

Windows candidate 4aaf9171, source 7efdaf9. The installed desktop ran one isolated profile per subscription against a fresh synthetic folder. No API keys. No real repository content. All four generations passed without retries or dialogs. The provider timings below include process and identity work. They are single measurements, not latency percentiles.

| Subscription | Tracker | CSV follow-up | Revision fingerprints (prefixes) |
| --- | ---: | ---: | --- |
| ChatGPT via Codex | 103 s | 121 s | 8e1946be441a and ce447a507a48 |
| Google via Antigravity | 33 s | 33 s | 1435b629341c and 6aa886071636 |

Each proposal passed the independent behavior contract on its first attempt. After private integration, Open app loaded the reviewed result. The second revision remained private. A separate sandboxed process wrote a Travel expense for 15.50 to the first revision. A fresh process loaded the CSV revision under the same isolated origin, verified the saved row and total, and compared the exported CSV header and data. Both subscriptions passed. Internal previews still use disposable storage.

Four of eight authorized calls consumed. No live proposal needed a corrective request. The deliberately broken offline fixture proves the correction path separately. Another live trial requires fresh consent.

## Gate evidence

| Gate | Result and scope |
| --- | --- |
| Offline ledger | Passed in the packaged desktop with zero dialogs. Rejected the broken combined filter at 390 px, sent the failed criterion and previous proposal back once, then verified 390 and 1100 px. Same-chat CSV passed on the first proposal. |
| Independent behavior | Empty state, negative amount, add, edit, delete, filtered sum, inclusive date boundary, combined category and dates, page reload, persistent removal and filtered CSV text were exercised. Replayed against the reviewed file set before private publication. Screenshots are private PNG files in the draft directory. |
| Second app | Tip calculator passed invalid split and two numeric examples at both widths with separate helper and stylesheet files. Missing files, invalid paths and broken interaction attempts are rejected. |
| Dirty Node project | A new nested ferry endpoint fixture reproduced the error and repaired the 409 response. Compared SHA-256 of source, test, manifests, staged/unstaged and untracked files, index and HEAD, plus all refs. Verified no changes to owner state. First disclosure required authorization. |
| Runtime repairs | Installed synthetic Node, Python and Go proposals ran real checks. Docker negative tests covered missing dependencies, empty test runs, network isolation, cancellation and substituted checks. |
| Framework | Packaged T10 run passed the private React, Express and SQLite profile, retained rows through API restart, opened two terminals, exercised the locked multi-package workspace, stopped sessions, tested native Vite HMR and hydrated the Next.js Pages export. Separate installed run repaired the mobile submit regression on the same lease and preserved the SQLite rows. These tests acknowledge private lease and disclosure prompts. |
| Cache and isolation | Warm framework runs requested no downloads. Missing dependency refusal, corrupt archive, workspace link confinement, Git conflicts, stale heads, private worktree isolation, concurrent file changes and non-Git backup restoration passed targeted tests. |
| Selective application | Packaged build 2cf0760e verified the two-file ticket repair, selected only cost.cjs, and issued a separate private commit after rerunning the original check. Applied the selected change, checked label.cjs remained unchanged, then restored and compared all original bytes. The test simulated explicit apply and restore confirmations. Stale omitted sources and changed checks fail closed. |
| CI | [Private draft PR 3](https://github.com/aditya-codes-git/rivytt-s5-fixture-e8a99e99/pull/3) used a disposable branch with synthetic statuses. Rivytt read failure at 9231c3b, rejected the stale write after the head changed to 68eabe9, then observed pending and success. Duplicate refreshes produced the same fingerprint. Posted a synthetic review, closed the PR without merging and verified main stayed unchanged. Offline tests cover single-attempt retry and independent reviewer routing. No Actions runner was invoked. |

For a completed single-task Node repair with one independent check and existing text files, expand **Review selected files** under the result. Clear unwanted files, edit replacements or add file-level comments, then choose **Verify selected**. A separate task holds the new evidence. Apply and restore remain explicit for folders. Git checkouts retain the private result. This workflow does not offer per-line threads or partial application of arbitrary task graphs.

## Support matrix v2

Windows desktop, Node 26, Docker Desktop Linux engine. Run npm from the existing pinned lock. The tested stack profiles and their size limits are documented in [T10](t10-evidence.md). The test harness neither installs arbitrary dependencies nor runs discovered package scripts.

- Offline HTML, classic JS and CSS support four explicit local helpers in src or styles in addition to the standard entry files. Helper names and verifier inputs freeze before dispatch. Named contracts cover the ledger and tip calculator. Interactive builds without explicit outcomes must demonstrate a visible change from a safe primary button. This is a responsiveness check. Static documents retain structural checks.
- Qualified Node endpoint repairs use one direct-import test with at most four existing sources. Changes overlapping those inputs cannot be silently replaced. Python and Go use their bounded [runtime profiles](t1-t9.md).
- Browser contracts reserve at most two provider attempts per goal, within the existing Core journal deadline. Assertions run outside the page's main world. The corrective prompt uses fixed failure labels, never executable page text.
- The CSV follow-up reuses prior generated sources only under the same identity and reviewed revision. It verifies CSV content in a visible text area. This is not proof of an OS file download.

## General-purpose interactions

Describe the goal and add short examples in the same prompt. For example, “Build an offline badge maker. Enter Olive in Name, select Blue from Team, click Create, expect Olive Blue. Enter Kai in Name, select Green from Team, click Create, expect Kai Green.”

Rivytt freezes up to four examples of eight actions each before generation. Each example starts with fresh browser storage. Actions use literal labels, native fields and buttons. The result must appear after the last action as a visible text node. Obscured, ambiguous and sensitive controls fail closed. Raw page content cannot enter a retry prompt.

The installed badge demo rejected a solution that always used Blue on case two at 390 px. The corrected implementation passed both cases at both widths. The installed counter exercised automatic primary-action detection. Nine sandboxed Electron checks covered negative and positive cases. Another 24 targeted tests passed covering dispatch, GitHub, behavior parsing and preview isolation.

## Reproduction

Use `node test/phase2-demo.mjs "<installed Rivytt.exe>"` for the ledger and follow-up. Run again with one of `--behavior`, `--tip`, `--nested`, `--python`, `--go` or `--subset`. Keep Docker running for runtime repairs. Each test creates a separate temporary profile. Run `node --test test/phase2.test.mjs test/preview.test.mjs test/delivery.test.mjs` for focused negative checks.

## Test runs

- The broad local run passed 63 tests with no skips, including Docker checks, private integration, source control, conflict handling, and GitHub simulations. This run used an isolated copy on the system drive before the final selective review changes.
- Later focused runs passed 21 tests and then six tests including the added stale-subset cases. Counts overlap. Node type checking, renderer TypeScript, UI build and command schema generation checks passed. Vite warned about the bundled main chunk.
- Installed builds ce9e1e2f and 50179faa covered the synthetic runtime and framework demos. The first calculator run caught a mismatch between generated checks and the folder seed allowlist. The fixed version reconstructs the trusted seed from the bounded asset set. The first Go run reached the smoke timeout during private integration. Its repeat completed.

## Limits

The saved ledger retained a Travel expense and total of 15.50 across two separate sandboxed Electron processes with one disposable browser profile. The in-app preview remains ephemeral. Free-form natural language outside the supported step grammar, arbitrary stack support and unrestricted same-session evolution remain open. Comparative parity and release qualification remain separate.
