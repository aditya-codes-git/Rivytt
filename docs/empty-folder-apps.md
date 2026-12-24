# Build an app in an empty folder

Rivytt 0.6.0 can create an interactive, offline browser app from a description. This starter uses HTML, CSS, and classic JavaScript. It needs no package installation, API key, or prewritten test files. Local browser storage can persist app data.

## Start

1. Choose an empty project folder. Empty subdirectories and an already initialized, unborn Git repository are supported. Existing source, hidden files, and linked directories prevent starter mode rather than being overwritten.
2. The composer selects **Build browser app** automatically. The Context panel explains the starter scope; no manual source or test selection is needed.
3. Choose a connected ChatGPT/Codex or Google/Antigravity account using the logo-labelled account picker. Describe the app's screens, interactions, and expected behavior.
4. Review the proposed file contents, task, and acceptance criteria. The model creates `index.html`, `styles.css`, `app.js`, and `README.md`. Clarifications remain in the conversation.
5. Approve the plan to create a private run, then choose **Start work**. Rivytt runs the protected checks and prepares an exact-commit review packet.
6. Review the task in Changes, record findings, and follow Start work and exact-commit approval prompts for private publication.
7. Choose **Preview browser app** to inspect the published app in a sandboxed window. Try the requested behavior before applying the result.
8. Choose **Apply verified changes to folder**. The four app files and the independent check are copied into your folder. Open `index.html` in your browser to use the app outside Rivytt. **Restore folder backup** removes the delivered files unless conflicting owner edits require your attention.

Example request:

> Build an offline task list. I can add, complete, and delete tasks. Show how many remain. Save tasks between reloads. Include an empty state, keyboard-friendly controls, and a responsive layout.

## Checks and limits

The trusted `checks/rivytt-browser.test.mjs` lives in the private baseline and is protected from model edits. It checks file completeness, HTML entry points, stylesheet and script links, JavaScript syntax, and basic offline-resource constraints. The exact trusted check is also delivered when applying, so later Plan change tasks can select it. Run it with `node --test checks/rivytt-browser.test.mjs` if Node is installed separately.

These checks do not prove that every requested feature works. Inspect the code and exercise behavior in the preview. The starter uses one task containing all four required app files; each file has an 8 KiB content limit. This keeps the first build bounded and independently reviewable. Models cannot remove files or rewrite the trusted check through this mode.

Backend services, package-based frameworks, authentication services, external APIs, and dependency installation are outside this starter. The planner is instructed to ask for clarification when those are essential. Use an existing project with suitable independent checks for those workflows. This is a working browser-app starter, not a promise to generate every possible application stack.

The preview loads only the verified HTML/CSS/JS files from a private export. It has no Node integration and blocks external requests, popups, downloads, and permission requests. Its browser storage is separate from your normal browser and belongs to the preview session. Opening the applied app in a regular browser uses that browser's own storage. Preview copies are retained in Rivytt's application data; they contain generated app files, not provider credentials.

The owner folder is checked again before applying. Existing apply journals, interruption recovery, owner-conflict checks, and restore backups remain active. Rivytt does not initialize a repository inside your project automatically.

## Account selection

The composer picker groups accounts under **ChatGPT · Codex** and **Google · Antigravity**, using local provider logos and searchable names. Each row identifies separate Rivytt, linked existing, or current Google sign-in. Arrow keys navigate choices; Enter in search selects a matching account without sending the message. Escape closes the picker. Manage accounts opens the full sign-in dialog.

Rivytt remembers your explicit account choice per conversation, with the last choice available for new conversations. Saved credentials remain managed by the existing provider integration. Searching and choosing accounts are local operations and consume no model tokens. Plans and replies use the selected account; approved edit bundles execute through Rivytt's local isolated workers. This control does not silently balance quota, dispatch every task to a different account, or switch provider after a failure.
