# Connect accounts in Rivytt

Open the account button at the bottom left. Choose the **ChatGPT** or **Google** tab at the top of the dialog. Each tab shows its provider logo, saved account count, sign-in controls, and accounts. Select the account in the message box after connecting; connecting does not silently select a provider for an existing conversation.

## ChatGPT through Codex

Choose **Sign in with ChatGPT**, or **Add ChatGPT account** if an account is already saved. Rivytt creates a new private login directory rather than copying another application's credentials.

1. Choose **Open OpenAI sign-in** in the progress panel.
2. Sign in with the intended ChatGPT account in your browser.
3. Enter the device code displayed inside Rivytt on OpenAI's page. Keep the code private.
4. Approve sign-in and return to Rivytt. The panel changes to **Account connected** after identity verification.

If OpenAI says device sign-in is disabled, open ChatGPT **Settings → Security** and enable device code sign-in. Cancel the pending Rivytt sign-in and start again to obtain a new code. Expired or cancelled sign-ins can be restarted. Only one provider sign-in can run at a time; switching provider tabs shows a shortcut back to pending progress.

Saved account labels explain the session source:

- **Separate Rivytt sign-in**: uses a file-backed login inside Rivytt's managed login directory. It does not depend on the Codex desktop application's local credential directory.
- **Existing external sign-in**: uses a previously imported directory. It may share a session with another application. Choose **Make sign-in independent** to authenticate again into Rivytt's own directory.

When reconnecting a specific saved account, Rivytt checks that the completed login has the expected account identity before replacing its saved selection. Choosing the wrong ChatGPT account leaves that selection unchanged and displays a recovery message. Reconnecting the correct account preserves its saved ID and friendly name. Existing run policies retain the profile paths recorded when those runs were submitted; reconnecting an account changes future requests, not already submitted policies. Create a new run to use the new session.

Logging out of a different app should not remove a separate Rivytt login. Provider-wide session revocation, account suspension, subscription expiry, and quota limits can still affect it. Rivytt does not promise immunity from those account-level changes.

**Advanced: use an existing Codex login** contains discovery and folder-import controls. Normal setup does not require these controls. No API key is used.

## Google through Antigravity

Choose the **Google** tab:

- Already signed in to the official Antigravity CLI? Choose **Connect Google**.
- Need to authenticate or change the active Google account? Choose **Sign in with Google**, finish the official browser flow, then return to Rivytt.

Google progress does not show OpenAI device-code controls. One active Google session is supported. Google identities are checked before and after accepted model responses. Connection checks do not independently certify your paid plan or remaining quota. See [Antigravity setup and limitations](antigravity.md).

## Manage a saved account

**Check connection** verifies identity and reports the result inside the dialog. **Rename** opens a name editor. **Remove from Rivytt** explains the effect before offering removal: it removes the saved selection, not provider credentials or project data. Missing CLI tools display a provider-specific explanation and disable the affected sign-in controls.

## Interface assets

The Google and OpenAI SVG marks are bundled locally from [Lobe Icons](https://github.com/lobehub/lobe-icons/tree/master/packages/static-svg). The included MIT notice is at `desktop/ui/public/licenses/Lobe-Icons-MIT.txt`; provider trademarks remain owned by their respective companies. The UI makes no network requests to load these assets. Dark and light themes, keyboard-operated provider tabs, and system reduced motion remain supported.
