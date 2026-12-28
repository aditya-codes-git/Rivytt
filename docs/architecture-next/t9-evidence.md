# T9 · Automations and extensions

## P11 and P12 audit

P11 defines versioned capability boundaries. T9 registers one built-in manifest for repository metadata. The scheduler binds each approval to the manifest version, project identity, and exclusion policy. A version or policy change blocks the old scope. Rivytt has no third-party extension loader in this phase. An unsigned or unapproved package has no execution path.

P12 defines durable recurrence and recovery. T9 keeps trigger reservations, local goals, and effect receipts inside the existing Core SQLite transaction. It uses the existing Core operation admission lease for report execution. Regular scheduler runs remain responsible for executable work. A report never invokes a project command, provider, or publication route.

## Try the demo

1. Open a disposable project task and choose **Automations** from Settings or the command palette.
2. Choose **Daily**, enter a time and IANA time zone, and preview the next run. Approve the project and a budget from one to thirty reports. **After a local check** is the other trigger.
3. Review the receipt, which contains counts of eligible files, tests, and excluded entries. Revoke tool access or disable the schedule. **Stop all automations** fences all local reports and persists across restarts.

Schedules keep their chosen time zone when the host time zone changes. To change the schedule's zone, disable it and approve a replacement. Daily placement uses the first occurrence in a clock fold and shifts forward through a clock gap. A late occurrence beyond one minute, or one that became due while Core was absent, is marked missed. After several missed days the receipt records the oldest due slot and advances to the next future slot. Check events reserved before a restart are recorded as missed and are not replayed. A report that was already running becomes interrupted. A reserved report consumes a budget slot even if later stopped. Only future eligible triggers can run after resume.

## Verification

- Seven dedicated tests covered time zones and DST, skipped and duplicate occurrences, a single active lease, cross-project event isolation, budget exhaustion, unsupported manifest versions and rights, revoked access, global stop, interrupted or queued recovery, and changed workspace identity or exclusions.
- The 42-test targeted suite covered T9 plus Core recovery, prior Auto behavior, GitHub, and provider commands. Typecheck, command schema check, renderer build, and installed workbench smoke passed. The existing bundle-size warning remains.
- The installed demo used simulated clock advances, an actual Core process restart, and a real local Docker check. It inspected a complete and missed receipt, rejected dispatch after revocation and disable, and verified global stop. The check-triggered report used the same local goal controller. The demo used disposable files and no model calls, API key, network publishing, or IPShakti data.
- Proof screenshots and result are in .desktop/t9-installed-ceb9e623. Internal.25 install manifest SHA-256 is 468DAA423FD7C13FF2EEA0746CCDC6E1713CD761B4A1439EEB13EACFF7E0017C. Existing shortcuts stay in place.
