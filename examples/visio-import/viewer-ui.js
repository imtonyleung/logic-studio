/* Logic Studio 查看器 · UI：侧栏/搜索/模式/主题/导出/快捷键/初始化 */
'use strict';

/* ─── 侧栏 ─── */
let sideTab='lanes';
function buildSidebar(){
  if(!STATE.doc) return;
  const pg=STATE.doc.pages[0];
  const list=$('sideList'); list.innerHTML='';
  if(sideTab==='lanes'){
    $('sideTitle').textContent='泳道 · 显隐';
    (pg.groups||[]).forEach(g=>{
      const div=document.createElement('div'); div.className='side-item'; div.dataset.gid=g.id;
      const on=STATE.laneVisible[g.id]!==false;
      div.innerHTML=`<span class="chk ${on?'on':'on'}" data-chk></span><span>${esc(g.name)}</span><span class="cnt">${g.nodes.length}</span>`;
      div.addEventListener('click',()=>{
        if(STATE.laneVisible[g.id]===false){
          STATE.laneVisible[g.id]=true; delete STATE.hidden[g.id];
          div.querySelector('[data-chk]').classList.add('on');
        } else {
          STATE.laneVisible[g.id]=false; STATE.hidden[g.id]=true;
          div.querySelector('[data-chk]').classList.remove('on');
        }
        render();
      });
      list.appendChild(div);
    });
  } else {
    $('sideTitle').textContent='节点 · 按语义角色';
    const byType={};
    pg.nodes.forEach(n=>{ if(n.type==='lane') return; (byType[n.type]=byType[n.type]||[]).push(n); });
    Object.keys(byType).sort().forEach(type=>{
      byType[type].forEach(n=>{
        const div=document.createElement('div'); div.className='side-item'; div.dataset.nid=n.id;
        const lane=laneOf(n.id);
        div.innerHTML=`<span class="chk on"></span><span class="type" style="color:${TYPE_COLOR[type]||'#475569'}">${esc(type)}</span><span class="t">${esc(n.label||n.id)}</span>${lane?`<span class="cnt">${esc(lane)}</span>`:''}`;
        div.addEventListener('click',()=>{ selectNode(n.id); });
        list.appendChild(div);
      });
    });
  }
}
function switchSideTab(tab){
  sideTab=tab;
  document.querySelectorAll('.sidebar .tab').forEach(el=>el.classList.toggle('active',el.dataset.tab===tab));
  buildSidebar();
}

/* ─── 搜索 ─── */
function search(query){
  const box=$('searchResults');
  if(!query.trim()){ box.classList.remove('show'); box.innerHTML=''; return; }
  const q=query.trim().toLowerCase();
  const pg=STATE.doc.pages[0];
  const pool=[];
  pg.nodes.forEach(n=>{
    const hay=[n.label||'',n.id||'',n.type||'',laneOf(n.id)||'',semanticRole(n)].join(' ').toLowerCase();
    if(hay.includes(q)){
      const idx=String(n.label||n.id).toLowerCase().indexOf(q);
      const label=idx>=0
        ? esc(String(n.label||n.id)).replace(new RegExp('('+q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig'),'<b>$1</b>')
        : esc(n.label||n.id);
      pool.push({id:n.id,label,n});
    }
  });
  const adj=adjMap();
  const relevance=n=>{
    let s=0;
    if((n.label||'').toLowerCase().includes(q)) s+=3;
    if(n.type.toLowerCase().includes(q)) s+=2;
    if(laneOf(n.id)&&laneOf(n.id).toLowerCase().includes(q)) s+=1;
    s+=(adj[n.id].in.length+adj[n.id].out.length)/20;
    return s;
  };
  pool.sort((a,b)=>relevance(b.n)-relevance(a.n));
  if(!pool.length){ box.innerHTML=`<div class="sr-item"><span class="t" style="color:var(--text2)">无匹配「${esc(query)}」</span></div>`; box.classList.add('show'); return; }
  box.innerHTML=pool.slice(0,8).map((p,i)=>
    `<div class="sr-item ${i===0?'active':''}" data-nid="${esc(p.id)}"><span class="t">${p.label}</span><span class="l">${esc(p.n.type)}</span></div>`
  ).join('');
  box.classList.add('show');
  box.querySelectorAll('.sr-item').forEach(el=>{
    el.addEventListener('click',()=>{
      const id=el.dataset.nid;
      box.classList.remove('show');
      $('searchInput').blur();
      STATE.focus=id; STATE.sel=id;
      focusNode(id); openDrawer(id);
      render();
    });
    el.addEventListener('mouseenter',()=>{ box.querySelectorAll('.sr-item').forEach(x=>x.classList.remove('active')); el.classList.add('active'); });
  });
}

/* ─── 模式切换 ─── */
function setMode(m){
  // 退出旧模式的残留
  if(STATE.mode==='compare'){ STATE.compareA=STATE.compareB=null; $('comparePanel').classList.remove('open'); }
  if(STATE.mode==='path'){ STATE.pickFrom=STATE.pickTo=null; $('pathPanel').classList.remove('open'); document.querySelectorAll('.edge-path.hl').forEach(el=>el.classList.remove('hl')); document.querySelectorAll('.node-g,.edge-path').forEach(el=>{el.style.opacity='';}); }
  if(STATE.mode==='story') stopStory();
  if(m==='story'){ startStory(); return; }
  if(m==='trace'){ $('modeInfo').textContent='追踪模式：点击节点查看上下游'; }
  if(m==='path'){
    $('pathPanel').classList.add('open');
    $('pathMeta').textContent='路径模式：点击两个节点（起点→终点），或从下拉选择';
    STATE.pickFrom=null; STATE.pickTo=null;
    fillPathSelects();
  }
  if(m==='compare'){ STATE.compareA=STATE.compareB=null; $('comparePanel').classList.remove('open'); $('modeInfo').textContent='对比模式：依次点击两个节点'; }
  if(m==='browse'){ $('modeInfo').textContent='浏览模式'; }
  STATE.mode=m;
  document.querySelectorAll('.mode-btn').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));
  closeDrawer();
  render();
}

