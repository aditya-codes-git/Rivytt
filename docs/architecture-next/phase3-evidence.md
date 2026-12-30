# Phase 3 engineering evidence

## Nested inventory fixture

Core revision c90f1cd. Run in PowerShell with the existing pinned Docker image.

```powershell
$env:RIVYTT_CHECK_DOCKER='1'
node --test test/phase3.test.mjs
```

- Six nested CommonJS modules, two fixture accounts. Each chain has three ordered modules. Independent Node checks run privately. All six checks run again alongside one integration check. The source folder remains unchanged.
- The second run took 72.6 seconds through Core. Paired adapter overlap measured 1898, 1698 and 1553 ms. Count each interval once. Fixture peers deliberately delay replies. These measurements establish concurrent dispatch only.
- A separate scheduling test holds stock counting until the importer starts. Revising validation invalidates the validator and importer while preserving four verified slots. This exercises checkpoint logic only.
- New worker slots use IDs 9 and 10. IDs 5 through 8 retain historical repair semantics. Each account stays reserved through its repair.
- Current bounds are two accounts, six selected modules, colocated Node checks and one integration check. Static discovery supports literal relative paths. Dynamic dependency discovery and competing edits to shared files remain outside this fixture.

## Open gates

End-to-end routing benefit, live providers, installed steering and stop, extension permissions, scheduled repair drafts, reliability, accessibility and the comparative suite remain unqualified. See [Phase 3](agentic-execution.md). No parity claim.
