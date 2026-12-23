# Antigravity with your Google login

Rivytt 0.5.0 supports Antigravity planning, discussion, and durable read-only reasoning workers through the official `agy` CLI. It can run with no Codex account or Codex executable. Existing ChatGPT profiles remain optional and unchanged.

## Connect

1. Install Antigravity CLI and sign in to your personal Google account with your Google AI plan. The integration was verified with CLI 1.6.1 on Windows.
2. Open Rivytt Accounts and choose **Connect Google** to reuse the current Antigravity login. If no session exists, **Sign in with Google** opens the official browser flow. Complete it in your browser; Rivytt does not ask for your password or an API key.
3. Select the **Antigravity** account in the composer. Choose **Ask / discuss** or **Plan change**.
4. Follow the existing context, plan, independent check, review, and exact-commit approval workflow. Folder projects still offer explicit application and restore; Git projects retain private execution workspaces.

The CLI uses your Google session and its plan entitlements. Its login-status response verifies Google OAuth identity, not whether the paid tier is Pro or Ultra. Rivytt does not claim to independently verify the subscription tier. Google controls model access and quota. Expired authentication or exhausted quota stops the selected provider; Rivytt does not silently switch to Codex or an API-key endpoint.

Use **Check connection** on a Google profile to verify the active identity. If you switch Google accounts in Antigravity, reconnect the intended account in Rivytt. Identity is checked before and after each accepted response, so an old profile cannot silently use a different current Google login. One current Google login is supported per Windows user session; scheduler workers reserve its shared slot across runs. Codex profiles retain their separate account slots.

## Isolation and execution

Rivytt discovers `agy` on PATH or in the standard `.gemini/bin`, Local AppData `agy/bin`, and `.local/bin` locations. The IDE launcher is not used as a headless worker. The official CLI remains an external prerequisite and is not redistributed inside Rivytt.

Each Google request gets an empty private working directory and isolated home/config directories. Windows Credential Manager supplies the existing OAuth login without copying token files. User project customizations, global hooks, MCP servers, and plugins are not loaded from the real home. Sessions use an embedded CLI server rather than attaching to another active session.

The child environment excludes API keys, ADC/cloud-project credentials, endpoint overrides, and Codex home configuration. The session explicitly selects account-based authentication. File access, file writes, commands, URLs, and MCP actions are denied. Strict permission mode is required in the event stream, and tool/subagent events are rejected. Requests travel over stdin; structured responses must pass the existing proposal or worker-result validation. Model text cannot approve, execute, or publish actions.

Antigravity supplies bounded proposals and answers. Existing local edit workers execute approved edit bundles and independent checks. This integration does not expose unrestricted Antigravity IDE tools inside a project. Context and supported Node-check limits remain unchanged.

## Durable worker policy

Advanced scheduler policies can configure Antigravity without any `codex` or `codexProfiles` fields:

```json
{
  "antigravity": {
    "nativeExecutable": "C:/Users/YourName/.gemini/bin/agy.exe",
    "account": "<verified 64-character Google account fingerprint>"
  }
}
```

This fragment extends the normal workspace, commands, checks, timeout, and output-limit policy. Obtain the fingerprint through the provider's status helper from the project root:

```powershell
node --input-type=module -e "import {readGoogleAccount} from './src/antigravity.ts'; const a=await readGoogleAccount(); console.log(JSON.stringify({nativeExecutable:a.launcher.executable,account:a.account}));"
```

The fingerprint identifies an account; it is not a credential. A reasoning input can explicitly choose Google:

```json
{
  "adapter": "route",
  "workload": "reasoning",
  "provider": "antigravity",
  "expectedValue": "the independently checked result"
}
```

An explicit `antigravity` input adapter is also supported. When only Antigravity is configured, reasoning routing can select it without a Codex policy. When both cloud providers exist, explicit provider selection is recommended. Local-only policies and local-only coordinator runs never dispatch either cloud adapter. Accepted Antigravity artifacts require a matching result, before/after Google identity evidence, and passing independent checks. Existing leases, cancellation, quarantine, artifact validation, and recovery remain in force.

## Verification scope

See [verification evidence](conversation-verification.md). Tests include a live Google reply, a live generated plan checked in a safe folder, a durable live Google worker with a sealed independent check, and installed operation starting with an empty account registry and Codex removed from the test PATH. Installed fixture edit proposals remain explicitly imported; the separate live-plan check verifies actual Google planning.

Existing keyring login reuse was exercised. The browser reauthentication entry point was added, but verification did not log out the user's active Google session to force a new OAuth consent flow. The integration uses no API key. IPShakti is untouched and remains opt-in.

References: [Google authentication](https://antigravity.google/docs/install/?tab=cli), [headless protocol](https://antigravity.google/docs/cli/headless/), [CLI settings](https://antigravity.google/docs/settings/?tab=cli), and [permissions](https://antigravity.google/docs/permissions/?tab=cli).