/* ─── 主题 / 预设 ─── */
function setTheme(t){
  STATE.theme=t; document.body.dataset.theme=t;
}
function setPreset(p){
  STATE.preset=p; document.body.dataset.preset=p;
}

/* ─── 导出 ─── */
function serializeSvg(){
  const svg=$('svg-root').cloneNode(true);
  // 将 CSS 变量内联化
  const cs=getComputedStyle(document.body);
  const vars=['--nf','--ns','--nt','--es','--el','--lane-fill','--lane-stroke','--lane-text','--border','--panel2','--danger','--ok','--warn'];
  const styleMap={}; vars.forEach(v=>styleMap[v]=cs.getPropertyValue(v).trim());
  // 处理 fill/stroke 中的 var()
  const vstyle=document.createElementNS(NS,'style');
  vstyle.textContent=`.edge-path{fill:none}.node-g{cursor:pointer}.node-label{font-family:Inter,sans-serif}.lane-band rect{fill:${styleMap['--lane-fill']};stroke:${styleMap['--lane-stroke']}}.edge-path{stroke:${styleMap['--es']}}.edge-label{fill:${styleMap['--el']};font-family:Inter,sans-serif}.lane-tag{fill:${styleMap['--lane-text']};font-family:Inter,sans-serif}.node-label{fill:${styleMap['--nt']}}`;
  svg.insertBefore(vstyle, svg.firstChild);
  // var() 直接替换
  svg.querySelectorAll('*').forEach(el=>{
    ['fill','stroke'].forEach(a=>{
      const v=el.getAttribute(a);
      if(v&&v.startsWith('var(')){
        const key=v.slice(4,-1);
        el.setAttribute(a,styleMap[key]||v);
      }
    });
  });
  // 去除 marker 中的 var
  svg.querySelectorAll('marker path').forEach(p=>{
    if(p.getAttribute('fill')==='var(--es)') p.setAttribute('fill',styleMap['--es']);
  });
  svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
  return svg;
}
function exportSvg(){
  const svg=serializeSvg();
  const blob=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=(STATE.file||'diagram').replace(/\.lsd$/,'')+'.svg';
  a.click(); URL.revokeObjectURL(a.href);
  toast('SVG 已导出');
}
function exportPng(){
  const svg=serializeSvg();
  const w=Number(svg.getAttribute('width')), h=Number(svg.getAttribute('height'));
  const xml=new XMLSerializer().serializeToString(svg);
  const img=new Image();
  const url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}));
  img.onload=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=getComputedStyle(document.body).getPropertyValue('--panel');
    ctx.fillRect(0,0,w,h);
    ctx.drawImage(img,0,0,w,h);
    const a=document.createElement('a');
    a.href=canvas.toDataURL('image/png');
    a.download=(STATE.file||'diagram').replace(/\.lsd$/,'')+'.png';
    a.click();
    URL.revokeObjectURL(url);
    toast('PNG 已导出');
  };
  img.src=url;
}
function exportCard(){
  const svg=serializeSvg();
  const W=1200,H=630;
  const xml=new XMLSerializer().serializeToString(svg);
  const img=new Image();
  const url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}));
  img.onload=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=W; canvas.height=H;
    const ctx=canvas.getContext('2d');
    const grad=ctx.createLinearGradient(0,0,W,H);
    grad.addColorStop(0,'#1e3a8a'); grad.addColorStop(1,'#312e81');
    ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
    // 标题
    const pg=STATE.doc.pages[0];
    ctx.fillStyle='#fff'; ctx.font='700 34px Inter, "PingFang SC", sans-serif';
    ctx.textAlign='left';
    ctx.fillText(pg.title||'Logic Studio 流程图', 70, 90);
    ctx.font='400 18px Inter, sans-serif'; ctx.fillStyle='rgba(255,255,255,.7)';
    ctx.fillText('Logic Studio · 交互式流程查看器', 70, 125);
    // 缩略图
    const iw=svg.width.baseVal.value, ih=svg.height.baseVal.value;
    const scale=Math.min(760/iw, 400/ih);
    const dw=iw*scale, dh=ih*scale;
    ctx.fillStyle='#ffffff';
    ctx.save(); ctx.shadowColor='rgba(0,0,0,.4)'; ctx.shadowBlur=30; ctx.shadowOffsetY=8;
    ctx.beginPath(); ctx.roundRect(70, 170, dw, dh, 16); ctx.fill();
    ctx.restore();
    ctx.drawImage(img, 70, 170, dw, dh);
    ctx.strokeStyle='rgba(255,255,255,.3)'; ctx.lineWidth=1;
    ctx.strokeRect(70,170,dw,dh);
    const a=document.createElement('a');
    a.href=canvas.toDataURL('image/png');
    a.download=(STATE.file||'diagram').replace(/\.lsd$/,'')+'-card.png';
    a.click();
    URL.revokeObjectURL(url);
    toast('分享卡片已导出');
  };
  img.src=url;
}

