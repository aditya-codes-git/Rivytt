import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,lstatSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

export const wheelHash='4721f391ed90541fddacab5acf947aa0d3dc7d27b2e1e8eda2be8970586c3274';
const url='https://files.pythonhosted.org/packages/b7/ce/149a00dd41f10bc29e5921b496af8b574d8413afcd5e30dfa0ed46c2cc5e/six-1.17.0-py2.py3-none-any.whl';
const verify=bytes=>{
 if(bytes.length!==11050||createHash('sha256').update(bytes).digest('hex')!==wheelHash)
   throw Error('Pinned wheel failed integrity verification.');
 return bytes;
};
export function cachedWheel(root=tmpdir()){
 const dir=join(root,'rivytt-wheels-v1'),path=join(dir,wheelHash);
 const stat=lstatSync(dir,{throwIfNoEntry:false});
 if(!stat)return;
 if(!stat.isDirectory())throw Error('Unsafe dependency cache.');
 const file=lstatSync(path,{throwIfNoEntry:false});
 if(!file)return;
 if(!file.isFile()||file.nlink!==1||file.size!==11050)throw Error('Invalid dependency cache entry.');
 return verify(readFileSync(path));
}
export async function prepareWheel(signal,root=tmpdir()){
 if(cachedWheel(root))return true;
 const response=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
 if(response.status!==200||response.url!==url)throw Error('Approved wheel unavailable.');
 const chunks=[];
 let size=0;
 for await(const chunk of response.body){
   if((size+=chunk.length)>11050)throw Error('Wheel exceeds pinned size.');
   chunks.push(chunk);
 }
 const bytes=verify(Buffer.concat(chunks));
 signal.throwIfAborted();
 const dir=join(root,'rivytt-wheels-v1');
 mkdirSync(dir,{recursive:true,mode:0o700});
 if(cachedWheel(root))return true;
 const temp=join(dir,randomUUID());
 writeFileSync(temp,bytes,{flag:'wx',mode:0o600});
 try{signal.throwIfAborted();renameSync(temp,join(dir,wheelHash));}
 finally{rmSync(temp,{force:true});}
 return true;
}

export const python={
 image:'python@sha256:2250ab58be81eeb3fc8bf1aed26c0cf3f3067a82646d2d769e032613e7432d7f',executable:'/usr/local/bin/python3',
 args:['-I','-B','-S','-c',`import sys, json, unittest, io, base64
data=json.load(sys.stdin)
for f in data['files']:
    with open(f['path'],'x') as out: out.write(f['text'])
if data.get('wheel'):
    with open('pinned.zip','xb') as out: out.write(base64.b64decode(data['wheel']))
    sys.path.insert(0,'/work/pinned.zip')
sys.path.insert(0,'/work')
suite=unittest.defaultTestLoader.loadTestsFromName(data['check'][:-3])
class Result(unittest.TestResult):
    def __init__(self):
        super().__init__()
        self.rows=[]
    def addSuccess(self,t): self.rows.append([t.id(),'passed'])
    def addFailure(self,t,e):
        super().addFailure(t,e)
        self.rows.append([t.id(),'failed'])
r=Result()
suite.run(r)
if r.errors or r.skipped or r.expectedFailures or r.unexpectedSuccesses or r.testsRun!=len(r.rows): sys.exit(2)
print(json.dumps(r.rows))
sys.exit(0 if r.wasSuccessful() else 1)`]
};
export const go={
 image:'golang@sha256:c268a04d59aea0b180ed9946a658cfab9e7b3391dc90eed6e4969ccff98c851f',executable:'/bin/sh',memory:768,scratch:'rw,exec,nosuid,nodev,size=384m,uid=1000,gid=1000,mode=0700',
 args:['-ec',`while read -r name data; do
  printf '%s' "$data" | base64 -d > "$name"
done
export GOCACHE=/work/cache GOTMPDIR=/work HOME=/work GOENV=off GO111MODULE=off GOWORK=off GOTOOLCHAIN=local GOMAXPROCS=2 CGO_ENABLED=0 GOPROXY=off GOSUMDB=off
exec /usr/local/go/bin/go test -p 2 -json -vet=off -count=1 -timeout=8s .`]
};
export const runtimeFor=check=>/^test_[a-zA-Z0-9_]+\.py$/.test(check)?python:/^[A-Za-z][a-zA-Z0-9_]*_test\.go$/.test(check)?go:undefined;

export function dependency(files){
 const lock=files.find(f=>f.path==='requirements.txt');
 if(!lock)return false;
 if(lock.text.trim()!=='six==1.17.0 --hash=sha256:'+wheelHash)
   throw Error('Unsupported dependencies. Only the reviewed hash-locked six 1.17.0 wheel is available. Native builds and install scripts are disabled.');
 return true;
}
export function runtimeInput(files,check){
 const adapter=runtimeFor(check);
 if(!adapter||files[0]?.path!==check||new Set(files.map(f=>f.path)).size!==files.length||
   files.some(({path},i)=>i&& (runtimeFor(path)||!(adapter===go?/^[A-Za-z]\w*\.go$/:/^(?:[A-Za-z]\w*\.py|requirements\.txt)$/).test(path))))
   throw Error('Invalid runtime inputs.');
 if(adapter===go)return files.map(f=>f.path+' '+Buffer.from(f.text).toString('base64')+'\n').join('');
 const wheel=dependency(files)&&cachedWheel();
 if(wheel===undefined)throw Error('Prepare the pinned wheel before offline verification.');
 return JSON.stringify({files,check,wheel:wheel&&wheel.toString('base64')});
}
export function runtimeResult(result,check){
 let rows;
 try{
  if(runtimeFor(check)===python)rows=JSON.parse(result.output);
  else{
   const events=result.output.trim().split('\n').map(line=>JSON.parse(line));
   if(events.some(e=>e.Action==='skip'||e.Action==='build-fail'||/network is unreachable|connection refused|no such host|permission denied/i.test(e.Output||'')))throw Error();
   rows=events.filter(e=>e.Test&&['pass','fail'].includes(e.Action)).map(e=>[e.Test,e.Action==='pass'?'passed':'failed']);
   if(rows.length!==events.filter(e=>e.Action==='run').length)throw Error();
  }
  if(!Array.isArray(rows)||!rows.length||rows.some(([id,s])=>typeof id!=='string'||!id||!['passed','failed'].includes(s))||
    new Set(rows.map(r=>r[0])).size!==rows.length)throw Error();
  const fail=rows.filter(r=>r[1]==='failed').length;
  if((fail===0)!==(result.status==='exited'))throw Error();
  return {...result,output:JSON.stringify(rows),cases:rows,counts:{tests:rows.length,pass:rows.length-fail,fail,skipped:0,cancelled:0,todo:0}};
 }catch{throw Error('No complete independent test run. Check dependencies, network denial, compilation and nonempty tests.');}
}
