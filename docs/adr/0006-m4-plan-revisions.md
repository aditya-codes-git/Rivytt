# ADR 0006 — Validate proposals and revise at a scheduler checkpoint

**Status:** Accepted for M4, 21 December 2026.

Treat model output as a draft. Bind the final plan to a committed Git base and an independently supplied scope. Resolve exact before-text from Git objects and validate the resulting graph with the existing M3 planner. Never interpret proposal fields as commands. Read only the approved files for planner excerpts and keep provider requests separate from dispatch.

Store graph revisions in SQLite. Pause new claims and drain active leases before replacing dependency and reservation edges in a single transaction. Retain passed evidence only for unchanged effective tasks with unchanged ancestry. Leave old attempts intact, including their fencing counters, receipts, and events. The Git integration journal serializes the start of integration against revision changes. This keeps an integration from consuming candidates from different revisions.
