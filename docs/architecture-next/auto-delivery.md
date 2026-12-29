# Auto delivery

New project chats default to Auto. A versioned goal-submit with deliver=true requests local completion. Manual mode keeps the earlier plan, review and publication controls. Existing unfinished static browser runs can opt in from chat with Finish automatically.

## Ownership

- Goals resolves the recipient and allowed scope. Sending the prompt permits prompt-only work. New source disclosures and cross-account handoffs require a scoped decision in chat. Decisions are ephemeral, task-bound and expire after five minutes. A canceled decision sends nothing.
- Workspace persists the delivery intent with the compiled draft before returning to chat. A single desktop controller queues deliveries because the embedded dashboard owns one selected scheduler at a time. Renderer events carry state only. Closing a panel cannot advance, approve or cancel an effect.
- Core submits the bound draft and checks candidate content against the run plan. The scheduler owns attempts, integration, cancellation, verification and private publication. Automated policy receipts name the machine reviewer and bind to the exact review packet. These checks do not establish semantic correctness or substitute for a human audit.
- The static starter opens hidden sandboxed desktop and mobile previews. Blank content, horizontal overflow or browser errors block automatic publication. Only an empty destination gets automatic folder application through the existing backup path. Other changes stay private. No Git push or deployment.
- Startup reconciles pending submissions before resuming saved delivery intents. The controller reads journal state and the folder receipt before advancing. It never calls the provider. A rejected review, stale scope, failed check or unexpected commit stops delivery. Ambiguous operations need inspection.

## Validation

Run node --test test/delivery.test.mjs test/t15.test.mjs test/t1.test.mjs test/bootstrap.test.mjs after building the renderer. Run node test/delivery-demo.mjs with an optional installed executable path. Add --restart to interrupt at review and resume from the same smoke profile. RV_REPLAY may point to a disposable expense fixture containing the four static starter files for an offline Google adapter replay. This test checks one prompt, no permission dialogs, visible chat output, saved files, preview interaction and reload. It does not spend subscription quota.
