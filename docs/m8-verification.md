# M8 acceptance evidence

[Dashboard guide](m8-dashboard.md) · [Architecture decision](adr/0010-m8-local-dashboard.md)

| Gate | Verification |
| --- | --- |
| Local API and scoped controls | The API test checks loopback, rejected Host and Origin values, missing control authorization, absent arbitrary file routes, and status and history reads. |
| A27 · Disconnect and replay | The API test reads a backlog of more than 190 events, disconnects during execution, pauses and resumes the run, then stops the dashboard server while its dependent task is running. Reconnection with `Last-Event-ID` replays newer events, and the original attempts finish without duplicate dispatch. [API test log](../.m8/verification/dashboard-api.log) |
| Run controls and evidence | The API test starts, pauses, resumes, and cancels runs. It also verifies owned log and check output. The Git integration test inspects the candidate diff, records an independent review and reads sealed integration evidence through HTTP. |
| A23 and A24 · Git approval binding | The Git integration test submits a stale commit through the approval endpoint and verifies rejection. The actual verified commit is accepted under the existing journal policy. |
| DAG and responsive layout | Real Chrome verified three tasks, the dependent task inspector, the Run button and live pass events. The 390 px viewport had no page overflow. [Desktop](../.m8/verification/dashboard-desktop.png) · [Mobile](../.m8/verification/dashboard-mobile.png) · [Browser log](../.m8/verification/browser.log) |
| Cloud authentication | A live dashboard control dispatched one synthetic Codex task using the existing ChatGPT sign-in. The independent check passed and the attempt evidence hash verified. [Host evidence](../.m8/verification/chatgpt-plus.json) |

The browser fixture uses the locally installed Chrome engine through its DevTools protocol. It can run against a fresh scheduler database seeded with `fixtures/m1/schedule.json`.

Typecheck passed. The [regression suite](../.m8/verification/tests.log) passed 58 tests with zero failures and three opt-in host cases skipped. The first parallel run hit two recovery-test timing limits under load. The complete rerun used `node --test --test-concurrency=2 test/*.test.ts`.
