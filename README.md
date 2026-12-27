# Rivytt

Internal.19 supports [local dictation and Auto](docs/architecture-next/t15-evidence.md) plus [private Node repairs](docs/architecture-next/t2-evidence.md) and [bounded Python and Go repairs](docs/architecture-next/t2b-evidence.md). Select Auto and describe the failing behavior. [Dynamic delegation](docs/architecture-next/t3-evidence.md) can split a Node goal across two accounts when independent tests and an integration check are present. Review the proposed scope before sharing. Docker Desktop with the pinned Linux image is required for repair.

Rivytt is a Windows desktop workspace for scoped coding plans, isolated execution, and verified results. Its approved conversation layout combines searchable project tasks, central Chat/Changes/Checks views, and a Summary/Files/Browser inspector. A task board, back/forward navigation, local file previews and recorded work summaries keep progress inspectable. Before discussing an existing project without approved context, Rivytt offers local file suggestions or an explicit conversation without files. Source previews, recipient-bound approval, citations, revocation and stale-source rejection remain enforced. Qualified Codex discussion threads support provisional live replies, connection reuse and discovered model controls. Both Codex and Google responses can be interrupted. Build an offline browser app in an empty folder, or work on an existing project. A repository is optional. Source Control supports staging, commits, branches, push, fetch, and fast-forward pull. Cloud work uses your Google login through Antigravity or your ChatGPT login through Codex, without an API key. Antigravity works without a Codex account or executable.

Open the Rivytt desktop shortcut, or `dist/Rivytt/Rivytt.exe`. Build with `npm.cmd run desktop:build`; install with `dist/Install-Rivytt.ps1`.

- [Workspace guide](docs/conversation-workspace.md)
- [Empty-folder apps and account selection](docs/empty-folder-apps.md)
- [Account setup](docs/accounts.md)
- [Antigravity and Google login](docs/antigravity.md)
- [Folder projects and Source Control](docs/folders-and-source-control.md)
- [Verification and limitations](docs/conversation-verification.md)
- [P01 demo and verification](docs/p01-verification.md)
- [P02 connections, interruption and verification](docs/p02-verification.md)
- [P03 source approval, citations and verification](docs/p03-verification.md)
- [Workspace usability changes and verification](docs/workspace-ux-verification.md)
- [Approved mockup implementation and verification](docs/mockup-ui-verification.md)
- [AI orchestrator visual reference with images](docs/design/orchestrator-visual-reference.md)
- [Project specification](ORCHESTRATOR_PROJECT_SPEC.md)

