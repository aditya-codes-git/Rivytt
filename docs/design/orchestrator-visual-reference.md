# AI orchestrator visual reference

**Primary reference:** [Orchestrator.inc](https://orchestrator.inc/) and its [Agent Orchestrator repository](https://github.com/OrchestratorInc/agent-orchestrator).

This document captures how a development orchestrator presents projects, conversations, workers, progress and review. It guides Rivytt's usability without copying another product's identity. **Keep Rivytt's existing logo, Urbanist font, blue/light theme and black/dark theme.**

The four official reference images below are saved locally, so this document works offline. They are unmodified upstream images, not Rivytt mockups. Screenshots and marketing illustrations can represent different product versions; they do not establish that every illustrated interaction is available or bug-free.

## 1. Whole application: navigation and work overview

![Official Orchestrator desktop screenshot: project sessions in the left sidebar and a task board across the main workspace.](assets/orchestrator-reference/hero.png)

Source: [official README hero image](https://github.com/OrchestratorInc/agent-orchestrator/blob/498b61bcf1d9f660b3de1db08e2b0e3a34f11115/docs/assets/readme/hero.png).

**What to notice**

- A compact application shell leaves most space for actual work.
- Global utilities sit above project navigation. Sessions belong to recognizable project groups.
- Task titles, branch information, state and recent activity are easy to scan.
- Borders divide functional regions instead of placing every control inside another card.
- Color highlights activity and attention; text still explains each state.

**Rivytt interpretation:** Keep projects and their tasks together. Use a compact header, searchable navigation and readable task titles. Offer a board as an alternate overview when concurrent work justifies it; keep a single task straightforward.

## 2. Conversation: delegation becomes visible work

![Official Orchestrator illustration: a billing-service conversation contains a structured list of three workers, each showing its task, branch, agent and working state.](assets/orchestrator-reference/orchestrator.jpg)

Source: [official delegation image](https://github.com/OrchestratorInc/agent-orchestrator/blob/498b61bcf1d9f660b3de1db08e2b0e3a34f11115/docs/assets/readme/site/orchestrator.jpg).

**What to notice**

- The user's request and the system's actions share one readable narrative.
- An expandable exploration summary keeps searches and file reads available without flooding the conversation.
- Workers appear as structured records with identity, task and state, rather than paragraphs claiming that work happened.
- The same tasks are accessible from project navigation.
- The composer remains the natural place to continue the task.

**Rivytt interpretation:** Show real activity and artifacts beside the discussion. When delegation is supported, show the actual recipient, isolated workspace and observed state. Never display invented workers, simulated tool activity or completion without evidence. Until then, retain the current verified single-task workflow.

## 3. Board: what needs attention now?

![Official Orchestrator board illustration: Working, Needs you, In review and Ready to merge columns organize coding tasks with concrete activity and review information.](assets/orchestrator-reference/board.jpg)

Source: [official task-board image](https://github.com/OrchestratorInc/agent-orchestrator/blob/498b61bcf1d9f660b3de1db08e2b0e3a34f11115/docs/assets/readme/site/board.jpg).

**What to notice**

- The board answers a practical question: which task needs the user's attention?
- Cards contain a small number of useful facts: task, agent, branch, review link and current activity.
- “Running tests,” “Asking which mail provider” and “CI failed” explain what is happening.
- Attention states stand out without making the whole interface noisy.
- Working, review and delivery are distinct. A generated response is not the same as a verified result.

**Rivytt interpretation:** Derive task states from actual run and approval records. Put blocked work and required decisions where users can find them. Adopt vocabulary appropriate to Rivytt's supported workflow; do not show “Ready to merge” for an unverified response or a plain folder without a merge workflow.

## 4. Review: connect feedback to the task that owns it

![Official Orchestrator feedback illustration: a failed check and review comment lead to corrective commits, passing checks and approval in one task timeline.](assets/orchestrator-reference/feedback.jpg)

Source: [official feedback-timeline image](https://github.com/OrchestratorInc/agent-orchestrator/blob/498b61bcf1d9f660b3de1db08e2b0e3a34f11115/docs/assets/readme/site/feedback.jpg).

**What to notice**

- A timeline connects the failure, human feedback, corrective action and verified outcome.
- Each event has an understandable actor and time.
- Evidence and links stay attached to the relevant task.
- A short summary is visible first; detailed logs remain inspectable.

**Rivytt interpretation:** Keep changes, independent checks, review receipts and delivery together. Explain failures with a recovery action. Distinguish response completion, check success, human approval and application to the user's files. Automated CI feedback routing belongs to later supported functionality, not a decorative timeline.

## 5. Session layout described by the upstream README

The pinned [README](https://github.com/OrchestratorInc/agent-orchestrator/blob/498b61bcf1d9f660b3de1db08e2b0e3a34f11115/README.md) describes a broader session workspace than these board images alone show:

| Region | Upstream description | Rivytt design lesson |
|---|---|---|
| Left navigation | Sessions outside projects, project groups, pinned items | Make ownership and navigation obvious. Avoid unrelated lists that force users to reconstruct relationships. |
| Session tabs | Chat, additional terminals and files | Keep task context while switching tools. Show only implemented tools. |
| Right details | Summary, Files, Browser; Reviews and other tabs when relevant | Reveal useful task details on demand. Avoid an always-open setup form with every possible control. |
| Agent controls | Agent, model and effort choices according to support | Show supported choices and explain provider differences. Avoid dead controls. |
| Preview | A browser associated with the worker | Keep preview attached to its actual workspace and lifecycle. |

These descriptions come from upstream documentation. They are not a claim that we interactively tested the upstream app or that Rivytt currently supports every feature.

## 6. Rivytt's visual and interaction rules

| Preserve | Improve | Avoid |
|---|---|---|
| Existing logo, font and both themes | Consistent spacing, alignment and control sizes | Replacing Rivytt's identity with Orchestrator branding |
| Conversation as the main working surface | Compact project/task hierarchy | Large marketing headings inside active tasks |
| Explicit source and write approvals | Context suggestions, clear recipient and visible approval action | Sending an uninformed request before helping users choose context |
| Inspectable source and evidence | Expandable activity, citations, diffs and checks | Technical explanations permanently occupying working space |
| Real provider capability differences | Supported account/model controls | Unsupported selectors or fabricated streaming |
| User control of navigation and details | Resizable panes, predictable collapse, retained drafts and focus | Main-interface fades, interrupted width animations or blinking during rapid toggles |
| Honest execution state | Clear next action and recovery paths | Treating a plan, answer or animation as proof of completed work |

Use a restrained spacing scale such as 4, 8, 12, 16 and 24 pixels. Keep related labels and controls together. Use fewer nested containers. Truncate long navigation labels deliberately, retain their full accessible names, and keep primary actions visible.

The desired experience is: **open project, describe intent, review required context or permissions, observe real work, inspect evidence, approve delivery.** Users should not need a separate chat guide to discover the next step.

## 7. Review checklist for future UI changes

- Can a first-time user identify the project, selected account, current task and next action?
- Do empty, loading, disconnected, failed, stopped and completed states each explain what happens next?
- Are file access and write permissions understandable before any effect occurs?
- Do rapid toggles, repeated clicks, resizing and navigation preserve drafts, focus and task state?
- Are there clipped labels, overlapping controls, unexpected scroll jumps or hidden primary actions?
- Do dark/light themes, effects-off, keyboard use and scaling remain usable?
- Is every displayed worker, activity, check result and completion backed by actual state?

## Sources, attribution and file provenance

Images are credited to Orchestrator.inc and retained for visual reference. They are not Rivytt-owned illustrations and are not bundled into Rivytt's runtime UI. The upstream repository license is included as [UPSTREAM-LICENSE.txt](assets/orchestrator-reference/UPSTREAM-LICENSE.txt). Product names and marks remain those of their respective owners; this document does not imply endorsement.

All saved images come from upstream commit **`498b61bcf1d9f660b3de1db08e2b0e3a34f11115`**:

| Local file | Upstream path | Bytes | Modification |
|---|---|---:|---|
| `assets/orchestrator-reference/hero.png` | `docs/assets/readme/hero.png` | 719,486 | None |
| `assets/orchestrator-reference/orchestrator.jpg` | `docs/assets/readme/site/orchestrator.jpg` | 278,425 | None |
| `assets/orchestrator-reference/board.jpg` | `docs/assets/readme/site/board.jpg` | 310,559 | None |
| `assets/orchestrator-reference/feedback.jpg` | `docs/assets/readme/site/feedback.jpg` | 311,311 | None |

Further references: [official website](https://orchestrator.inc/), [repository](https://github.com/OrchestratorInc/agent-orchestrator), [architecture](https://github.com/OrchestratorInc/agent-orchestrator/blob/498b61bcf1d9f660b3de1db08e2b0e3a34f11115/docs/architecture.md). The website is a useful presentation reference; its current appearance may differ from the pinned images.
