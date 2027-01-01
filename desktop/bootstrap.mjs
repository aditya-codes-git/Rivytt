import appAssets from './app-assets.cjs';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export const starterPaths = ['index.html', 'styles.css', 'app.js', 'README.md'];
export const starterCheck = 'checks/rivytt-browser.test.mjs';
export function emptyProject(root) {
  const walk = (directory, depth = 0) => depth < 32 && readdirSync(directory, { withFileTypes: true }).every(entry =>
    depth === 0 && entry.name === '.git' ? true : entry.isDirectory() && !entry.isSymbolicLink() && walk(join(directory, entry.name), depth + 1));
  return walk(root);
}

// This trusted check lives in the private baseline, never in model-editable scope.
export const starterSeeds = { [starterCheck]: `import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {Script} from 'node:vm';
test('Browser app structure and offline JavaScript',()=>{
const paths=['index.html','styles.css','app.js','README.md'];
if(paths.every(path=>!existsSync(path))){console.log('Empty baseline verified');}
else {
 for(const path of paths)assert.ok(existsSync(path), 'Missing app file: '+path);
 const html=readFileSync('index.html','utf8'),css=readFileSync('styles.css','utf8'),js=readFileSync('app.js','utf8');
 assert.match(html,/<!doctype html>/i);assert.match(html,/<title>[^<]+<\\/title>/i);
 assert.match(html,/<html[^>]*\\blang=/i);assert.match(html,/<meta[^>]*name=["']viewport["']/i);
 assert.match(html,/<link[^>]*href=["'](?:\\.\\/)?styles\\.css["']/i);
 assert.match(html,/<script[^>]*src=["'](?:\\.\\/)?app\\.js["']/i);
 assert.ok(css.trim().length>20,'Missing app styling');assert.ok(js.trim().length>20,'Missing app behavior');
 new Script(js,{filename:'app.js'});
 for(const text of [html,css,js])assert.doesNotMatch(text,/https?:\\/\\/|\\b(?:fetch|XMLHttpRequest|WebSocket|eval)\\s*\\(|<iframe|<audio|<video/i,'Starter must run offline without remote resources or embedded media');
 assert.ok(readFileSync('README.md','utf8').trim().length>30,'Explain how to open and use the app');
 console.log('Browser app structure, offline resources and JavaScript syntax verified. Review feature behavior in a browser.');
}
});
` };

const fields=['html','css','js','readme'];
export const browserSchema={type:'object',properties:{
  ...Object.fromEntries(fields.map(key=>[key,{type:'string',minLength:1,maxLength:7600}])),
  finalReply:{type:'string'},
},required:[...fields,'finalReply'],additionalProperties:false};
export function browserProposal(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>key!=='finalReply'&&!fields.includes(key))||
      fields.some(key=>typeof value[key]!=='string'||!value[key].trim()))
    throw Error('Expected four non-empty app files up to 8 KiB each.');
  for(const [i,key] of fields.entries()){
    const size=Buffer.byteLength(value[key]);
    if(size>8192)throw Error(starterPaths[i]+' exceeded the 8 KiB limit ('+size+' bytes). Request a more compact implementation.');
  }
  return {version:1,questions:[],finalReply:value.finalReply,tasks:[{id:'app',goal:'Build the requested offline app',
    acceptance:['Open index.html offline and verify the requested interactions on desktop and mobile.'],
    dependsOn:[],readPaths:[],checks:[starterCheck],edits:starterPaths.map((path,i)=>({path,after:value[fields[i]]}))}]};
}

export function appSeeds(extra){
  if(!extra.length)return starterSeeds;
  const paths=appAssets.assets(extra).sort();
  return {[starterCheck]:starterSeeds[starterCheck].replace("assert.match(html,/<!doctype",`for(const path of ${JSON.stringify(paths)}){
    const body=readFileSync(path,'utf8');
    assert.ok(body.trim()&&html.includes(path),'Unused or empty local asset');
    if(path.endsWith('.js'))new Script(body,{filename:path});
    assert.doesNotMatch(body,/https?:|WebSocket|XMLHttpRequest|fetch[(]|eval[(]/i);
  }
  assert.match(html,/<!doctype`)};
}

export function starterScope(extra=[]) {
  return { readPaths: [], writePaths: [...starterPaths,...appAssets.assets(extra)], checks: [starterCheck], finalChecks: [starterCheck],
    protectedPaths: [starterCheck], maxParallel: 1, allowDelete: false };
}

export function validateStarterProposal(proposal,extra=[]) {
  const required=[...starterPaths,...appAssets.assets(extra)];
  if (proposal?.questions?.length && proposal?.tasks?.length === 0) return;
  const tasks = proposal?.tasks;
  if (!Array.isArray(tasks) || tasks.length !== 1) throw new Error('A browser starter must contain one complete app task');
  const edits = tasks[0].edits;
  if (!Array.isArray(edits) || edits.length !== required.length || required.some(path => !edits.some(edit => edit.path === path))
    || edits.some(edit => typeof edit.after !== 'string' || !edit.after.trim())) throw new Error('The starter must create index.html, styles.css, app.js and README.md');
}

export const starterInstructions = 'Build a complete offline browser app from the user request using exactly index.html, styles.css, app.js and README.md in one task. '
  + 'Use plain HTML, CSS and classic JavaScript with no imports, package installation, remote URLs, network calls, embedded audio/video, external assets or build tools. '
  + 'Use localStorage when persistence is useful. Include accessible labels, responsive design, empty states and meaningful interactions. '
  + 'Link styles.css and defer app.js from index.html. Include lang, viewport and title. README.md must explain opening index.html and feature checks. '
  + 'Use checks/rivytt-browser.test.mjs as the only task check. It checks structure, offline resources and JS syntax, not user requirements. '
  + 'Write acceptance criteria that describe real user-visible behavior. If the request requires a backend, external services or unsupported tooling, ask clarifying questions with no tasks rather than pretending those features work. '
  + 'Source content is limited to 8192 bytes per file. Return only the normal proposal schema.';
