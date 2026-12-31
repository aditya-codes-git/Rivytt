# ADR 0003 — Keep workflow state and Git integration in Rivytt

**Status:** Accepted for M1 and the first durable-scheduler prototype, 21 December 2026.

Use an explicit local task model and SQLite journal. LangGraph and Mastra both support checkpoint-based pause and resume, but their checkpoints cannot establish that an external Git mutation already happened. Rivytt needs to inspect the actual Git refs before it repeats a side effect. Sharing that check with the fake and deterministic adapters keeps it independent of any model framework.

The [framework spike](../../tools/feasibility/framework-spike.mjs) ran LangGraph `1.8.1` and Mastra Core `1.91.0` with in-memory stores on Node `26.13.0`. Each executed a step that appended one line to a local file before pausing for input. Both resumed successfully, and both appended a second line. This tests side-effect replay on resume. Framework-specific guarantees with persistent storage, deduplication hooks, worker restarts, and multi-process claims remain open. [LangGraph interrupts](https://docs.langchain.com/oss/javascript/langgraph/interrupts) · [Mastra suspend and resume](https://mastra.ai/docs/workflows/suspend-and-resume)

Reproduce with dependencies confined to the disposable folder. The install disables package lifecycle scripts.

```powershell
npm.cmd install --prefix .m0/frameworks --ignore-scripts --no-audit --no-fund @langchain/langgraph@1.8.1 @mastra/core@1.91.0 zod@4.6.7
node tools/feasibility/framework-spike.mjs
```

| Candidate | M0 outcome | License and source |
| --- | --- | --- |
| Temporal TypeScript SDK | Defer. Durable replay and activity retries are relevant. A local Temporal service adds a separate runtime and Git intent reconciliation still applies. Revisit if SQLite cannot meet recovery or throughput needs. | [MIT SDK](https://github.com/temporalio/sdk-typescript/blob/main/LICENSE) · [Workflow replay and deterministic APIs](https://github.com/temporalio/documentation/blob/main/docs/develop/typescript/workflows/basics.mdx) |
| LangGraph.js | Defer. Local spike verified pause/resume and duplicate side effects on replay. Revisit for planner flows with a persistence-backed checkpoint and an idempotency test. | [MIT](https://github.com/langchain-ai/langgraphjs) |
| Mastra | Defer. Local spike verified suspend/resume and duplicate side effects in the resumed step. Revisit if its TypeScript graph or storage interfaces reduce M2 complexity. | [Apache-2.0 core and separately licensed enterprise paths](https://github.com/mastra-ai/mastra#licensing) |
| Kubernetes | Design reference for controllers, leases, and reservations. A cluster adds a service dependency to a single-machine CLI. | [Apache-2.0](https://github.com/kubernetes/kubernetes) |
| CrewAI | Reject as the M1 runtime. Python-based agent teams would add a second runtime while Rivytt still needs external Codex lifecycle and Git coordination. | [Upstream repository and license](https://github.com/crewAIInc/crewAI) |
| AutoGen and Microsoft Agent Framework | Defer. Review their messaging and multi-agent patterns when the adapter protocol matures. The successor emphasizes Python and .NET. | [AutoGen code and documentation licenses](https://github.com/microsoft/autogen) · [Microsoft Agent Framework MIT](https://github.com/microsoft/agent-framework) |
| OpenHands | Defer. Its execution and sandbox architecture could help with M3. Adopting its full agent runtime duplicates the initial Codex harness integration. | [OpenHands repository and license](https://github.com/OpenHands/OpenHands) |
| MetaGPT and ChatDev | Design references for task handoffs. Their collaborative agent flows do not establish Rivytt's merge, verification, or recovery guarantees. | [MetaGPT license](https://github.com/FoundationAgents/MetaGPT/blob/main/LICENSE) · [ChatDev license](https://github.com/OpenBMB/ChatDev/blob/main/LICENSE) |
| OpenAI Agents SDK | Defer. Agent handoffs can support model-assisted planning. The Codex CLI directly addresses the first external worker need. | [OpenAI Agents SDK license](https://github.com/openai/openai-agents-js/blob/main/LICENSE) |
| Codex CLI, SDK, and app-server | Accept the installed CLI for the first read-only adapter. Defer SDK and app-server until richer integration provides a measurable advantage. | [Codex open-source components](https://github.com/openai/codex) · [Provider ADR](0002-m0-provider-boundary.md) |
| Prefect, Airflow, and Dagster | Defer. Their orchestration and lineage are useful references. They add a Python scheduling stack and leave Git-side effects and task ownership to Rivytt. | [Prefect license](https://github.com/PrefectHQ/prefect/blob/main/LICENSE) · [Airflow license](https://github.com/apache/airflow) · [Dagster license](https://github.com/dagster-io/dagster/blob/master/LICENSE) |

Only LangGraph and Mastra advanced to dependency-level runtime spikes. The remaining framework decisions are based on upstream documentation and source review, with no production framework dependency added. Reopen the decision for any proposed dependency with pinned versions, license review, and the actual Rivytt fault-injection fixture.
