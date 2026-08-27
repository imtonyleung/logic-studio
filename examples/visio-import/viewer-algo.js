/* Logic Studio 查看器 · 图算法 */
'use strict';

/* 可达集（含自身） */
function reachSet(start, dir){
  const adj=adjMap(); const seen=new Set();
  if(!adj[start]) return seen;
  const q=[start]; seen.add(start);
  while(q.length){
    const cur=q.shift();
    const list=dir==='up'?adj[cur].in:adj[cur].out;
    for(const e of list){
      const nb=dir==='up'?e.from:e.to;
      if(!seen.has(nb)){ seen.add(nb); q.push(nb); }
    }
  }
  return seen;
}

/* 最短路径（BFS） */
function shortestPath(from,to){
  if(from===to) return {nodes:[from],edges:[]};
  const adj=adjMap(); const prev={}; const seen=new Set([from]); const q=[from];
  while(q.length){
    const cur=q.shift();
    for(const e of adj[cur].out){
      if(!seen.has(e.to)){
        seen.add(e.to); prev[e.to]={node:cur,edge:e};
        if(e.to===to) return buildPath(prev,from,to);
        q.push(e.to);
      }
    }
  }
  return null;
}
function buildPath(prev,from,to){
  const nodes=[to], edges=[];
  let cur=to;
  while(cur!==from){ const p=prev[cur]; nodes.unshift(p.node); edges.unshift(p.edge); cur=p.node; }
  return {nodes,edges};
}

/* 所有简单路径（限长） */
function allSimplePaths(from,to,maxLen){
  const adj=adjMap(); const results=[];
  const dfs=(cur,path,edges,visited)=>{
    if(path.length>maxLen) return;
    if(cur===to){ results.push({nodes:path.slice(),edges:edges.slice()}); return; }
    for(const e of adj[cur].out){
      if(!visited.has(e.to)){
        visited.add(e.to); path.push(e.to); edges.push(e);
        dfs(e.to,path,edges,visited);
        visited.delete(e.to); path.pop(); edges.pop();
      }
    }
  };
  const v=new Set([from]); dfs(from,[from],[],v);
  results.sort((a,b)=>a.nodes.length-b.nodes.length);
  return results;
}

/* 拓扑排序（故事播放顺序，跳过泳道） */
function topoOrder(){
  const pg=STATE.doc.pages[0];
  const adj=adjMap(); const inDeg={};
  pg.nodes.filter(n=>n.type!=='lane').forEach(n=>inDeg[n.id]=0);
  pg.nodes.forEach(n=>{
    if(n.type==='lane') return;
    adj[n.id].out.forEach(e=>{ if(inDeg[e.to]!=null) inDeg[e.to]=(inDeg[e.to]||0)+1; });
  });
  const q=Object.keys(inDeg).filter(id=>inDeg[id]===0);
  const order=[];
  while(q.length){
    const cur=q.shift(); order.push(cur);
    for(const e of adj[cur].out){ if(inDeg[e.to]!=null && --inDeg[e.to]===0) q.push(e.to); }
  }
  Object.keys(inDeg).forEach(id=>{ if(!order.includes(id)) order.push(id); });
  return order;
}

/* 语义角色：判定节点角色 */
function semanticRole(n){
  const role=[];
  if(n.type==='decision') role.push('判断');
  if(n.type==='terminator') role.push('起止');
  if(n.type==='data') role.push('数据');
  if(n.type==='predefinedProcess'||n.type==='process'||n.type==='rect') role.push('处理');
  if(n.type==='note') role.push('注释');
  return role.join(' · ')||'未知';
}
