import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..', '.m0');
const requireFramework = createRequire(join(root, 'frameworks', 'package.json'));
const { Annotation, Command, END, MemorySaver, START, StateGraph, interrupt } = requireFramework('@langchain/langgraph');
const { Mastra } = requireFramework('@mastra/core/mastra');
const { InMemoryStore } = requireFramework('@mastra/core/storage');
const { createStep, createWorkflow } = requireFramework('@mastra/core/workflows');
const { z } = requireFramework('zod');

const runDirectory = mkdtempSync(join(root, 'framework-run-'));
const approval = { approved: true };
const effect = name => appendFileSync(join(runDirectory, `${name}.txt`), 'effect\n');
const count = name => readFileSync(join(runDirectory, `${name}.txt`), 'utf8').trim().split('\n').length;

const langgraph = new StateGraph(Annotation.Root({ approved: Annotation() }))
  .addNode('approval', () => {
    effect('langgraph');
    return interrupt('Approve the fixture?');
  })
  .addEdge(START, 'approval')
  .addEdge('approval', END)
  .compile({ checkpointer: new MemorySaver() });
const config = { configurable: { thread_id: 'm0' } };
assert.equal((await langgraph.invoke({}, config)).__interrupt__.length, 1);
assert.equal(count('langgraph'), 1);
assert.equal((await langgraph.invoke(new Command({ resume: approval }), config)).approved, true);
assert.equal(count('langgraph'), 2);

const output = z.object({ approved: z.boolean() });
const step = createStep({
  id: 'approval', inputSchema: z.object({}), outputSchema: output, resumeSchema: output,
  execute: async ({ resumeData, suspend }) => {
    effect('mastra');
    if (!resumeData) return suspend({});
    return resumeData;
  },
});
const workflow = createWorkflow({ id: 'm0', inputSchema: z.object({}), outputSchema: output }).then(step).commit();
const mastra = new Mastra({ workflows: { m0: workflow }, storage: new InMemoryStore() });
const run = await mastra.getWorkflow('m0').createRun();
assert.equal((await run.start({ inputData: {} })).status, 'suspended');
assert.equal(count('mastra'), 1);
const completed = await run.resume({ step: 'approval', resumeData: approval });
assert.equal(completed.status, 'success');
assert.deepEqual(completed.result, approval);
assert.equal(count('mastra'), 2);

console.log(JSON.stringify({ runDirectory, langGraphEffectCount: count('langgraph'), mastraEffectCount: count('mastra') }));
