import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

export function pilotEnv(){
  return Object.fromEntries(Object.entries(process.env).filter(([name])=>
    !/API_?KEY|SECRET|TOKEN|PASSWORD|NODE_OPTIONS|GOOGLE_APPLICATION_CREDENTIALS|CODEX_HOME/i.test(name)));
}

export function meter(root,profiles,limit){
  const directory=join(root,'meter');
  mkdirSync(directory);
  for(const [id,profile] of Object.entries(profiles)){
    const config=join(root,id+'-meter.json');
    assert.ok(profile.launcher?.executable&&Array.isArray(profile.launcher.args));
    writeFileSync(config,JSON.stringify({directory,limit,provider:profile.provider,launcher:profile.launcher}));
    profile.launcher={executable:process.execPath,args:[resolve('test/subscription-meter.mjs'),config]};
  }
  return ()=>receipts(root);
}

export function receipts(root){
  const directory=join(root,'meter');
  return readdirSync(directory).sort().map(file=>JSON.parse(readFileSync(join(directory,file),'utf8')));
}
