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
