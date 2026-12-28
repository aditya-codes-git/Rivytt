import {isDeepStrictEqual} from 'node:util';
import {lstatSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {contextIndex,workspaceSources} from './context.mjs';
import {nextLock,nextLockDigest} from './vite-cache.mjs';
import {nextPath,stackFileLimit,stackTotalLimit} from './private-tree.mjs';

const lockedManifest={...nextLock.packages[''],private:true};
export const nextSeeds=Object.freeze({
 'package.json':JSON.stringify(lockedManifest,null,2)+'\n',
 'package-lock.json':JSON.stringify(nextLock,null,2)+'\n',
 'pages/index.jsx':`import {useState} from 'react';
export default function Home(){
 const [count,setCount]=useState(0);
 return <main><h1>Next.js private preview</h1><p>Static page with a hydrated React control.</p>
 <button onClick={()=>setCount(count+1)}>Count {count}</button></main>;
}
`
});

export function selectNext(project,excluded=[]){
 const index=contextIndex(project,excluded);
 if(!readdirSync(index.root).length)
   return {seeded:true,files:Object.entries(nextSeeds).map(([path,text])=>({path,text})),lock:nextLockDigest};
 const denied=['.npmrc','pnpm-lock.yaml','yarn.lock','npm-shrinkwrap.json','bun.lock','bun.lockb','app','src','public','middleware.js','proxy.js'];
 if(denied.some(path=>lstatSync(join(index.root,path),{throwIfNoEntry:false}))||
    readdirSync(index.root).some(name=>/^(?:next\.config\.|postcss\.config\.|\.babelrc|babel\.config\.|tsconfig\.|jsconfig\.)/.test(name)))
   throw Error('Use the pinned Next.js Pages profile with one index page and no custom build configuration.');
 const paths=index.files.map(file=>file.path).filter(nextPath);
 if(!paths.includes('pages/index.jsx')||paths.length>32||index.files.some(({path})=>path.startsWith('pages/')&&!nextPath(path)))
   throw Error('Choose a Next.js project with pages/index.jsx and up to 32 supported sources.');
 const files=[...workspaceSources(index,paths,stackFileLimit),...workspaceSources(index,['package.json','package-lock.json'],96*1024)];
 const [manifest,lock]=files.slice(-2).map(file=>JSON.parse(file.text));
 if(!isDeepStrictEqual(manifest,lockedManifest)||!isDeepStrictEqual(lock,nextLock))
   throw Error('Use the pinned Next.js package.json and npm lock. Scripts and custom dependencies are unsupported.');
 if(files.reduce((size,file)=>size+Buffer.byteLength(file.text),0)>stackTotalLimit)throw Error('Next.js inputs exceed 160 KiB.');
 return {seeded:false,files,lock:nextLockDigest};
}
