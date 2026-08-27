/* Logic Studio 查看器 · 交互：选择/聚焦/抽屉/追踪/对比/路径/故事 */
'use strict';

function selectNode(id){
  if(STATE.mode==='compare'){ comparePick(id); return; }
  if(STATE.mode==='path'){ pathPick(id); return; }
  if(STATE.mode==='trace'){
    STATE.traceNode=id; applyTrace(); return;
  }
  STATE.sel=id; openDrawer(id); render();
}
function clearSel(){
  STATE.sel=null; STATE.focus=null;
  if(STATE.mode==='trace') STATE.traceNode=null;
  closeDrawer(); render();
  if(STATE.mode!=='browse') setMode('browse');
}
function focusNode(id){
  const n=nodeById(id); if(!n) return;
  STATE.focus=id;
  const B=computeBounds(); const ox=B.minX-70, oy=B.minY-70;
  centerOn(n.x+n.width/2-ox, n.y+n.height/2-oy);
  render();
}

/* ─── 抽屉 ─── */
function openDrawer(id){
  const n=nodeById(id); if(!n) return;
  $('drawerTitle').textContent=n.label||'(无标签)';
  const lane=laneOf(id);
  let h=`<div class="field"><span class="k">标识</span><div class="v"><span class="chip">${esc(n.id)}</span></div></div>`;
  h+=`<div class="field"><span class="k">语义角色</span><div class="v">${semanticRole(n)}</div></div>`;
  h+=`<div class="field"><span class="k">类型</span><div class="v"><span class="chip" style="color:${TYPE_COLOR[n.type]||'#475569'}">${esc(n.type)}</span>${lane?`<span class="chip">泳道 · ${esc(lane)}</span>`:''}</div></div>`;
  h+=`<div class="field"><span class="k">位置</span><div class="v">x ${Math.round(n.x)} · y ${Math.round(n.y)} · ${Math.round(n.width)}×${Math.round(n.height)}</div></div>`;
  if(n.data&&Object.keys(n.data).length){
    h+=`<div class="field"><span class="k">属性</span><div class="v">`;
    for(const[k,v]of Object.entries(n.data)) h+=`<div style="font-size:11.5px;margin-bottom:2px"><b>${esc(k)}</b>: ${esc(JSON.stringify(v))}</div>`;
    h+='</div></div>';
  }
  const adj=adjMap();
  h+='<div class="field"><span class="k">上下游</span><div class="rels">';
  for(const e of adj[n.id].in){
    const s=nodeById(e.from);
    if(s) h+=`<div class="rel" onclick="selectNode('${s.id}')"><span class="dir">↑</span><span class="n">${esc(s.label||s.id)}</span>${e.label?`<span style="color:var(--el);font-size:11px">${esc(e.label)}</span>`:''}</div>`;
  }
  for(const e of adj[n.id].out){
    const s=nodeById(e.to);
    if(s) h+=`<div class="rel" onclick="selectNode('${s.id}')"><span class="dir">↓</span><span class="n">${esc(s.label||s.id)}</span>${e.label?`<span style="color:var(--el);font-size:11px">${esc(e.label)}</span>`:''}</div>`;
  }
  h+='</div></div>';
  $('drawerBody').innerHTML=h;
  $('drawer').classList.add('open');
}
function closeDrawer(){ $('drawer').classList.remove('open'); }

/* ─── 追踪 ─── */
function applyTrace(){
  const n=STATE.traceNode?nodeById(STATE.traceNode):null;
  if(!n){ toast('请先选择一个节点'); return; }
  const set=reachSet(n.id, STATE.traceDir==='up'?'up':'down');
  $('modeInfo').textContent=`追踪 ${STATE.traceDir==='up'?'上游':'下游'} · ${n.label||n.id} → ${set.size} 个节点`;
  STATE.sel=n.id; openDrawer(n.id);
  render();
}
function traceUp(){ STATE.traceDir='up'; applyTrace(); }
function traceDown(){ STATE.traceDir='down'; applyTrace(); }

/* ─── 对比 ─── */
function comparePick(id){
  if(!STATE.compareA){ STATE.compareA=id; STATE.compareB=null; render(); toast('已选 A，再点一个节点完成对比'); return; }
  if(STATE.compareA===id){ STATE.compareA=null; $('comparePanel').classList.remove('open'); render(); return; }
  STATE.compareB=id; doCompare(); render();
}
function doCompare(){
  const a=nodeById(STATE.compareA), b=nodeById(STATE.compareB);
  if(!a||!b) return;
  $('compareGrid').innerHTML=
    `<div class="cell"><div class="t">${esc(a.label||a.id)}</div><div class="r">${esc(a.id)} · ${semanticRole(a)}</div></div>`+
    `<div style="text-align:center;color:var(--text2);font-size:16px">⇄</div>`+
    `<div class="cell"><div class="t">${esc(b.label||b.id)}</div><div class="r">${esc(b.id)} · ${semanticRole(b)}</div></div>`;
  const diffs=[], same=[];
  const pairs=[['类型',a.type,b.type],['标签',a.label,b.label],['泳道',laneOf(a.id),laneOf(b.id)],['宽',a.width,b.width],['高',a.height,b.height]];
  for(const[k,av,bv]of pairs){
    const avs=av==null?'':String(av), bvs=bv==null?'':String(bv);
    if(avs!==bvs) diffs.push(`<div class="diff"><span class="k">${k}</span><span class="a">${esc(avs)}</span><span class="b">${esc(bvs)}</span></div>`);
    else same.push(k);
  }
  const ad=JSON.stringify(a.data||{}), bd=JSON.stringify(b.data||{});
  if(ad!==bd) diffs.push(`<div class="diff"><span class="k">属性</span><span class="a">${esc(ad)}</span><span class="b">${esc(bd)}</span></div>`);
  else same.push('属性');
  let dh=diffs.length?`<div class="diffs">${diffs.join('')}</div>`:'';
  if(same.length) dh+=`<div class="same">相同维度：${same.join(' · ')}</div>`;
  $('compareDiffs').innerHTML=dh;
  $('comparePanel').classList.add('open');
}