/* ─── 快捷键 ─── */
function onKey(e){
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){ e.preventDefault(); $('searchInput').focus(); return; }
  if(e.key==='/'){ e.preventDefault(); $('searchInput').focus(); return; }
  if(e.key==='Escape'){
    if($('help').classList.contains('open')){ $('help').classList.remove('open'); return; }
    if($('searchResults').classList.contains('show')){ $('searchResults').classList.remove('show'); return; }
    if($('exportMenu').classList.contains('open')){ $('exportMenu').classList.remove('open'); return; }
    clearSel(); return;
  }
  if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT') return;
  switch(e.key){
    case '1': setMode('browse'); break;
    case '2': setMode('trace'); break;
    case '3': setMode('path'); break;
    case '4': setMode('compare'); break;
    case '5': startStory(); break;
    case 't': case 'T': setTheme(STATE.theme==='light'?'dark':'light'); break;
    case '+': case '=': zoomBy(1.2); break;
    case '-': zoomBy(1/1.2); break;
    case '0': fit(); break;
  }
}

/* ─── 平移缩放交互 ─── */
let panning=null;
function initPanZoom(){
  const vp=$('viewport');
  vp.addEventListener('mousedown',e=>{
    if(e.button!==0) return;
    if(e.target.closest('.node-g,.edge-path,.lane-band')) return;
    panning={x:e.clientX-STATE.pan.x,y:e.clientY-STATE.pan.y};
    vp.style.cursor='grabbing';
  });
  window.addEventListener('mousemove',e=>{
    if(!panning) return;
    STATE.pan.x=e.clientX-panning.x; STATE.pan.y=e.clientY-panning.y;
    applyTransform();
  });
  window.addEventListener('mouseup',()=>{ panning=null; vp.style.cursor=''; });
  vp.addEventListener('wheel',e=>{
    e.preventDefault();
    const rect=vp.getBoundingClientRect();
    const px=e.clientX-rect.left, py=e.clientY-rect.top;
    const f=e.deltaY<0?1.15:1/1.15;
    const nz=Math.max(0.05,Math.min(4,STATE.zoom*f));
    STATE.pan.x=px-(px-STATE.p.x)*(nz/STATE.zoom);
    STATE.pan.y=py-(py-STATE.pan.y)*(nz/STATE.zoom);
    STATE.zoom=nz; applyTransform();
  },{passive:false});
}

