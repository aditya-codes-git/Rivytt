import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,linkSync,existsSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {contextIndex} from '../desktop/context.mjs';
import {workspaceMap} from '../desktop/workspace-map.mjs';
import {inspectProject} from '../desktop/project.mjs';

function fixture(){
  mkdirSync('.desktop',{recursive:true});
  const root=mkdtempSync(resolve('.desktop/t1-unit-'));
  const add=(path,text='')=>{
    const file=join(root,path);
    mkdirSync(dirname(file),{recursive:true});writeFileSync(file,text);
  };
  return {root,add,map:(excluded=[])=>workspaceMap(contextIndex(root,excluded))};
}

test('unknown and mixed folders are local, never run manifests or expose excluded paths',()=>{
  const {root,add,map}=fixture();
  assert.equal(inspectProject(root).empty,true);
  add('notes.txt','hello');
  assert.deepEqual(map().packages,[]);
  add('web/package.json','{"scripts":{"prepare":"echo danger > touched"}}');
  add('web/next.config.js','throw Error()');
  add('web/button.test.cjs');
  add('api/go.mod');add('ml/pyproject.toml');
  add('.gitignore','ignored/');add('ignored/Cargo.toml');
  add('.env');add('secret/requirements.txt');add('first.txt');
  linkSync(join(root,'first.txt'),join(root,'duplicate.txt'));
  const view=map(['secret/requirements.txt']);
  assert.deepEqual(view.paths.sort(),['.gitignore','api/go.mod','ml/pyproject.toml','notes.txt','web/button.test.cjs','web/next.config.js','web/package.json']);
  assert.deepEqual(view.packages.flatMap(p=>p.stacks).sort(),['Go','Next.js','Node.js','Python']);
  assert.ok(inspectProject(root).checks.includes('web/button.test.cjs'));
  assert.equal(existsSync(join(root,'.git')),false);
  assert.equal(existsSync(join(root,'web/touched')),false);
  assert.equal(JSON.stringify(view).includes('scripts'),false);
});

test('working files include dirty, untracked and test paths without changing Git',()=>{
  const {root,add,map}=fixture();
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',windowsHide:true});
  git('init','-q');add('tracked.py','x=1');git('add','tracked.py');
  git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-qm','seed');
  add('tracked.py','x=2');add('new.py');add('new.test.cjs');
  const before=git('status','--porcelain');
  const snapshot=inspectProject(root);
  assert.ok(snapshot.dirty);assert.ok(!snapshot.files.includes('new.py'));
  assert.deepEqual(map().paths.sort(),['new.py','new.test.cjs','tracked.py']);
  assert.equal(git('status','--porcelain'),before);
});
