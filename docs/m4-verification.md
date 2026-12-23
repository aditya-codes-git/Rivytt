# M4 acceptance evidence

21 December 2026. [Planner workflow](m4-planner.md) · [Revision ADR](adr/0006-m4-plan-revisions.md)

Type checking passed. The [full default suite](../.m4/verification/tests.log) passed 43 tests, including all 5 M4 tests. The 3 opt-in M1 and M2 host tests were skipped in this run.

| Gate | Verification |
| --- | --- |
| Repository map and context | Detect a dirty checkout and read the original Git blob instead of the edited working file. Record test inventory, approved source paths and blob IDs. Exclude sensitive paths and reject credential-like source excerpts. |
| Validated AI proposal | Require ChatGPT login and structured Codex output. Reject unexpected tool activity, scope escalation, unapproved checks, deletion without approval, arbitrary commands, missing acceptance criteria, and cyclic dependencies. Clarification-only proposals remain drafts. |
| End-to-end scheduling | Import a proposal, revalidate it at submit, schedule through M2, and publish a passing M3 Git candidate. Preserve the owner checkout and index. |
| Revision and evidence (A20) | Reopen a paused run, retain the unchanged API attempt, and invalidate the changed web task and its downstream notes task. Verify both original and new web receipts against the immutable envelopes of their own revisions. Reject revision after Git integration starts. |
| Scheduler compatibility | Migrate a version-one journal. Keep its existing event and initialize plan revision history. |

A [live ChatGPT-authenticated Codex plan](../.m4/chatgpt-be64fd29/draft.json) proposed two dependent tasks. Both passed their checks and the final regression suite published commit `9e29c5540a8829997c80bd205459e96fa83896a3`. [Published result](../.m4/chatgpt-be64fd29/result.json)

After switching to ChatGPT login, type checking and [seven targeted authentication and provider tests](../.m4/verification/chatgpt-auth.log) passed. The tests supplied synthetic API-key environment variables and verified that the planner excluded them. A simulated API-key login was rejected.

The documented CLI example saved a [repository map](../.m4/verified-6b926695/map.json), [validated draft](../.m4/verified-6b926695/draft.json), [web task packet](../.m4/verified-6b926695/web-context.json), and [published revision-one result](../.m4/verified-6b926695/result.json). The published commit is `f87be47a8ccb8756da42a83a1f2409fdf7c5a7f9`. Editing the saved plan without changing the source proposal caused submission to reject the draft before creating state.
