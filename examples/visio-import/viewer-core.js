/* Logic Studio 查看器 · 核心：状态/常量/工具/加载/变换 */
'use strict';
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const FILES = ['1+N+P流程.lsd','保单录入流程（现有系统）.lsd','保司险种协议维护流程.lsd','线上信息收集及快易查流程.lsd','线上授权流程.lsd','线下-授权协议签署流程.lsd','线下信息收集及快易查流程.lsd','险种费率与佣金配置流程（现有系统）.lsd'];
const TYPE_SHAPE = { process:'rect', predefinedProcess:'rect', roundRect:'rect', rect:'rect', decision:'diamond', data:'parallelogram', terminator:'roundrect', note:'note', lane:'lane' };
const TYPE_COLOR = { process:'#2563eb', predefinedProcess:'#16a34a', rect:'#2563eb', roundRect:'#d97706', decision:'#ca8a04', data:'#9333ea', terminator:'#dc2626', note:'#ea580c', lane:'#94a3b8' };

const STATE = {
  doc:null, file:'', mode:'browse', theme:'light', preset:'classic',
  sel:null, focus:null, traceNode:null, traceDir:'down',
  compareA:null, compareB:null, pickFrom:null, pickTo:null,
  laneVisible:{}, hidden:{}, edgesOn:true,
  pan:{x:0,y:0}, zoom:1,
  story:null, storyTimer:null, storyIdx:0, storyPlayMode:false,
  canvasW:0, canvasH:0
};

function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._tm); t._tm=setTimeout(()=>t.classList.remove('show'),2200); }
function nodeById(id){ if(!STATE.doc) return null; return STATE.doc.pages[0].nodes.find(n=>n.id===id); }
function laneOfId(nid){ const g=STATE.doc.pages[0].groups.find(gg=>gg.nodes.includes(nid)); return g?g.id:null; }
function laneOf(nid){ const g=STATE.doc.pages[0].groups.find(gg=>gg.nodes.includes(nid)); return g?g.name:null; }

function adjMap(){
  const pg=STATE.doc.pages[0], out={};
  pg.nodes.forEach(n=>out[n.id]={in:[],out:[]});
  (pg.edges||[]).forEach(e=>{ if(out[e.from]&&out[e.to]){ out[e.from].out.push(e); out[e.to].in.push(e); } });
  return out;
}

async function loadFile(name){
  const ld=$('loading'); ld.classList.remove('hide'); ld.innerHTML='<div class="spinner"></div>加载文档…';
  try{
    const r=await fetch(name); if(!r.ok) throw new Error('HTTP '+r.status);
    const doc=await r.json();
    if(!doc||!doc.pages||!doc.pages[0]) throw new Error('非法的 .lsd 文件');
    STATE.doc=doc; STATE.file=name;
    STATE.sel=STATE.focus=STATE.traceNode=STATE.compareA=STATE.compareB=STATE.pickFrom=STATE.pickTo=null;
    STATE.laneVisible={}; STATE.hidden={}; STATE.edgesOn=true; stopStory();
    (doc.pages[0].groups||[]).forEach(g=>STATE.laneVisible[g.id]=true);
    STATE.pan={x:0,y:0}; STATE.zoom=1;
    buildSidebar(); render(); fit();
    const pg=doc.pages[0];
    $('statInfo').textContent=`${pg.nodes.length} 节点 · ${(pg.edges||[]).length} 连线 · ${(pg.groups||[]).length} 泳道`;
    ld.classList.add('hide');
    history.replaceState(null,'', '#'+encodeURIComponent(name));
  }catch(e){
    ld.classList.remove('hide');
    ld.innerHTML=`<div>无法加载 ${esc(name)}<br><br><span style="font-size:12px">${esc(e.message)}</span><br><br><button class="icon-btn" onclick="location.reload()">重试</button></div>`;
  }
}

function computeBounds(){
  const pg=STATE.doc.pages[0]; let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  pg.nodes.forEach(n=>{ minX=Math.min(minX,n.x); minY=Math.min(minY,n.y); maxX=Math.max(maxX,n.x+n.width); maxY=Math.max(maxY,n.y+n.height); });
  if(!isFinite(minX)){ minX=0;minY=0;maxX=900;maxY=600; }
  return {minX,minY,maxX,maxY,w:maxX-minX,h:maxY-minY};
}

function applyTransform(){
  const svg=$('svg-root');
  svg.style.transform=`translate(${STATE.pan.x}px, ${STATE.pan.y}px) scale(${STATE.zoom})`;
  $('grid').style.backgroundSize=`${22*STATE.zoom}px ${22*STATE.zoom}px`;
}
function centerOn(x,y){
  const vp=$('viewport');
  const cw=vp.clientWidth||800, ch=vp.clientHeight||600;
  STATE.pan={ x: cw/2 - x*STATE.zoom, y: ch/2 - y*STATE.zoom };
  applyTransform();
}
function fit(){
  const vp=$('viewport');
  const cw=vp.clientWidth||800, ch=vp.clientHeight||600;
  const B=computeBounds(); const pad=70; const W=B.w+pad*2, H=B.h+pad*2;
  STATE.zoom=Math.min(cw/W, ch/H, 1.4); STATE.zoom=Math.max(0.05,STATE.zoom);
  STATE.pan={ x:(cw-W*STATE.zoom)/2, y:(ch-H*STATE.zoom)/2 };
  applyTransform();
}
function zoomBy(f){
  const vp=$('viewport');
  const cw=vp.clientWidth||800, ch=vp.clientHeight||600;
  const px=cw/2, py=ch/2;
  const nz=Math.max(0.05,Math.min(4, STATE.zoom*f));
  STATE.pan.x = px - (px-STATE.pan.x)*(nz/STATE.zoom);
  STATE.pan.y = py - (py-STATE.pan.y)*(nz/STATE.zoom);
  STATE.zoom=nz; applyTransform();
}
