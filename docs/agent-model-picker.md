# Agent model picker

The composer uses a compact searchable model menu with Codex and Antigravity tabs, account selection, and model-specific reasoning efforts. The icons are the installed vendors' application icons, extracted from their Windows executables; they identify the respective products and remain their owners' trademarks.

Codex continues to discover models and supported efforts through its authenticated app-server catalog. Antigravity now reads `agy models`, groups reported effort variants, and validates the selected model and effort against a fresh catalog before dispatch. Unsupported choices fail before generation. The verified variant ID reaches the CLI through `--model`. Authentication checks, isolated settings, tool denial, and API-key exclusion remain active.

The local Google login reported Gemini Helium and Gemini Hydrogen with Low, Medium, High, and Extra High variants. This is account availability, not a hardcoded universal catalog. Models unavailable to the signed-in account are not fabricated. See Google's [model selection](https://antigravity.google/docs/models/) and [effort documentation](https://antigravity.google/docs/cli/commands/effort/).

Existing visual-repair flows still require provider defaults and explicitly reject custom overrides. This change does not silently expand those qualified execution paths.

Verification passed six offline Antigravity tests, including selected-variant dispatch and rejected-effort non-dispatch, TypeScript and renderer builds, installed Codex model selection with two synthetic accounts, and the full installed UI fixture in both themes. The latter includes keyboard navigation, rapid toggles, project creation, permissions, diff review, accessibility, and enlarged layouts. An initial keyboard-navigation failure was fixed; a later chat-flow timeout passed on rerun. No live generation calls or API keys were used. The Google catalog query was read-only.

See [installed results](model-picker-installed.json).

The follow-up catalog fix removes the legacy buffered-mode setting from model discovery. Selecting a model enables native delivery; a missing catalog displays loading or retry feedback. Both actual saved Codex accounts returned nine models with Low, Medium, High, and Extra High efforts through read-only catalog queries. No generation calls were made. The installed regression starts with `rivytt-connected=off`, selects a model, and verifies that it reaches the synthetic worker. See [regression results](model-catalog-regression.json).

The purple Codex product mark is distributed through `@lobehub/icons-static-png` 2.13.0, with its project license included beside the asset. It replaces the generic Windows executable icon. The mark remains its owner's trademark.

![Installed model picker with a synthetic catalog](images/agent-model-picker.png)
