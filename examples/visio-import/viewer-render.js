/* Logic Studio 查看器 · 渲染引擎 */
'use strict';

function shapePath(type,x,y,w,h){
  switch(type){
    case 'diamond': return `M ${x+w/2} ${y} L ${x+w} ${y+h/2} L ${x+w/2} ${y+h} L ${x} ${y+h/2} Z`;
    case 'parallelogram': { const s=Math.min(w*.18,h*.6); return `M ${x+s} ${y} L ${x+w} ${y} L ${x+w-s} ${y+h} L ${x} ${y+h} Z`; }
    case 'roundrect': return `M ${x+10} ${y} H ${x+w-10} Q ${x+w} ${y} ${x+w} ${y+10} V ${y+h-10} Q ${x+w} ${y+h} ${x+w-10} ${y+h} H ${x+10} Q ${x} ${y+h} ${x} ${y+h-10} V ${y+10} Q ${x} ${y} ${x+10} ${y} Z`;
    default: return `M ${x} ${y} H ${x+w} V ${y+h} H ${x} Z`;
  }
}

/* 模式相关高亮判定 */
function nodeDimmed(id){
  if(STATE.mode==='trace' && STATE.traceNode){
    const set=reachSet(STATE.traceNode, STATE.traceDir==='up'?'up':'down');
    return !set.has(id);
  }
  return false;
}
function edgeDimmed(e){
  if(STATE.mode==='trace' && STATE.traceNode){
    const set=reachSet(STATE.traceNode, STATE.traceDir==='up'?'up':'down');
    return !(set.has(e.from)&&set.has(e.to));
  }
  return false;
}

