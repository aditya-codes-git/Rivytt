const secretNames = /^(?:\.env(?:\.|$)|\.npmrc$|\.netrc$|\.git-credentials$|id_(?:rsa|ed25519|ecdsa)|\.ssh$|\.aws$|\.codex$|\.agents$|secrets?(?:\.|$)|credentials?(?:\.|$))|\.(?:pem|key|pfx|p12|jks)$/i;
const secretValues = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)|\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|AKIA[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{12,})\b|(?:api[_-]?key|password|secret|token)\s*[:=]\s*["'][^"'\r\n]{8,}["']/gi;

export const sensitivePath = (path: string) => path.split('/').some(segment => secretNames.test(segment));
export const redact = (text: string) => text.replace(secretValues, '[redacted]');
export const safeText = (text: string) => !text.includes('\0') && text === redact(text);

export function operatorEnvironment(cloud = false): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(?:PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|LANG|LC_ALL|TZ|RIVYTT_SCHEDULE_(?:RUN_ID|TASK_ID|ATTEMPT_ID|FENCE))$/i.test(name)
    || (cloud && /^(?:HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|USER|USERNAME|CODEX_HOME|XDG_CONFIG_HOME|XDG_RUNTIME_DIR|DBUS_SESSION_BUS_ADDRESS)$/i.test(name))));
}
