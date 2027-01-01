<p align="center"><img src="docs/images/rivytt-mark.png" width="72" alt="Rivytt logo" /></p>

<h1 align="center">Rivytt</h1>

<p align="center"><strong>Your prompt. Your agents. A verified result.</strong></p>

<p align="center">A local-first Windows desktop workspace for building and repairing software<br />with ChatGPT through Codex and Google through Antigravity.</p>

<p align="center"><a href="#get-started">Get started</a> · <a href="docs/README.md">Documentation</a> · <a href="CONTRIBUTING.md">Contribute</a> · <a href="docs/architecture-next/agentic-execution.md">Architecture</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/workspace-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/images/workspace-light.png" />
  <img src="docs/images/workspace-dark.png" alt="Rivytt desktop home with project navigation, a prompt composer, model picker, and starter prompts" />
</picture>

<p align="center"><sub>Installed Windows app, captured with disposable local fixtures.</sub></p>

## Build from a goal

Open a folder, choose your lead model, and describe the outcome. Rivytt prepares work in a private workspace, runs checks, and shows the result in chat. Supported offline browser-app builds can verify interactions, correct a failed check, and save the result without routine approval clicks. Existing-project work follows its configured scope and verification requirements.

- **Use your accounts.** Connect ChatGPT or Google through their CLI sign-in flows. Either provider can work alone. These integrations require no API key.
- **Start from an empty folder.** Generate a bounded offline HTML, CSS, and JavaScript app, open its preview, and continue with supported follow-ups.
- **Repair existing projects.** Use repository discovery, approved source context, private workspaces, and independent checks. Git is optional for opening a project.
- **Inspect the result.** Read formatted replies and code, switch between unified and split diffs, copy patches, and inspect checks and activity.
- **Control the work.** Stop responses, queue corrections where supported, inspect recovery, and use verified apply and backup/restore controls.
- **Manage Git explicitly.** Stage, commit, create branches, fetch, push, and pull through Source Control.
- **Choose your workspace.** Light and neutral dark themes, searchable accounts and models, local dictation, terminals, and browser previews.

## Get started

Rivytt is an **internal preview** (`0.11.0-internal.31`). The Windows package is unsigned. Workflow evidence is recorded in this repository. Broader compatibility and public-release qualification remain ongoing.

### Requirements

| Requirement | Used for |
| --- | --- |
| Windows | Current desktop packaging and installed-app verification |
| Node.js 26.x and npm | Development and packaging |
| Git | Internal isolation and integration, plus project Source Control |
| Codex CLI or Antigravity CLI | The selected provider's subscription sign-in and model access |
| Docker Desktop with Linux containers | Repair workflows requiring pinned execution images |

Local dictation requires its separate Whisper model setup. Runtime and image requirements depend on the task. Providers control subscription entitlement, model availability, and quota.

### Run from source

```powershell
npm ci
npm run desktop
```

The desktop command builds the React interface and starts Electron. Open **Accounts** to connect a provider, then choose a project.

### Build and install

```powershell
npm run desktop:build
& .\dist\Install-Rivytt.ps1
```

The installer verifies the manifest and file hashes, creates a versioned installation, and adds shortcuts. If `dist/Rivytt` already exists, create a candidate build.

```powershell
npm run ui:build
node desktop/build.mjs --candidate
```

The candidate command prints its output directory. Run the `Install-Rivytt.ps1` beside that candidate's `Rivytt` folder.

### Try a first task

Choose an empty disposable folder and send the following.

> Build an offline expense tracker using HTML, CSS, and JavaScript. Let me add, edit, and delete expenses with an amount, category, and date. Filter by category and date range together. Show the visible total, validate amounts, and save data locally. Verify the main flows on desktop and at 390 px width, fix failures, and show me the working app.

A successful supported run shows its verified result. Choose **Test in chat** or **Open app**. Use **Changes** and **Checks** to inspect the evidence.

### Try coordinated work

In a clean project with matching tests, ask for a change across two modules. For example, “Fix checkout totals in service.cjs and format the result in ui.cjs. Verify both together.”

Rivytt can divide two to six tested modules across up to two eligible accounts. Include “use one agent” to keep a task on the selected account. Check **Files and recipients** before granting new access. The reviewer sees the combined candidate, and any correction must pass fresh checks. Expand **Work by file** for model assignments and test names. Existing files stay unchanged until you apply the result. See [supported routing and verification](docs/architecture-next/prompt-first.md).

## How it fits together

```text
React desktop UI
       │
Electron desktop services
       │
Node Core · scheduler · SQLite journals
       ├── Codex / ChatGPT
       ├── Antigravity / Google
       └── Private workspaces · tools · checks · recovery
```

Account identity, task scope, checks, and saved state determine which operations may run. The [architecture index](docs/architecture-next/README.md) links implementation plans and evidence.

## Repository map

| Path | Contents |
| --- | --- |
| `desktop/ui/src/` | React interface and styles |
| `desktop/` | Electron shell, workspace services, provider integration, packaging |
| `src/` | Core scheduler, planning, Git, operations, CLI, dashboard |
| `test/` | Automated checks and disposable demo harnesses |
| `fixtures/` | Synthetic inputs for repeatable verification |
| `docs/` | Guides, decisions, design references, plans, evidence |
| [`tools/`](tools/README.md) | Feasibility experiments and benchmark harnesses |
| `ORCHESTRATOR_PROJECT_SPEC.md` | Original specification |

Builds, local verification output, and dependencies are ignored by Git. The [documentation index](docs/README.md) provides current entry points and explains historical records.

## Development

```powershell
npm run typecheck
npm run ui:build
npm test
```

Run `npm run test:host` for host changes. Some suites need Docker or Windows facilities. Live-provider benchmarks require a capped call budget and disposable fixtures. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and component guidance.

## Scope and trust

- Autonomous behavior is qualified per workflow. A passing demo does not establish support for every app or repository.
- Cloud providers receive the prompt and authorized context. Local-first operation still uses those providers for cloud model work.
- Rivytt-created ChatGPT sign-ins use managed login directories. Provider-wide revocation, expiry, and quota still apply.
- Antigravity uses one active Google identity per Windows user session. Some replies arrive buffered. Model controls depend on adapter capabilities.
- File application checks the saved candidate and project state. Disclosure, destructive, and external actions can require a decision.

Read [account setup](docs/accounts.md), [Google integration](docs/antigravity.md), and [verification records](docs/conversation-verification.md) before using private source or long-running tasks.

## Licensing

This repository has no project-wide license yet. Maintainers must select one before broad public redistribution. Bundled fonts, icons, and dependencies retain their own notices under `desktop/ui/public/` and `desktop/renderer/`.
