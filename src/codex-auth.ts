import type { Command } from './contract.ts';
import type { runProcess } from './process.ts';
import { operatorEnvironment } from './security.ts';

export const chatgptLoginMethod = 'forced_login_method="chatgpt"';

export function chatgptEnvironment(): NodeJS.ProcessEnv {
  return operatorEnvironment(true);
}

export const codexToolRestrictions = ['-c', 'web_search="disabled"', '-c', 'mcp_servers={}', '-c', 'plugins={}',
  ...['shell_tool', 'multi_agent', 'apps', 'hooks', 'memories', 'goals', 'remote_plugin'].flatMap(feature => ['--disable', feature])];

export const codexTextItem = (type: string) => type === 'agent_message' || type === 'reasoning';

export async function checkChatgptLogin(launcher: Command, run: typeof runProcess,
  options: Pick<Parameters<typeof runProcess>[1], 'cwd' | 'env' | 'signal' | 'timeoutMs'>) {
  const { stdout, stderr, ...process } = await run({ executable: launcher.executable,
    args: [...launcher.args, '-c', chatgptLoginMethod, 'login', 'status'] },
  { ...options, timeoutMs: Math.min(options.timeoutMs, 10_000), maxOutputBytes: 8192 });
  const signedIn = process.exitCode === 0 && !process.stopReason
    && /^Logged in using ChatGPT\s*$/im.test(`${stdout ?? ''}\n${stderr ?? ''}`);
  return { process, signedIn };
}
