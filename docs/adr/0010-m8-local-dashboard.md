# ADR 0010 · Keep the dashboard outside runtime ownership

Serve the dashboard and API from a single loopback-only Node HTTP server. Pin each server to an operator-selected scheduler database or Git run. Require the expected local Host, same Origin and an ephemeral control token for browser mutations. Use the existing journal, Git approval gates, scheduler and signed-in Codex adapter.

Start work through a detached coordinator. The HTTP process, browser connections and tabs can stop independently. Reconstruct the interface from current journal state and replay stored scheduler events by sequence over server-sent events. Git decisions and evidence remain in their existing integration journal. No browser storage is required for correctness.

Use local assets and the browser’s built-in DOM, Canvas and EventSource support. The graph renders actual task dependencies. Bounded diagnostics expose runtime events while workers are active and independent output after the attempt is sealed.
