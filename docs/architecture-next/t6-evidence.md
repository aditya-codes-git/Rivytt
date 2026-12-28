# T6 · Context and provider continuity

## Demo

Open a disposable project in Rivytt. Choose **Ask / discuss**, select an account and ask what the project does. In **Context**, suggest ranges, read the previews and approve the exact sources. The panel shows the recipient and source bytes. Click a citation in the reply to inspect the original approved range.

Ask a follow-up with the same account and approval. Choose a different account and inspect the review prompt and history count. Approve the sources for that account. Its request starts without the first account's conversation or project note.

A project note records a fact or decision you reviewed against selected sources. The approval binds it to those hashes, the branch, ignore policy and account identity for seven days. **Forget project note** revokes that scope and retires its provider thread. Review the remaining sources again to continue sharing. Earlier chat remains visible locally. Historical citations use receipts that omit the note text.

## Scope

Local discovery uses question terms, explicitly named paths, package manifests and recent modification times. The scanner retains the existing search cap and reports omitted files. Package manifests provide dependency context. Rivytt does not build a complete dependency graph in this phase.

Codex can reuse a qualified thread with the same account, model and approved context. Antigravity uses the existing buffered route. Unsupported steering uses the queued correction workflow. Previous turns are eligible only when their recipient ID, identity generation and context key match. Legacy discussion approvals need one fresh review to bind them to a branch.

## Verification

- Unit and worker tests cover source citation, path ranking, branch and source changes, expiry, account switching, unsupported options and cancelled or late replies. Exact approved ranges remain bounded to 64 KiB. Prior history reconstruction remains bounded to 12 KiB.
- Installed desktop context smoke uses disposable sources and two synthetic account profiles. It verifies the reviewer UI, citation, same-scope follow-up, account switch, forget control and stale-source rejection. The provider smoke uses a synthetic app-server peer and buffered Google launcher. Protocol evidence from these fixtures does not qualify subscription latency.
- The fixture records full and warm prompt sizes and generation request counts. Warm reuse can cut repeated input while still making one provider request per turn.

## Internal.22 results

Typecheck, renderer build and all 22 targeted tests passed. The renderer retains its existing bundle-size warning. Both packaged demos passed. The first candidate exposed a session event reading transfer metrics before the final response. The corrected build passed the same flow and a targeted regression test. The final install manifest SHA-256 is B5240A1B9F264F4C570144FB0EC512AC2DCAC4B1FBF528A8DDF9BBEABA2BF143.

Local evidence lives in .desktop/t6-final-p03-4126b376 and .desktop/t6-final-p02-88a5a183. The first directory has screenshots of approval, citation, follow-up and account switch. The second has the provider UI and stage timings. Narrow dark and light layouts passed the smoke audits.

| Measure | Result |
| --- | --- |
| B1 send acknowledgement paint | 5 samples, p95 31.2 ms by nearest rank |
| B1 Stop request to local confirmation | 3 samples, max 25.5 ms |
| B2 usable delta receipt to paint | 2 samples, 23.9 ms and 29.5 ms |
| Buffered reply receipt to frame | 1 completed sample, 12.3 ms |
| Matched cold and warm Codex protocol fixture | 938 ms cold and 716 ms warm. Same prompt and settings. The cold measurement includes startup and catalog discovery. |
| Matched prompt transfer | 853 bytes cold and 51 bytes warm. Warm avoided 802 repeated bytes. One generation each, so zero generation calls saved. |

The B1 and B2 samples passed the phase budgets on this machine. The sample counts are too small to qualify release percentiles. Both demos used synthetic local peers and no API key. IPShakti stayed outside the test scope.
