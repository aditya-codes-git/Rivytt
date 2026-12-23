# ADR 0009 · Bind operational actions to durable evidence

Quality-enabled Git publication requires an expiring decision tied to the exact verified candidate and private ref. The runtime checks that decision under the integration transaction before creating the ref. Restore records an approval barrier so an archived decision cannot authorize a new publication. A resumed operation can reconcile a ref it already created.

Hold coordinator write barriers while taking SQLite snapshots and collecting owned artifacts. Verify archived snapshots and evidence before making a same-path restore available. The restore marker fences incomplete copies. Staged and retained copies do not share live dispatch paths.

Keep model calls tool-free and bound cloud input to approved source text. Use Node permission controls for restricted local commands. Preserve the operator's trusted-command path for existing policies and built-in Git coordination. Aggregate operational events and receipts without printing raw commands, output, or supplied prompts in the metrics view.
