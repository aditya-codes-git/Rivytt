# Decisions and implementation handoffs

All choices are proposed. Evidence keys refer to the [ledger](research-and-feature-matrix.md). Contract numbers refer to [architecture](target-architecture.md). No new dependency is approved by this plan.

## Decision log

|ID and choice|Alternative and cost|Migration and revisit condition|
|---|---|---|
|D1 KEEP Electron, React, TypeScript, Node and local SQLite. REFACTOR main-process operations into one supervisor (R1, R5, A1, H1).|A Go rewrite or distributed services multiply packaging, IPC and contributor costs. Node still needs process isolation for blocking work.|Move one command family at a time behind C1. Revisit after measured event-loop saturation under B4.|
|D2 REPLACE raw paragraph and polling as primary chat delivery (R2, O5).|Full-document rerenders or HTML injection are cheap initially but risky. Evaluate react-markdown with raw HTML off and an explicit URL policy. Review MIT and dependency notices before adoption.|Replay old messages through escaped fallback first. Keep polling for legacy runs. Revisit if long-thread paint misses B1.|
|D3 KEEP official login flows. REFACTOR provider adapters by capability (R3, O1–3, H3, A5).|One universal protocol hides differences. ACP reduces new adapter work but cannot guarantee identity or intercept every tool.|Wrap existing CLI first, enable persistent hosts per passing version. Revisit on each provider compatibility change.|
|D4 REUSE scheduler, quality and integration logic. REPLACE single proposal as default for supported builds (R4–6, S1–3).|Embedding a complete Python SDK adds runtime and provider assumptions. Core-directed turns may cost more calls than supported native loops.|Use structured bounded actions on new runs. Retain historical executor. Prefer native loop only after equivalent C5 and C6 tests.|
|D5 REFACTOR workspace and tool boundary separately (R6–8, O8, H0).|Host shell is simpler but exposes user files. Containers add setup, image updates and Windows path differences. Evaluate installed Docker, never bundle it implicitly. Review commercial terms and image licenses.|Prove P04 denial before P05. Revisit VM or Windows isolation if prerequisites or fidelity block adoption.|
|D6 KEEP run journals and add linked session receipts (R2, R5, S4).|One destructive conversion risks evidence loss. Dual stores require reconciliation.|Use generation copy and read-only legacy reader. Revisit consolidation only after restore drills and measured query pressure.|
|D7 REUSE manual Git and reviewed promotion (R6, A7).|Fully automated merge shortens flow but increases irreversible mistakes.|Pin head and evidence before every effect. Add optional forge adapter after P09. No implicit merge authority.|
|D8 DEFER remote teams and arbitrary plugins (H6–7, A8).|Hosted control demands identity, tenant separation, revocation, abuse handling and support capacity.|Keep C7 local. Revisit after two independent extension consumers or demonstrated remote demand and security review.|
|D9 REUSE mature browser automation only behind Runner (S5, A2).|Evaluate Playwright against limited Electron instrumentation. Browser binaries add distribution and patch costs. Verify Apache-2.0 and third-party browser notices.|Start with controlled fixtures and origin denial. Revisit if browser versions drift or image footprint exceeds measured budget.|

Study behavior independently. Omnigent and Orchestrator root licenses are Apache-2.0. Retain applicable attribution, change notices and NOTICE material if adapting code. OpenHands Canvas and SDK roots are MIT. Retain license and copyright notices for covered copies. Check per-package exceptions, trademarks and assets separately. A project license decision remains with the owner.

## Scaling limits and probes

|Dimension|Start and bottleneck|Evidence required to expand|
|---|---|---|
|Repository size|Lazy path index, bounded chunks and changed-file invalidation. Snapshot I/O dominates large trees.|B3 memory and discovery trace. Restrict unsupported monorepos until incremental snapshots preserve identity.|
|Conversation length|Virtualize older messages, snapshot projections, summarize with citations. Native context limits vary.|Compare long-thread replay and omitted context against original evidence.|
|Workers|Two slots, one writer per workspace. CPU, container memory, subscription limits and conflicts dominate.|Compare serial and split results at equal budget before raising caps.|
|Providers and tools|One C3 suite and C7 manifest per adapter. Protocol drift increases maintenance.|Pin tested binaries and remove failing capabilities. Require a maintainer and replay fixtures for new adapters.|
|Operating systems|Windows 11 x64 first. Process trees, ACLs, filesystem and sandbox semantics differ.|Require clean-machine suite per platform before distribution.|
|Remote and team|Local authority and one user. No shared trust database.|Model revocation, abuse, ownership, encryption and tenancy before any shared pilot.|
|Contributors|Logical owner per contract. Avoid concurrent changes to shared entry points.|Review import boundaries and split large modules when unrelated changes repeatedly conflict.|

## Open questions and stop conditions

- **P02 Host** Check official documentation and installed-version behavior for Codex app-server, agy deltas, interruption, model discovery and account binding. Test under an authorized subscription only. If binding fails, keep restricted launches. Never infer subscription rights from another harness.
- **P03 Policy** Measure how often automatic selection misses needed files. Compare approved ranges against human-selected sources. Keep manual exclusions authoritative.
- **P04 Runner** Verify runtime availability, licensing, Windows path round trips and actual network denial on clean machines. If unsupported, surface restricted mode. No silent weakening.
- **P05–06 Delivery** Confirm CLI schema support for one action at a time, cost of round trips, Node/Vite lock compatibility and independent check integrity. If unavailable, advertise only proven workflow for that provider and block broader release claims.
- **P07 Core** Determine which historical archives contain enough metadata to restore. Test oldest supported versions and document exclusions before migration.
- **P09 Release** Resolve code and asset rights, signing identity, external reviewers, exact supported versions and pilot thresholds. No default license selection by an agent.
- **P10–13** Verify each connector’s official auth, event redelivery and API scope, SDK/PTY enforcement, translation review, media parser safety and paired-host consent. Defer unverified subfeatures. F39 stays excluded.

## Small-team execution

Each [phase card](implementation-phases.md) is the file-level handoff. Use one integration owner for desktop/main.cjs, workspace.cjs, UI composition, shared schemas and lockfiles. Parallelize only disjoint fixtures, views or adapters against a frozen contract. One reviewer checks the merged path. Do not split a task solely because another account exists.

|Phases|Reserve architectural review for|Bounded work suitable for another capable implementer|
|---|---|---|
|P01–02|C1–C3 identity, framing, lifetime and stop races|Markdown fixtures, keyboard navigation, sanitized protocol replay|
|P03–04|C4–C5 disclosure and containment threat review|Manifest view, denial fixtures, setup diagnostics|
|P05–06|Loop termination, independent evidence, C6 publication|Template manifests, behavioral checks, preview states|
|P07–08|Reconciliation, migrations, leases and fairness|Crash matrix, inbox and task visualizations|
|P09|Release rights, thresholds and compatibility sign-off|Packaging rehearsal, accessibility checks and contributor examples|
|P10–13|C7 external authority, remote trust and revocation|One adapter fixture or scoped view per assignment|

**Resume packet** Record phase and feature IDs, base commit and dirty paths, accepted decision IDs, contract revisions, owned files, last passing demo and evidence location, failing case, next bounded action, remaining call allowance and rollback switch. Never include credentials or raw private prompts. Read only the current card, referenced contracts, changed files and nearest tests. Reopen external research only on version drift or contradicted evidence. Use recorded fixtures first. Stop when gates pass, authority is unclear, a safety invariant fails, or budget expires. Report the exact missing proof. Do not quietly start the next phase.
