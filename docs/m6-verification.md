# M6 acceptance evidence

[Quality workflow](m6-quality.md) · [Architecture decision](adr/0008-m6-quality.md) · [Fixture plan](../fixtures/m6/plan.json)

| Gate | Verification |
| --- | --- |
| A05, compatibility after a clean merge | Each task passes its own test. The integrated contract and release checks reject the combined API/UI behavior. The private publication ref stays absent. |
| A17, frozen acceptance | Plan admission rejects writes to contract checks, regression checks and separately frozen inputs. The runtime compares their blob IDs and file modes to the submitted manifest, then compares observed test coverage with the baseline. |
| A18, baseline evidence | The fixture reruns a known baseline failure and classifies it as pre-existing. The successful repair resolves it. A separate failure in the integrated contract is classified as introduced. |
| A21, bounded repair | A fresh successor corrects a failed task. It runs all gates again and needs new review receipts. A repeat of the same failed assertion trips the circuit breaker. A zero repair budget blocks at the first failure. |
| A24, commit-bound decision | An approval from the parent run cannot authorize a successor. A candidate with missing decisions produces `review_required` and no integration steps. |
| A25, independent evidence | The verifier rejects the failed candidate even when application code prints successful TAP counts. The report retains that text as diagnostics while recording a failed structured test case. |
| Owner checkout | The successful repair preserves the owner's index and dirty notes. The existing Git regression suite covers HEAD, branch refs, and untracked content. |

Reproduce the M6 scenarios with `node --test test/quality.test.ts`. The test suite supplies synthetic review receipts. The owner supplies independent review decisions for real work.

A separate [offline planner run](../.m6/verification/planner-revision.json) submitted a quality-enabled draft, revised its API task to add an already frozen check, and verified all three tasks at revision 2. It stopped for independent review before creating an integration step or publication ref.

`npm.cmd run typecheck` passed. The [full regression suite](../.m6/verification/tests.log) passed 52 tests with zero failures and three opt-in host tests skipped.
