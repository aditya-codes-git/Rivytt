import {flipFuses,getCurrentFuseWire,FuseVersion,FuseV1Options as F,FuseState} from '@electron/fuses';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const policy={
  [F.RunAsNode]:false,[F.EnableCookieEncryption]:true,
  [F.EnableNodeOptionsEnvironmentVariable]:false,[F.EnableNodeCliInspectArguments]:false,
  // The current shell loads ES modules from file URLs. Keep Electron's file compatibility until that changes.
};
export async function hardenShell(binary){
  await flipFuses(binary,{version:FuseVersion.V1,...policy});
  const wire=await getCurrentFuseWire(binary);
  for(const [key,value] of Object.entries(policy)){
    if(wire[key]!== (value?FuseState.ENABLE:FuseState.DISABLE))throw Error('Electron fuse verification failed: '+F[key]);
  }
}
export function auditFile(root,path){
  if(/\.(?:pdb|obj|iobj|ipdb|lib|dmp|pem|key|map|sqlite|db|log|asar)$/i.test(path)||
    /(?:^|\/)(?:\.env(?:\..*)?|\.git|\.npmrc|auth\.json|profiles\.json|conversations-v1\.json)(?:\/|$)/i.test(path))
    throw Error('Unexpected release asset: '+path);
  if(/\.(?:[mc]?js|tsx?|json|css|html|txt)$/i.test(path)&&
    /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/.test(readFileSync(join(root,path),'utf8')))
    throw Error('Review possible private key marker in '+path);
}

