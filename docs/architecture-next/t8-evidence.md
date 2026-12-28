# T8 · Everyday experience

New tasks open in Auto with one composer for text, dictation, context selection, and Send or Stop. **Auto options** opens the account and mode controls. Manual modes, model and effort controls for eligible accounts, Source Control, and both themes remain available. Returning to a task restores its draft, selected view, open file changes, and pane widths.

**Search workspace** opens the command palette with keyboard focus in the search box. Search projects, tasks, commands, and files in the current project. The project rail groups pinned tasks and items that need attention. A blocker opens its relevant workspace view. Use **Resume previous task** to return to the saved view and focus. Ctrl+P opens the palette. Alt+1, Alt+2, Alt+3, and Alt+4 open Chat, Changes, Checks, and Board.

Discussion presets apply to one project, account, and reviewed scope for up to five requests or one hour. Choose the preset while approving a discussion, then inspect or revoke it in **Goal history & permissions** or Settings. The default is **Ask every time**. Repairs, source edits, and publication keep their separate approvals.

## Internal.24 verification

- All 23 targeted Auto permission, task view, and provider command tests passed. Typecheck, command schema check, and renderer build passed. The existing bundle-size warning remains.
- Final installed keyboard demo created a fresh task with advanced controls closed, inserted a synthetic transcript through the dictation boundary, opened a real local diff, followed a different task's check blocker, and resumed the expanded diff with the original draft and pane width. It also tested file search, pinning, and 100 alternating keyboard switches over 4.84 seconds. No model was asked to produce the seeded correction.
- The final installed demo verified both themes, OS reduced-motion semantics, 125%, 150%, and 200% zoom, a collapsed rail without clipped text controls, and accessibility-tree labels for dictation, composer, and Send. Axe found zero violations. One rule at 125% still required manual review.
- Two Auto sends acknowledged at 21.2 ms and 34.1 ms. Stop confirmed at 47.8 ms. An earlier sample reached 318.9 ms when approval raced the first paint. The final flow gives the Auto status a paint opportunity before approval. These local samples do not establish release percentiles.
- The preceding candidate with the same timing fix passed installed workbench and Windows scale-factor tests at 125%, 150%, and 200%. Across those synthetic provider fixtures, maximum acknowledgement was 29.3 ms, maximum usable-delta-to-paint was 36.3 ms, and maximum Stop confirmation was 27.3 ms. The final candidate additionally verified the collapsed rail at 200% zoom.
- The separate Whisper glossary fixture ran the installed offline model against synthetic speech and verified the expected instruction. The keyboard walkthrough uses the resulting text boundary to keep the navigation test deterministic. No physical microphone or live subscription was used.

Screenshots and the test result are in .desktop/t8-current-7f0328a1. The final installed manifest SHA-256 is D75A386FBE0511FB61AF262E0B00F141D5B5142D245BA06C051976F4A40A4A4D. The install left existing shortcuts in place. No API key or IPShakti files were used.

## Independent trial

Give a participant a disposable project, a second task with a blocker, and an available offline voice model. Ask them to open the project, dictate a defect, review its proposed change, visit the blocker, and return to the same diff with their draft intact. Repeat using only the keyboard. Start with Auto options closed. Record completion, time, wrong turns, and each facilitator intervention. For the screen reader run, record the announced roles, names, status messages, and focus at the palette, composer, blocker, and resumed diff. An automated accessibility tree and axe scan can catch implementation defects but cannot substitute for that user trial.