function render(){
  const svg=$('svg-root'); svg.innerHTML='';
  if(!STATE.doc) return;
  const pg=STATE.doc.pages[0];
  const B=computeBounds(); const pad=70;
  const W=B.w+pad*2, H=B.h+pad*2;
  STATE.canvasW=W; STATE.canvasH=H;
  svg.setAttribute('width',W); svg.setAttribute('height',H);
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const ox=B.minX-pad, oy=B.minY-pad;

  /* 泳道背景带 */
  (pg.groups||[]).forEach(g=>{
    if(STATE.laneVisible[g.id]===false) return;
    const ns=g.nodes.map(id=>nodeById(id)).filter(Boolean);
    if(!ns.length) return;
    let x0=Math.min(...ns.map(n=>n.x)), y0=Math.min(...ns.map(n=>n.y));
    let x1=Math.max(...ns.map(n=>n.x+n.width)), y1=Math.max(...ns.map(n=>n.y+n.height));
    const lane=document.createElementNS(NS,'g'); lane.classList.add('lane-band');
    if(STATE.hidden[g.id]) lane.classList.add('hidden');
    const rect=document.createElementNS(NS,'rect');
    rect.setAttribute('x',x0-ox); rect.setAttribute('y',y0-oy);
    rect.setAttribute('width',x1-x0); rect.setAttribute('height',y1-y0);
    rect.setAttribute('rx',8); rect.setAttribute('fill','var(--lane-fill)');
    rect.setAttribute('stroke','var(--lane-stroke)'); rect.setAttribute('stroke-width',1);
    lane.appendChild(rect);
    const t=document.createElementNS(NS,'text');
    t.setAttribute('x',x0-ox+12); t.setAttribute('y',y0-oy+18);
    t.setAttribute('class','lane-tag'); t.setAttribute('font-size',12); t.setAttribute('font-weight',600);
    t.setAttribute('fill','var(--lane-text)'); t.textContent=g.name;
    lane.appendChild(t); svg.appendChild(lane);
  });

  /* 边 */
  (pg.edges||[]).forEach(e=>{
    const fn=nodeById(e.from), tn=nodeById(e.to);
    if(!fn||!tn) return;
    if(STATE.hidden[laneOfId(fn)] || STATE.hidden[laneOfId(tn)]) return;
    const dim=edgeDimmed(e);
    const g=document.createElementNS(NS,'g'); g.dataset.eid=e.id;
    const path=document.createElementNS(NS,'path'); path.classList.add('edge-path');

    const mkMarker=()=>{
      const mid='arr_'+esc(e.id).replace(/[^a-zA-Z0-9_-]/g,'_');
      const m=document.createElementNS(NS,'marker');
      m.id=mid; m.setAttribute('markerWidth',9); m.setAttribute('markerHeight',7);
      m.setAttribute('refX',8); m.setAttribute('refY',3.5); m.setAttribute('orient','auto');
      const mp=document.createElementNS(NS,'path'); mp.setAttribute('d','M0,0 L9,3.5 L0,7 Z'); mp.setAttribute('fill','var(--es)');
      m.appendChild(mp); svg.appendChild(m);
      path.setAttribute('marker-end','url(#'+mid+')');
    };

    let d;
    if(e.points&&e.points.length>=2){
      d=`M ${e.points[0].x-ox} ${e.points[0].y-oy}`;
      for(let i=1;i<e.points.length;i++) d+=` L ${e.points[i].x-ox} ${e.points[i].y-oy}`;
      mkMarker();
    } else {
      const fx=fn.x+fn.width/2-ox, fy=fn.y+fn.height/2-oy;
      const tx=tn.x+tn.width/2-ox, ty=tn.y+tn.height/2-oy;
      const ang=Math.atan2(ty-fy,tx-fx);
      d=`M ${fx} ${fy} L ${tx-Math.cos(ang)*6} ${ty-Math.sin(ang)*6}`;
      mkMarker();
    }
    path.setAttribute('d',d);
    path.setAttribute('stroke', e.style&&e.style.strokeColor?e.style.strokeColor:'var(--es)');
    path.setAttribute('stroke-width',dim?1:1.5);
    path.setAttribute('opacity',dim?0.1:1);
    path.addEventListener('click',ev=>{ ev.stopPropagation(); if(e.label) toast('连线 · '+e.label); });
    g.appendChild(path);

    if(e.label){
      let mx,my;
      if(e.points&&e.points.length>=2){
        const i=Math.floor((e.points.length-1)/2);
        const a=e.points[i], b=e.points[i+1];
        mx=(a.x+b.x)/2-ox; my=(a.y+b.y)/2-oy;
      } else { mx=(fn.x+fn.width/2+tn.x+tn.width/2)/2-ox; my=(fn.y+fn.height/2+tn.y+tn.height/2)/2-oy; }
      const t=document.createElementNS(NS,'text');
      t.setAttribute('x',mx); t.setAttribute('y',my-5);
      t.setAttribute('class','edge-label'); t.setAttribute('text-anchor','middle');
      t.setAttribute('fill','var(--el)'); t.setAttribute('font-weight',600);
      t.setAttribute('opacity',dim?0.2:1);
      t.textContent=e.label;
      g.appendChild(t);
    }
    svg.appendChild(g);
  });

  /* 节点 */
  pg.nodes.forEach(n=>{
    if(STATE.hidden[laneOfId(n.id)]) return;
    const dim=nodeDimmed(n.id);
    const x=n.x-ox, y=n.y-oy, w=n.width, h=n.height;
    const g=document.createElementNS(NS,'g'); g.classList.add('node-g'); g.dataset.nid=n.id;
    if(STATE.sel===n.id) g.classList.add('selected');
    if(STATE.focus===n.id) g.classList.add('focused');
    const color=TYPE_COLOR[n.type]||'#475569';

    if(n.type==='lane'){
      const rect=document.createElementNS(NS,'rect');
      rect.setAttribute('x',x); rect.setAttribute('y',y); rect.setAttribute('width',w); rect.setAttribute('height',h);
      rect.setAttribute('rx',6); rect.classList.add('shape');
      rect.setAttribute('fill','var(--panel2)'); rect.setAttribute('stroke','var(--border)');
      g.appendChild(rect);
    } else {
      const shape=document.createElementNS(NS,'path');
      shape.setAttribute('d',shapePath(TYPE_SHAPE[n.type]||'rect',x,y,w,h));
      shape.classList.add('shape');
      const fill=(n.type==='decision')?'#fef9c3':'var(--nf)';
      shape.setAttribute('fill',fill); shape.setAttribute('stroke',color); shape.setAttribute('stroke-width',1.6);
      if(STATE.mode==='trace') shape.setAttribute('opacity',dim?0.12:1);
      g.appendChild(shape);
    }

    if(n.type==='note'){
      const t=document.createElementNS(NS,'text');
      t.setAttribute('x',x+8); t.setAttribute('y',y+h/2);
      t.setAttribute('class','node-label'); t.setAttribute('font-size',11);
      t.setAttribute('font-style','italic'); t.setAttribute('fill','var(--text2)');
      t.setAttribute('dominant-baseline','middle'); t.textContent=n.label||'';
      g.appendChild(t);
    } else {
      const fs=n.style&&n.style.fontSize?n.style.fontSize:13;
      const lines=String(n.label||'').split('\n').filter(Boolean);
      const t=document.createElementNS(NS,'text');
      t.setAttribute('x',x+w/2); t.setAttribute('y',y+h/2);
      t.setAttribute('class','node-label'); t.setAttribute('text-anchor','middle');
      t.setAttribute('dominant-baseline','middle'); t.setAttribute('font-size',fs);
      t.setAttribute('fill','var(--nt)');
      if(n.type==='terminator') t.setAttribute('font-weight',600);
      if(lines.length>1){
        lines.forEach((ln,i)=>{
          const tsp=document.createElementNS(NS,'tspan');
          tsp.setAttribute('x',x+w/2); tsp.setAttribute('dy',i===0?0:fs+2); tsp.textContent=ln;
          t.appendChild(tsp);
        });
      } else t.textContent=n.label||'';
      g.appendChild(t);
    }

    g.addEventListener('click',ev=>{ ev.stopPropagation(); selectNode(n.id); });
    g.addEventListener('dblclick',ev=>{ ev.stopPropagation(); focusNode(n.id); });
    svg.appendChild(g);
  });
}
