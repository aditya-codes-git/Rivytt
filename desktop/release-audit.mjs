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
  if(/\.(?:pfx|p12|jks|pdb|obj|iobj|ipdb|lib|dmp|pem|key|map|sqlite|db|log|asar)$/i.test(path)||
    /(?:^|\/)(?:\.env(?:\..*)?|\.git|\.npmrc|\.netrc|\.git-credentials|\.ssh|\.aws|id_(?:rsa|ed25519|ecdsa|dsa)|credentials?\.json|auth\.json|profiles\.json|conversations-v1\.json)(?:\/|$)/i.test(path))
    throw Error('Unexpected release asset: '+path);
  if(/\.(?:[mc]?js|tsx?|json|css|html|txt)$/i.test(path)&&
    /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9_]{24,}|github_pat_[A-Za-z0-9_]{24,}|AKIA[A-Z0-9]{16})\b/.test(readFileSync(join(root,path),'utf8')))
    throw Error('Review possible private key marker in '+path);
}



function verifiedTarball(entry){
  if(!entry||!URL.canParse(entry.resolved))return false;
  const address=new URL(entry.resolved);
  return address.origin==='https://registry.npmjs.org'&&!address.username&&!address.password&&!address.search&&!address.hash&&
    address.pathname.endsWith('.tgz')&&/^sha512-[A-Za-z0-9+/]{86}==$/.test(entry.integrity);
}

export function auditLock(packages,workspace){
  for(const [path,entry] of Object.entries(packages)){
    if(path===''||verifiedTarball(entry))continue;
    if(workspace&&packages['']?.workspaces?.includes(workspace.path)){
      if(path===workspace.path&&entry.name===workspace.name&&!entry.resolved&&!entry.link)continue;
      if(path==='node_modules/'+workspace.name&&entry.link===true&&entry.resolved===workspace.path&&packages[workspace.path]?.name===workspace.name)continue;
    }
    const separator=path.lastIndexOf('/node_modules/');
    if(entry.inBundle===true&&entry.resolved===undefined&&separator>0){
      const parent=packages[path.slice(0,separator)];
      const bundledName=path.slice(separator+'/node_modules/'.length);
      // Bundled dependencies are covered by the integrity of the enclosing tarball.
      if(verifiedTarball(parent)&&Array.isArray(parent.bundleDependencies)&&parent.bundleDependencies.includes(bundledName))continue;
    }
    throw Error('Unverified package in release dependency inventory: '+path);
  }
}
