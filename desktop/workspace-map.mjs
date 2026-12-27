// Local navigation metadata only. A marker never authorizes an executable or a provider.
const markers=new Map(Object.entries({
  'package.json':'Node.js','tsconfig.json':'TypeScript','go.mod':'Go','go.work':'Go',
  'pyproject.toml':'Python','requirements.txt':'Python','setup.py':'Python',
  'Cargo.toml':'Rust','pom.xml':'Java','build.gradle':'Gradle','build.gradle.kts':'Gradle',
  'composer.json':'PHP','Gemfile':'Ruby','CMakeLists.txt':'CMake','Package.swift':'Swift'
}));
function stack(name){
  if(/^next\.config\.[cm]?[jt]s$/.test(name))return 'Next.js';
  if(/^vite\.config\.[cm]?[jt]s$/.test(name))return 'Vite';
  if(/\.(csproj|fsproj|sln)$/.test(name))return '.NET';
  return markers.get(name);
}

export function workspaceMap(index){
  const roots=new Map(),paths=[];
  let bytes=0;
  for(const {path} of index.files){
    bytes+=Buffer.byteLength(path);
    if(bytes>4*1024*1024)throw Error('Workspace paths exceed 4 MiB. Open a smaller folder.');
    paths.push(path);
    const slash=path.lastIndexOf('/'),type=stack(path.slice(slash+1));
    if(!type)continue;
    const root=slash<0?'.':path.slice(0,slash);
    if(!roots.has(root))roots.set(root,new Set());
    roots.get(root).add(type);
  }
  return {paths,omitted:index.omitted,packages:Array.from(roots,([root,types])=>({root,stacks:[...types]}))};
}
