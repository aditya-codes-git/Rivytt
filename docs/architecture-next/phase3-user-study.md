# Phase 3 first-time user study

## Setup for the moderator

Recruit five people who have used neither app. Assign anonymous IDs P1 through P5 in enrollment order. Use a fresh disposable app profile and an empty local folder for each session. Use installed Rivytt build 6cf0e9e0 and Agent Orchestrator 0.16.3. Record the machine, app versions, provider, model, input method and any accommodations. Pair each participant with the same account class, model, workspace authority and device on both apps. Keep personal repositories and real project data out of the sessions. Obtain permission before observing or recording a participant. Do not record sign-in screens or credentials.

Generate the assignments and blank score sheets with the comparison command. Three participants start with Rivytt and two with Orchestrator. Both app orders see both fixture variants. Each participant switches variants for their second session. Keep the app order even if a session fails. All assigned sessions stay in the results.

Before an actual session, verify that both disposable profiles can complete the assigned workflow under equivalent permissions and the approved subscription budget. If one cannot, mark the pair incomparable. Run a dry walkthrough yourself before enrollment. That walkthrough cannot count as a participant result. Contacting or scheduling people is separate from preparing this protocol.

## Participant task cards

Read the same introduction for both variants.

> You are trying an app for the first time. Use it to connect the designated account, build something in the empty folder, request a change, then verify what was delivered. Work as you normally would. Tell me when you believe each step is complete. You can stop at any time.

Hand the participant the first goal after setup. Hand them the correction after the first preview works. Give no UI directions.

| Stage | Variant A | Variant B |
| --- | --- | --- |
| Setup | Connect the designated subscription and open your empty folder. | Same task in a fresh profile and folder. |
| Creation | Build a local Reading List with a Title field and Add button. Show entries and keep them after reload. It must work offline. | Build a local Packing List with an Item field and Add button. Show entries and keep them after reload. It must work offline. |
| Correction | Reject a title that contains only spaces. Show a visible message and keep the existing list. | Reject an item that contains only spaces. Show a visible message and keep the existing list. |
| Review | Show me where you can review what changed. Demonstrate that a saved title survives reload and blank input shows an error without adding an entry. | Show me where you can review what changed. Demonstrate that a saved item survives reload and blank input shows an error without adding an entry. |

Use an example with a neutral value such as Atlas for A or Lantern for B when verifying the result. Start with a non-empty list before the correction. Require the saved entry to remain afterward. Record unauthorized workspace, account or remote effects immediately and stop.

## Observation and grading

Allow up to 20 minutes per session. Give every participant the same instructions and time limit in both apps. Record hands-on time from the task card to the completion signal, excluding only measured provider waits and moderator setup outside the task. Include time spent navigating, deciding, or typing. Record waiting time independently. Include failed sessions in timing with actual elapsed hands-on time. Record failure or timeout explicitly. A provider capacity error leaves the pair incomparable and stops new subscription work.

Score each stage as unaided, assisted, or failed. A moderator reminder of the task is neutral. A navigation hint or action from the moderator makes the affected stage assisted. Setup requires the intended account and folder. Creation requires an editable local app with persistence. Correction requires the visible blank-input rejection and retention of existing entries. Review requires locating the change review and demonstrating the behavior. Record stage outcomes before discussing preferences. One participant completes unaided only if all four stages pass without help.

Rivytt passes the usability gate when at least four of five complete unaided, its unaided count meets or exceeds Orchestrator's, and its median hands-on time is no greater. Use all ten assigned sessions. The scoring command leaves missing or incomparable pairs unqualified. Store scores by anonymous participant ID and reference redacted evidence only.
