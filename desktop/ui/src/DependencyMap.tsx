import React from 'react';
import type { Task } from './types';

export function DependencyMap({tasks}:{tasks:Task[]}) {
  const byId=new Map(tasks.map(task=>[task.id,task])),depths=new Map<string,number>(),lanes=new Map<number,number>();
  function depth(id:string,seen=new Set<string>()):number {
    if(depths.has(id))return depths.get(id)!;
    if(seen.has(id))return 0;
    const task=byId.get(id),trail=new Set([...seen,id]);
    const value=Math.max(0,...(task?.dependsOn||[]).map(dependency=>depth(dependency,trail)+1));
    depths.set(id,value);return value;
  }
  const nodes=tasks.map(task=>{const lane=depth(task.id),row=lanes.get(lane)||0;lanes.set(lane,row+1);return {...task,x:20+lane*155,y:20+row*60};});
  const width=Math.max(260,...nodes.map(node=>node.x+135)),height=Math.max(100,...nodes.map(node=>node.y+50));
  return <details className="dependency-map"><summary>Task dependencies</summary><div className="dependency-scroll"><svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Approved task dependency graph">
    {nodes.flatMap(node=>node.dependsOn.map(id=>{const source=nodes.find(item=>item.id===id);if(!source)return null;const start=source.x+120,end=node.x,middle=(start+end)/2;return <path key={id+node.id} className="dependency-wire" d={`M${start} ${source.y+18}C${middle} ${source.y+18},${middle} ${node.y+18},${end} ${node.y+18}`}/>;}))}
    {nodes.map(node=><g key={node.id}><title>{node.id+(node.dependsOn.length?' depends on '+node.dependsOn.join(', '):' can start independently')}</title><rect className="dependency-node" x={node.x} y={node.y} width="120" height="36" rx="10"/><text x={node.x+12} y={node.y+23}>{node.id.length>14?node.id.slice(0,12)+'…':node.id}</text></g>)}
  </svg></div><ul className="sr-only">{tasks.map(task=><li key={task.id}>{task.id}: {task.dependsOn.join(', ')||'No dependencies'}</li>)}</ul></details>;
}