/* ─── 路径下拉填充 ─── */
function fillPathSelects(){
  if(!STATE.doc) return;
  const pg=STATE.doc.pages[0];
  ['pathFrom','pathTo'].forEach(id=>{
    const sel=$('path'+id.slice(4));
    if(!sel) return;
    sel.innerHTML=pg.nodes.filter(n=>n.type!=='lane').map(n=>`<option value="${esc(n.id)}">${esc(n.label||n.id)}</option>`).join('');
  });
}

/* ─── 事件绑定 ─── */
function bindUI(){
  const sel=$('fileSel');
  FILES.forEach(f=>{ const o=document.createElement('option'); o.value=f; o.textContent=f; sel.appendChild(o); });
  sel.addEventListener('change',()=>loadFile(sel.value));

  $('searchInput').addEventListener('input',e=>search(e.target.value));
  $('searchInput').addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      const items=$('searchResults').querySelectorAll('.sr-item');
      let idx=[...items].findIndex(x=>x.classList.contains('active'));
      idx=e.key==='ArrowDown'?Math.min(idx+1,items.length-1):Math.max(idx-1,0);
      items.forEach((x,i)=>x.classList.toggle('active',i===idx));
      if(items[idx]) items[idx].scrollIntoView({block:'nearest'});
    }
    if(e.key==='Enter'){
      const act=$('searchResults').querySelector('.sr-item.active');
      if(act) act.click();
    }
  });

  $('modeGroup').addEventListener('click',e=>{ const b=e.target.closest('.mode-btn'); if(b) setMode(b.dataset.mode); });
  $('presetSel').addEventListener('change',e=>setPreset(e.target.value));
  $('themeBtn').addEventListener('click',()=>setTheme(STATE.theme==='light'?'dark':'light'));
  $('helpBtn').addEventListener('click',()=>$('help').classList.add('open'));
  $('helpClose').addEventListener('click',()=>$('help').classList.remove('open'));
  $('help').addEventListener('click',e=>{ if(e.target===$('help')) $('help').classList.remove('open'); });

  $('exportBtn').addEventListener('click',e=>{ e.stopPropagation(); $('exportMenu').classList.toggle('open'); });
  document.addEventListener('click',e=>{ if(!e.target.closest('.menu-wrap')) $('exportMenu').classList.remove('open'); });
  $('exportMenu').addEventListener('click',e=>{
    const mi=e.target.closest('.mi'); if(!mi) return;
    $('exportMenu').classList.remove('open');
    switch(mi.dataset.act){
      case 'svg': exportSvg(); break;
      case 'png': exportPng(); break;
      case 'card': exportCard(); break;
      case 'print': window.print(); break;
    }
  });

  document.querySelectorAll('.sidebar .tab').forEach(t=>t.addEventListener('click',()=>switchSideTab(t.dataset.tab)));
  $('drawerClose').addEventListener('click',closeDrawer);
  $('comparePanel').addEventListener('click',e=>{ if(e.target.id==='comparePanel'){ $('comparePanel').classList.remove('open'); STATE.compareA=STATE.compareB=null; render(); } });
  $('pathClose').addEventListener('click',()=>{ $('pathPanel').classList.remove('open'); STATE.pickFrom=STATE.pickTo=null; render(); });
  $('pathGo').addEventListener('click',()=>{
    STATE.pickFrom=$('pathFrom').value; STATE.pickTo=$('pathTo').value;
    doPath(); render();
  });
  $('storyClose').addEventListener('click',()=>{ stopStory(); setMode('browse'); });
  $('storyPrev').addEventListener('click',()=>storyShow(STATE.story.idx-1));
  $('storyNext').addEventListener('click',()=>storyShow(STATE.story.idx+1));
  $('storyPlay').addEventListener('click',storyPlayToggle);

  document.addEventListener('keydown',onKey);
  initPanZoom();
  window.addEventListener('resize',()=>{ applyTransform(); });
}

/* ─── 初始化 ─── */
window.addEventListener('load',()=>{
  bindUI();
  const hash=location.hash.replace(/^#/,'');
  const initFile = hash && FILES.includes(decodeURIComponent(hash)) ? decodeURIComponent(hash) : FILES[0];
  $('fileSel').value=initFile;
  loadFile(initFile);
});
