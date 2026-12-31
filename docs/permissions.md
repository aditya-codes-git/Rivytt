# Project permission modes

The composer permission picker sets how Rivytt approves supported operations. Task intent is inferred from the prompt. Explicit task modes remain available under task options for advanced workflows.

| Mode | Enforcement |
| --- | --- |
| Full access | Automatically confirms supported local project actions. Downloads, remote writes, restore, and destructive operations retain confirmation. |
| Ask for approval | Presents an inline decision before project mutation or terminal/check execution. Goal disclosure also requires approval. Denial prevents dispatch. |
| Approve for me | Uses Rivytt's existing scoped workflow. Routine work within authorized context proceeds automatically; expanded scope and exceptional actions ask. |
| Bypass permissions | Skips Rivytt action confirmations within supported workflows, including supported downloads and remote operations. Enabling this mode requires explicit confirmation. |

Full access also requires confirmation when enabled. A mode is saved against the project and shared by its conversations. Changes are rejected while project operations or decisions are active. Older conversations default to Approve for me and retain existing scope grants.

The desktop backend validates mode changes and resolves the saved policy independently of the renderer's request. The coordinator records the selected mode with goal evidence. Concurrent requests carry independent confirmation contexts.

All modes retain candidate validation, file conflict checks, protected execution environments, provider restrictions, authentication checks, and supported-workflow limits. Bypass does not give provider workers an unrestricted host shell or add unsupported actions. The manual task options and exact-commit checks remain available.

Home selections take effect through the backend when the project or standalone task is created. Elevated selections are confirmed before that policy becomes active. Existing projects load their saved setting.

## Verification

The installed Windows build passed the four-mode selection and backend-denial fixture in both themes. The same run checked keyboard navigation, reduced motion, 100 task switches, 96 panel toggles per theme, 100–200% zoom, project creation, model selection, diff review, and accessibility. The automated accessibility scans reported no violations. See the [installed results](permission-modes-installed.json).

Seven backend tests cover persistence, project inheritance, elevated consent, blocked policy changes during active work, denied execution, forged renderer fields, independent concurrent contexts, and expanded-scope confirmation. Run them with `node --test test/permission-policy.test.mjs`. The delivery and T15 regression tests and TypeScript checks also passed.

An installed synthetic expense-tracker flow completed with zero dialogs and zero routine approvals. It corrected combined filters at 390 px, delivered CSV support, and passed write/reopen persistence checks. These checks used disposable fixtures and local provider substitutes, with no subscription calls or API keys. They do not establish new live-provider compatibility evidence.

![Permission picker in dark mode](images/permissions-dark.png)

![Permission picker in light mode](images/permissions-light.png)
