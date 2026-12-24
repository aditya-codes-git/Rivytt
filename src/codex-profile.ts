import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { chatgptEnvironment, chatgptLoginMethod, codexToolRestrictions } from './codex-auth.ts';
import type { Command } from './contract.ts';
import { terminateTree } from './process.ts';

export type Account = { type: 'chatgpt'; plan: string; account: string };
export const accountProbeTimeoutMs = 30000;

export async function readAccount(launcher: Command, home: string, credentials: 'file' | 'auto', signal?:AbortSignal): Promise<Account> {
  if(signal?.aborted)throw new Error('Account check interrupted');
  return new Promise((resolve, reject) => {
    const child = spawn(launcher.executable, [...launcher.args, '-c', chatgptLoginMethod,
      '-c', 'model_provider="openai"', '-c', 'cli_auth_credentials_store="' + credentials + '"', ...codexToolRestrictions, 'app-server'], {
      env: { ...chatgptEnvironment(), CODEX_HOME: home }, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'ignore'],
    });
    const lines = createInterface({ input: child.stdout });
    let settled = false;
    let aborting=false,killHandled=false,unresolved=false;
    let bytes = 0;
    const finish = (value?: Account) => {
      if (settled) return;
      if(aborting&&!killHandled)return;
      settled = true;
      signal?.removeEventListener('abort',abort);
      clearTimeout(timer);
      child.stdin.end();
      lines.close();
      const cleanup = setTimeout(() => child.kill(), 1500);
      cleanup.unref();
      child.once('exit', () => clearTimeout(cleanup));
      if (value&&!signal?.aborted) resolve(value); else reject(Object.assign(new Error(signal?.aborted?'Account check interrupted':'ChatGPT account could not be verified'),{unresolved}));
    };
    const abort=()=>{if(aborting||settled)return;aborting=true;if(child.pid)void terminateTree(child.pid).then(confirmed=>{unresolved=!confirmed;killHandled=true;finish();});else{killHandled=true;finish();}};
    signal?.addEventListener('abort',abort,{once:true});
    const timer = setTimeout(() => finish(), accountProbeTimeoutMs);
    const send = (message: unknown) => child.stdin.write(JSON.stringify(message) + '\n');
    child.once('error', () => finish());
    child.once('exit', () => finish());
    child.stdin.on('error', () => {});
    child.stdout.on('data', chunk => { bytes += chunk.length; if (bytes > 65536) { finish(); child.kill(); } });
    lines.on('line', line => {
      try {
        const message = JSON.parse(line);
        if (message.id === 0 && message.result) {
          send({ method: 'initialized', params: {} });
          send({ id: 1, method: 'account/read', params: { refreshToken: false } });
        }
        if (message.id === 1) {
          const account = message.result?.account;
          if (account?.type !== 'chatgpt' || typeof account.email !== 'string' || !account.email) finish();
          else finish({ type: 'chatgpt', plan: account.planType ?? 'unknown',
            account: createHash('sha256').update(account.email.toLowerCase()).digest('hex') });
        }
      } catch { finish(); }
    });
    send({ id: 0, method: 'initialize', params: { clientInfo: { name: 'rivytt', title: 'Rivytt', version: '0.1.0' } } });
    if(signal?.aborted)abort();
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    let input = '';
    for await (const chunk of process.stdin) { input += chunk; if (input.length > 8192) throw new Error(); }
    const { launcher, home, credentials } = JSON.parse(input);
    if (!launcher || typeof launcher.executable !== 'string' || !Array.isArray(launcher.args) || typeof home !== 'string'
      || !['auto', 'file'].includes(credentials)) throw new Error();
    console.log(JSON.stringify(await readAccount(launcher, home, credentials)));
  } catch { console.error('ChatGPT profile verification failed'); process.exitCode = 1; }
}
