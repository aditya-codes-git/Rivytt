# U2 · Local repository intelligence and decision memory

Windows build 0.11.0-internal.31-fca49b67, source b9eb812. Reproduce with `node test/u2-demo.mjs "<installed Rivytt.exe>"`. The runner creates a fresh temporary Git project, separate desktop data, one offline Codex peer and five application launches. Only the runner edits the fixture. No live subscription benchmark.

## Installed walkthrough

1. Open **Checkout totals**, select **Ask**, open **Workspace → Context**, and ask “How does a checkout total reach the UI?” Use **Suggest ranges for my question**. Select money.js and panel.js. Save “Keep integer cents until display.” with both ranges and approve. Send. Both citations open their expected definitions. The recorded request contains the decision and question, with neither the ignored source marker nor the test marker.
2. Reopen on an alternate branch with identical files. Context requires review and hides the decision. Return to main, rename money.js to pricing.js and reopen. The old approval remains invalid. Suggestions contain pricing.js and omit the old path.
3. Restore the original name and bytes on main. Reopen the decision. Inspect its revision, account, expiry and both file ranges. Forget it. The grant disappears, and the stored conversation no longer contains the decision. This revokes future reuse. It cannot retract previously sent content.
4. Reopen with 10,000 eligible files. Type during a suggestion refresh, cancel, then request suggestions twice. Typing took 16 ms while the lookup was active. Cancel removed the in-flight lookup. Cold indexing took 32,107 ms after restart. Warm refresh took 1,047 ms and reused all 9,999 source entries. The remaining file was the ignore policy. These are single observations, not percentiles. Earlier serial reads exceeded the 85-second demo deadline twice. The final worker opens up to 16 files concurrently.

## Gates and limits

- Ranking was committed at b028888 before the ten synthetic questions were run. Each expected definition ranked first, including its line beyond the initial 40 lines. The corpus has 100 distractors, ten opaque modules and ten importers. This measures lexical retrieval on a controlled fixture, not general semantic understanding.
- The discovery worker retains one metadata graph for a project, branch, policy and account generation. It resolves local imports and test relationships again on each request. Supported patterns include JS/TS declarations and relative imports, simple Python imports and common Go/Rust declarations. No compiler-level resolution. Up to 8 MiB of source is indexed. Full-text ranking separately checks up to 64 candidates. Neither inventory nor ranking grants permission.
- Decision memory is one editable, seven-day decision per task, persisted in the existing context grant. Reopening validates sources, policy, branch and recipient before returning the note. Approval, citation and dispatch re-read source. Changing or forgetting a decision retires the old permission. Local index metadata is rebuilt after worker exit.
- Typecheck, UI build, command schema check and 41 targeted tests passed (p03, p03-residual, t14, t15, ux, r1-discovery and u2). Covered cancellation races, expired or changed decisions, recipient changes, cross-project isolation, renames, deletions, ignore policies, bounded history and exact provider packets.