/* ─── 路径 ─── */
function pathPick(id){
  if(!STATE.pickFrom){ STATE.pickFrom=id; STATE.pickTo=null; render(); toast('已选起点，再点一个终点'); return; }
  if(STATE.pickFrom===id){ STATE.pickFrom=null; render(); toast('已取消'); return; }
  STATE.pickTo=id; doPath(); render();
}
function doPath(){
  const a=STATE.pickFrom, b=STATE.pickTo;
  if(!a||!b) return;
  const sp=shortestPath(a,b);
  $('pathList').innerHTML='';
  if(!sp){ $('pathMeta').textContent='无法到达：两节点间无通路'; $('pathPanel').classList.add('open'); return; }
  const spaths=allSimplePaths(a,b,10);
  $('pathMeta').textContent=`最短 ${sp.nodes.length} 步 · 共 ${spaths.length} 条简单路径（前 6 条）`;
  const shown=spaths.slice(0,6);
  shown.forEach(p=>{
    const div=document.createElement('div'); div.className='path';
    div.innerHTML=p.nodes.map((nid,j)=>{
      const n=nodeById(nid);
      const c=TYPE_COLOR[n.type]||'var(--text)';
      return (j>0?'<span class="sep">→</span>':'')+`<span class="n" style="color:${c}">${esc(n.label||nid)}</span>`;
    }).join('');
    div.addEventListener('click',()=>{
      const ids=new Set(p.nodes);
      document.querySelectorAll('.node-g').forEach(el=>{
        el.style.opacity=ids.has(el.dataset.nid)?1:0.12;
      });
      document.querySelectorAll('.edge-path').forEach(el=>{
        el.style.opacity=p.edges.some(e=>el.dataset.eid===e.id)?1:0.12;
      });
    });
    $('pathList').appendChild(div);
  });
  // 高亮最短路径
  const edgeSet=new Set(sp.edges.map(e=>e.id));
  document.querySelectorAll('.edge-path').forEach(el=>{
    if(edgeSet.has(el.dataset.eid)) el.classList.add('hl');
  });
  $('pathPanel').classList.add('open');
}

/* ─── 故事 ─── */
function startStory(){
  if(!STATE.doc) return;
  const order=topoOrder();
  STATE.story={ order, idx:0 };
  $('storyBar').classList.add('open');
  STATE.mode='story';
  document.querySelectorAll('.mode-btn').forEach(b=>b.classList.toggle('active',b.dataset.mode==='story'));
  storyShow(0);
}
function storyShow(i){
  if(!STATE.story) return;
  const {order}=STATE.story;
  STATE.story.idx=Math.max(0,Math.min(i,order.length-1));
  const id=order[STATE.story.idx]; const n=nodeById(id);
  document.querySelectorAll('.node-g.story,.edge-path.story').forEach(el=>el.classList.remove('story'));
  const ng=document.querySelector(`.node-g[data-nid="${esc(id)}"]`);
  if(ng) ng.classList.add('story');
  if(n){
    const adj=adjMap();
    for(const e of adj[n.id].out){
      const el=document.querySelector(`[data-eid="${esc(e.id)}"]`);
      if(el) el.classList.add('story');
    }
    const B=computeBounds(); centerOn(n.x+n.width/2-(B.minX-70), n.y+n.height/2-(B.minY-70));
    $('storyStep').textContent=`${STATE.story.idx+1}/${order.length} · ${laneOf(id)?laneOf(id)+' · ':''}${n.label||id}`;
    $('storyProgress').style.width=`${((STATE.story.idx+1)/order.length)*100}%`;
    openDrawer(id);
  }
  $('storyPrev').disabled=STATE.story.idx===0;
  $('storyNext').disabled=STATE.story.idx>=order.length-1;
  $('storyPlay').textContent='▶';
}
function storyPlayToggle(){
  if(!STATE.story) return;
  STATE.storyPlayMode=!STATE.storyPlayMode;
  $('storyPlay').textContent=STATE.storyPlayMode?'⏸':'▶';
  if(STATE.storyPlayMode){
    if(STATE.story.idx>=STATE.story.order.length-1) storyShow(0);
    storyTick();
  } else { clearInterval(STATE.storyTimer); STATE.storyTimer=null; }
}
function storyTick(){
  if(STATE.storyTimer) clearInterval(STATE.storyTimer);
  STATE.storyTimer=setInterval(()=>{
    if(!STATE.storyPlayMode) return;
    if(STATE.story.idx>=STATE.story.order.length-1){ storyPlayToggle(); return; }
    storyShow(STATE.story.idx+1);
  },1500);
}
function stopStory(){
  if(STATE.storyTimer){ clearInterval(STATE.storyTimer); STATE.storyTimer=null; }
  STATE.storyPlayMode=false; STATE.story=null;
  $('storyBar').classList.remove('open');
  document.querySelectorAll('.node-g.story,.edge-path.story').forEach(el=>el.classList.remove('story'));
}
