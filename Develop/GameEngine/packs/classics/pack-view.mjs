const additions={
 bus:['巴士停车场','排队接客','#93e1c7','按队首颜色发车，每车坐两人。别堵满三个车位。'],
 yarn:['毛线绕绕','轨道收线','#ffd2e4','点击线团收取外层同色针脚。优先用线架余线。'],
 blocks:['方块拼消','满行满列','#aed5ff','拖动积木或先选再点棋盘，填满整行或整列即可消除。'],
 gates:['彩块出逃','同色出口','#ffdf92','沿直线拖动到同色门，或选中方块后点亮格。']
}
const swatches=['#fc6470','#25bfa1','#ffbb33','#8292ff','#51c4ff']
const marks=['●','▲','◆','✦','■']
function vehicle(c){
 return `<svg viewBox="0 0 100 50" style="color:${swatches[c]}" aria-hidden="true">
 <g fill="#223752"><rect x="12" width="16" height="50" rx="4"/><rect x="73" width="16" height="50" rx="4"/></g>
 <rect x="2" y="3" width="96" height="44" rx="12" fill="currentColor" stroke="#21354d" stroke-width="3"/>
 <rect x="5" y="7" width="89" height="34" rx="10" fill="#fff" opacity=".22"/>
 <path d="M74 10Q94 6 92 18V32Q94 44 74 40Z M9 14h7v22H9Z" fill="#233952"/>
 <path d="M79 13h8l-10 12v-8M78 30l11-13v6L78 35" fill="#a9e5fc"/>
 <path d="M22 7H66M22 42H66" stroke="#2f4c61" stroke-width="4" stroke-dasharray="11 5"/>
 <path d="M27 25H60M48 14 61 25 48 36" stroke="#223752" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M94 13v3m0 17v3" stroke="#fff6b1" stroke-width="4" stroke-linecap="round"/></svg>`
}
function ball(c){
 return `<svg viewBox="0 0 60 60" aria-hidden="true">
 <circle cx="30" cy="30" r="27" fill="${c}" stroke="#29354a" stroke-width="3"/>
 <g fill="none" stroke-linecap="round" stroke-width="2.6">
 <path d="M5 31Q25 16 29 5M7 38Q30 23 36 6M11 44Q36 28 43 9M16 49Q46 30 50 15M51 20Q45 35 53 43M46 29Q42 37 47 48M40 35L41 53M22 46Q28 50 32 55M14 12L19 18M10 18L15 23" stroke="#172744" opacity=".34"/>
 <path d="M10 31Q28 19 33 6M13 38Q34 24 40 8M18 43Q42 26 45 12M9 23C10 15 18 9 24 8" stroke="white" opacity=".53"/>
 </g></svg>`
}
function posterPack(id){
 const chunk=(c,x,y)=>`<g transform="translate(${x} ${y})"><rect width="29" height="29" fill="${swatches[c]}" stroke="#254060" stroke-width="2.3" rx="6"/><path d="M4 23h21" stroke="#23344844" stroke-width="5"/><path d="M5 6h18" stroke="#fff9" stroke-width="3"/></g>`
 const art={
  bus:'<path d="M0 60H210" stroke="white" stroke-width="5" stroke-dasharray="14 8"/><g transform="translate(4 3) rotate(-8 50 25)">'+vehicle(2).replace('<svg ','<svg width="121" height="60" ')+'</g><g transform="translate(85 46) rotate(173 60 30)">'+vehicle(0).replace('<svg ','<svg width="122" height="61" ')+'</g>',
  yarn:'<path d="M190 80C152 140 37 73 156 21Q179 17 171 43" stroke="#d76490" stroke-width="6" fill="none"/>'+['#ac84ff','#ffae3b','#ff638c'].map((c,i)=>ball(c).replace('<svg ',`<svg width="84" height="84" x="${14+i*48}" y="${i===1?0:23}" `)).join(''),
  blocks:[[1,0,2],[1,1,2],[1,0,1],[1,0,0],[0,1,1],[0,2,1],[0,2,0],[2,3,0],[2,4,0],[2,3,1],[2,4,1],[3,2,2],[3,3,2],[3,4,2]].map(([c,x,y])=>chunk(c,x*31+28,10+y*31)).join(''),
  gates:'<rect x="11" y="7" width="188" height="96" rx="20" fill="#36516b"/><path d="M196 24v62" stroke="#ff6363" stroke-width="11" stroke-linecap="round"/>'+chunk(1,24,21)+chunk(1,24,51)+chunk(1,54,51)+chunk(2,54,21)+chunk(2,84,21)+chunk(0,100,59)+chunk(0,130,59)+'<path stroke="white" stroke-width="5" fill="none" d="M165 62l10 10-10 10"/>'
 }
 return `<svg class="illustration" viewBox="0 0 210 110" aria-hidden="true">${art[id]}</svg>`
}
function setStats(){
 if(s.id==='bus')return ['已接 '+s.score+' / '+s.goal+' 人','空位 '+(3-s.bays.length)+' / 3']
 if(s.loom)return ['收线 '+s.score+' / '+s.goal,'线架 '+s.loom.bench.filter(Boolean).length+' / 5']
 if(s.grid)return ['消行 '+s.score+' / '+s.goal,'已放 '+s.moves+' 块']
 return ['出逃 '+s.score+' / '+s.goal,'移动 '+s.moves+' 次']
}
const atCell=(n,i)=>`left:${100*(i%n)/n}%;top:${100*Math.floor(i/n)/n}%`
function padGrid(n){
 return '<div class="lattice" style="--n:'+n+'">'+series(n*n).map(()=>'<i></i>').join('')+'</div>'
}
function busView(){
 const n=s.n
 const vehicles=s.paths.map((p,i)=>{
  if(p.gone)return ''
  const [a,b]=p.cells,x=(a%n+b%n+1)/2,y=(Math.floor(a/n)+Math.floor(b/n)+1)/2
  const angle=p.d===1?0:p.d===-1?180:p.d===n?90:-90
  return `<button class="van ${lit[0]===i?'shine':''}" data-piece="${i}" style="left:${100*x/n}%;top:${100*y/n}%;width:${194/n}%;transform:translate(-50%,-50%) rotate(${angle}deg)" aria-label="发车 ${marks[p.c]}">${vehicle(p.c)}<b style="transform:rotate(${-angle}deg)">${marks[p.c]}</b></button>`
 }).join('')
 $('#board').innerHTML='<div class="lot">'+padGrid(n)+vehicles+'</div>'
 $('#tray').innerHTML='<div class="passengers"><span>队首 ›</span>'+s.queue.slice(0,8).map(c=>`<i style="--paint:${swatches[c]}">${marks[c]}</i>`).join('')+'</div><div class="bays">'+series(3).map(i=>{
  const p=s.bays[i]
  return p?`<div>${vehicle(p.c)}${marks[p.c]} ×${p.seats}</div>`:'<div>空车位</div>'
 }).join('')+'</div>'
}
function loomView(){
 const g=s.loom,n=g.n,w=442/n
 const stitches=g.cells.map((c,k)=>{
  if(!c)return ''
  const x=79+w*(k%n),y=79+w*Math.floor(k/n)
  return `<use href="#stitch" id="k${k}" x="${x}" y="${y}" width="${w}" height="${w}" fill="${c==='k'?'#9384a9':colors[c]}"/>`
 }).join('')
 $('#board').innerHTML=`<svg viewBox="0 0 600 600" class="loom"><defs>
 <symbol id="stitch" viewBox="0 0 20 20"><path d="M10 20Q-2 15 1 0Q10 2 10 12Q10 2 19 0Q22 15 10 20"/><path d="M3 4L8 12M17 4L12 12" stroke="white" stroke-width="3" stroke-linecap="round" opacity=".27"/></symbol>
 <pattern id="knit" width="${w}" height="${w}" patternUnits="userSpaceOnUse" x="79" y="79"><use href="#stitch" width="${w}" height="${w}" fill="#374360"/></pattern></defs>
 <rect x="33" y="33" width="534" height="534" rx="33" fill="none" stroke="#182c46" stroke-width="42"/>
 <rect x="33" y="33" width="534" height="534" rx="33" fill="none" stroke="#94abba" stroke-width="5" stroke-dasharray="12 14"/>
 <rect x="79" y="79" width="442" height="442" fill="url(#knit)"/>${stitches}
 <line id="thread" stroke-width="5" stroke-linecap="round"/></svg>`
 function spool(i){
  const b=spoolAt(g,i),next=g.lanes[i-5]?.[1]
  return b?`<button data-piece="${i}" class="spool ${lit[0]===i?'shine':''}" aria-label="线团 ${b.c} 剩余 ${b.ammo}">${ball(b.c==='k'?'#9384a9':colors[b.c])}<b>${b.ammo}</b>${next?'<i style="background:'+(next.c==='k'?'#9384a9':colors[next.c])+'"></i>':''}</button>`:'<div class="emptySpool"></div>'
 }
 $('#tray').innerHTML='<div class="spools">线架'+series(5).map(spool).join('')+'</div><div class="spools">待发'+series(4).map(i=>spool(i+5)).join('')+'</div>'
}
function gem(c,mark=false){
 return `<i class="gem" style="--paint:${swatches[c]}">${mark?marks[c]:''}</i>`
}
function pattern(piece){
 const w=1+Math.max(...piece.shape.map(pt=>pt[0])),h=1+Math.max(...piece.shape.map(pt=>pt[1]))
 return `<div class="pattern" style="--w:${w};--h:${h}">${piece.shape.map(([x,y])=>`<span style="left:${100*x/w}%;top:${100*y/h}%">${gem(piece.c)}</span>`).join('')}</div>`
}
function blockView(){
 $('#board').innerHTML='<div class="matrix">'+s.grid.map((c,k)=>`<button data-cell="${k}" aria-label="格子 ${k+1}">${c==null?'':gem(c)}</button>`).join('')+'</div>'
 $('#tray').innerHTML='<div class="rack">'+s.rack.map((p,i)=>p?`<button class="shape ${chosen===i?'selected':''}" data-piece="${i}" aria-label="积木 ${i+1}">${pattern(p)}</button>`:'<div></div>').join('')+'</div>'
 if(lit.length)preview(lit[0],lit[1])
}
function preview(i,k){
 document.querySelectorAll('.preview,.fuse').forEach(e=>e.classList.remove('preview','fuse'))
 const info=placement(s,i,k)
 if(!info)return stage.mark()
 for(const v of info.cells)$('[data-cell="'+v+'"]').classList.add('preview')
 for(const v of info.remove)$('[data-cell="'+v+'"]').classList.add('fuse')
 stage.mark()
}
function gateView(){
 const n=s.n
 const gates=series(4).map(c=>`<button data-door="${c}" class="door d${c}" style="--paint:${swatches[c]}" aria-label="出口 ${marks[c]}">${marks[c]} ${['↑','→','↓','←'][c]}</button>`).join('')
 const opts=new Map()
 if(chosen!=null){
  const p=s.pieces[chosen],start=footprint(n,p.shape,p.pos)
  for(const [dest,path] of slides(s,chosen)){
    const d=path[0]-p.pos
    for(const k of footprint(n,p.shape,dest)){
      if(!start.includes(k)&&!footprint(n,p.shape,dest).includes(k+d))opts.set(k,dest)
    }
  }
 }
 const pads=series(n*n).map(k=>`<button data-cell="${opts.get(k)??k}" data-position="${k}" class="pad ${s.walls.includes(k)?'wall':opts.has(k)?'open':''} ${lit[1]!=null&&lit[1]===opts.get(k)?'target':''}" aria-label="位置 ${k+1}"></button>`).join('')
 const pieces=s.pieces.map((p,i)=>p.gone?'':`<div class="poly ${chosen===i?'selected':''}" data-unit="${i}" style="${atCell(n,p.pos)}">${p.shape.map(([x,y],j)=>`<button aria-label="色块 ${i+1}" data-piece="${i}" style="left:${100*x}%;top:${100*y}%">${gem(p.c,!j)}</button>`).join('')}</div>`).join('')
 $('#board').innerHTML=`<div class="maze">${gates}${pads}${pieces}</div>`
}
function renderSet(){
 ;({blocks:blockView,bus:busView,yarn:loomView,gates:gateView})[s.id]()
}
function markMove(){
 const m=advise(s)
 if(!m){draw('当前没有直接通路，试试移开挡路的方块或撤销。');return}
 lit=m;chosen=s.grid||s.pieces?m[0]:null
 draw(s.grid?'把选中的积木放在高亮区域':s.pieces?'将选中的方块移到黄色格':'点击发光的'+(s.loom?'线团':'巴士'))
}
async function animateYarn(result){
 const reel=document.createElement('div'),line=$('#thread')
 reel.className='runner';reel.innerHTML=ball(result.c==='k'?'#9384a9':colors[result.c]);$('#board').append(reel)
 line.setAttribute('stroke',result.c==='k'?'#9384a9':colors[result.c])
 const start=performance.now(),w=442/s.loom.n
 let k=0,last=-1
 while(true){
  const t=Math.min(1,(performance.now()-start)/1050)
  const pos=orbit(t)
  reel.style.cssText=`left:${pos.x/6}%;top:${pos.y/6}%;transform:translate(-50%,-50%) rotate(${t*720}deg)`
  while(k<result.hits.length&&result.hits[k].t<=t){
    const hit=result.hits[k++],index=hit.k
    if(dimensional)stage.unwind(hit)
    $('#k'+index).style.opacity=0
    line.setAttribute('x2',79+w*(index%s.loom.n+.5))
    line.setAttribute('y2',79+w*(Math.floor(index/s.loom.n)+.5))
    last=t
  }
  line.setAttribute('x1',pos.x);line.setAttribute('y1',pos.y)
  line.style.opacity=t-last<.05?1:0
  if(dimensional)stage.wind3d(result,pos,t-last<.05,t)
  if(t===1||k===result.ammo)break
  await new Promise(requestAnimationFrame)
 }
}
async function takeTurn(i,j){
 if(busy||!s||s.status!=='play')return
 const prev=structuredClone(s),r=moveSet(s,i,j)
 lit=[]
 if(!r){
   $('#note').textContent=s.paths?'车头前有阻挡，先让其他巴士离开。':s.grid?'这里放不下，换一个位置。':'这条路线被挡住了。'
   $('#board').animate([{translate:'-4px'},{translate:'4px'},{translate:'0'}],{duration:190})
   tone(180);return
 }
 busy=true;chosen=null;historyStack.push(prev)
 if(historyStack.length>40)historyStack.shift()
 let message
 tone(500)
 try{
  if(s.loom){
    await animateYarn(r)
    message='收取 '+r.hits.length+' 针 · '+(r.returned?'余线已放回线架':'线团已用完')
  }else if(s.paths){
    const bus=$('[data-piece="'+i+'"]'),p=s.paths[i]
    const d=p.d,px=$('#board').clientWidth
    const to=Math.abs(d)===1?[d*px,0]:[0,Math.sign(d)*px]
    if(dimensional)await stage.leave(i,d)
    else await bus.animate([{translate:'0 0'},{translate:to[0]+'px '+to[1]+'px'}],{duration:385,easing:'ease-in',fill:'forwards'}).finished
    message=r.boarded?'接到 '+r.boarded+' 位乘客':'正在车位等待同色乘客'
  }else if(s.grid){
    for(const k of r.cells)$('[data-cell="'+k+'"]').innerHTML=gem(r.c)
    for(const k of r.remove)$('[data-cell="'+k+'"]').classList.add('burst')
    if(r.count){
     tone(870);message='一次消除 '+r.count+' 条！'
     if(dimensional){
      for(const k of r.cells)stage.gemAt(k,r.c)
      await stage.pop(r.remove)
     }else await wait(270)
    }
  }else{
    const poly=$('[data-unit="'+i+'"]'),n=s.n
    const frames=[prev.pieces[i].pos,...r.path].map(k=>({left:k%n*100/n+'%',top:Math.floor(k/n)*100/n+'%'}))
    if(r.escaped){
      const [x,y]=directions[s.pieces[i].c]
      frames.push({left:(j%n+x*2)*100/n+'%',top:(Math.floor(j/n)+y*2)*100/n+'%',opacity:0})
    }
    const ms=Math.min(550,frames.length*85)
    if(dimensional)await stage.slide(i,j,n,ms,false,r.escaped,prev.pieces[i].pos)
    else await poly.animate(frames,{duration:ms,fill:'forwards'}).finished
    if(r.escaped){tone(820);message='出口匹配！'}
  }
 }finally{
  busy=false;draw(message)
  if(s.status!=='play')finish()
 }
}
function bindSet(){
 function tap(e){
  if(busy||drag)return
  const piece=e.target.closest('[data-piece]'),cell=e.target.closest('[data-cell]'),door=e.target.closest('[data-door]')
  if(piece){
    const i=+piece.dataset.piece
    if(!s.grid&&!s.pieces)return takeTurn(i)
    if(e.detail!==0)return
    chosen=i;lit=[];draw()
  }else if(chosen!=null){
    if(door&&s.pieces[chosen].c===+door.dataset.door)return takeTurn(chosen,gateCell(s.pieces[chosen],s.n))
    if(cell)return takeTurn(chosen,+cell.dataset.cell)
  }
 }
 for(const zone of [$('#board'),$('#tray')]){
  zone.onclick=tap
  if(!s.grid&&!s.pieces)continue
  zone.onpointerdown=e=>{
   const button=e.target.closest('[data-piece]')
   if(!button||busy||!e.isPrimary||e.button!==0)return

   zone.setPointerCapture(e.pointerId)
   const i=+button.dataset.piece
   const rect=$(s.grid?'.matrix':'.maze').getBoundingClientRect()
   drag={x:e.clientX,y:e.clientY,i,rect,unit:rect.width/s.n,unitY:rect.height/s.n}
   if(s.pieces)drag.options=slides(s,i)
  }
  zone.onpointermove=e=>{
   if(!drag||!e.isPrimary)return
   const {x,y,i,rect,unit,unitY}=drag
   if(!drag.ghost&&Math.hypot(e.clientX-x,e.clientY-y)<6)return
   if(s.grid){
    const p=s.rack[i]
    if(!drag.ghost){
     const ghost=drag.ghost=document.createElement('div')
     ghost.className='floating';ghost.innerHTML=pattern(p)
     ghost.style.setProperty('--u',unit+'px');document.body.append(ghost)
    }
    const anchor=drag.ghost.firstElementChild
    const left=e.clientX-anchor.offsetWidth/2,top=e.clientY-anchor.offsetHeight/2
    const a=Math.round((left-rect.left)/unit),b=Math.round((e.clientY-anchor.offsetHeight*unitY/unit/2-rect.top)/unitY)
    drag.ghost.style.left=left+'px';drag.ghost.style.top=top+'px'
    drag.dest=a<0||a>=s.n||b<0||b>=s.n?-1:b*s.n+a
    preview(i,drag.dest)
   }else{
    const p=s.pieces[i],n=s.n,dx=Math.round((e.clientX-x)/unit),dy=Math.round((e.clientY-y)/unitY)
    const poly=$('[data-unit="'+i+'"]')
    drag.ghost=poly
    const center=Math.abs(dx)>Math.abs(dy)?offset(n,p.pos,dx,0):offset(n,p.pos,0,dy)
    let dest=center
    if(!drag.options.has(center)){
      const door=gateCell(p,n),[vx,vy]=directions[p.c]
      const cx=p.pos%n+dx-door%n,cy=Math.floor(p.pos/n)+dy-Math.floor(door/n)
      dest=drag.options.has(door)&&cx*vx+cy*vy>0&&Math.abs(cx*vy-cy*vx)<1?door:null
    }
    drag.dest=dest
    poly.style.opacity='.5'
    document.querySelectorAll('.destination').forEach(el=>el.classList.remove('destination'))
    if(dest!=null)for(const k of footprint(n,p.shape,dest))$('[data-position="'+k+'"]').classList.add('destination')
    stage.mark()
   }
  }
  zone.onpointercancel=()=>{
    if(!drag)return
    if(s.grid)drag.ghost?.remove()
    drag=null;draw()
  }
  zone.onpointerup=e=>{
    if(!drag||!e.isPrimary)return
    const {i,ghost,dest}=drag;drag=null
    if(s.grid)ghost?.remove()
    if(!ghost){
      chosen=i;lit=[];draw();return
    }
    if(s.pieces)ghost.style.opacity=''
    chosen=i;lit=[]
    if(dest==null||dest<0||s.pieces?.[i].pos===dest){draw();return}
    takeTurn(i,dest)
  }
 }
}
