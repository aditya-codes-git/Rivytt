import { parseOllama } from './config.ts';
import { Ollama } from './client.ts';
import { infer } from './infer.ts';

const chunks: Buffer[] = [];
let size = 0;
for await (const chunk of process.stdin) {
  size += chunk.length;
  if (size > 64 * 1024) throw new Error('Ollama worker envelope exceeds limit');
  chunks.push(chunk);
}
const task = JSON.parse(Buffer.concat(chunks).toString('utf8'));
const policy = parseOllama(task.policy);
if (task.purpose !== 'summary' && task.purpose !== 'code') throw new Error('Invalid Ollama purpose');
const client = new Ollama(policy.host, AbortSignal.timeout(Math.max(1, Math.floor(task.timeoutMs) - 500)));
const result = await infer(client, policy, task.purpose, task.goal, task.expectedValue);
console.log(JSON.stringify(result));
