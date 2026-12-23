const $=s=>document.querySelector(s)
const main=$('main'), modal=$('dialog')
const modes={
  cooler:['冰柜大作战','饮料订单','#72dfff','取空同排三件，后排才会补上。待选区放满就会失败。'],
  ...gardenModes,
  ...additions,
  merge:['果园二合','同级合成','#ffcb97','拖动或点选两个同级水果合成。移到空位不耗步。'],
  match:['缤纷三消','相邻交换','#a9dfab','滑动或点选相邻水果，横竖连成三个即可消除。'],
  stack:['叠叠果篮','七格收集','#c4bcff','点击未被压住的水果，集齐三个消除。别让七格装满！'],
  arrows:['箭头出逃','路径解谜','#96e0ef','点击箭头沿尖端方向移出。前方有阻挡时会扣一颗心。']
}
const read=(k,d)=>{try{return localStorage.getItem('mini.orchard.'+k)??d}catch{return d}}
const save=(k,v)=>{try{localStorage.setItem('mini.orchard.'+k,v)}catch{}}
let dimensional=(/^#(2d|3d)$/i.test(location.hash)?location.hash.slice(1).toLowerCase():read('view','3d'))==='3d'
const stage=createDiorama(MiniThree)
function setupView(){
 const el=$('#view')
 const refresh=()=>{
  el.innerHTML=['2D','3D'].map((name,i)=>`<button aria-pressed="${dimensional===!!i}" data-view="${name.toLowerCase()}">${name}</button>`).join('')
 }
 refresh()
 el.onclick=e=>{
  const view=e.target.dataset.view
  if(!view||busy||drag||dimensional===(view==='3d'))return
  dimensional=view==='3d'
  save('view',view);refresh()
  if(s){pauseSnow();draw(s.id==='sled'&&s.time?'已暂停，点击继续滑行':null)}
 }
}
function flatFallback(){
 dimensional=false;setupView()
 $('#board').classList.remove('spatial')
 $('#note').textContent='此设备未能启动 WebGL 2，已切回 2D。'
}
let s,historyStack=[],chosen=null,lit=[],busy=false,drag,audio,muted=read('mute','0')==='1'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
function tone(hz=550,len=.12){
  if(muted||!window.AudioContext)return
  audio??=new AudioContext()
  if(audio.state==='suspended')audio.resume()
  const a=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime
  a.frequency.value=hz;v.gain.setValueAtTime(.07,t);v.gain.exponentialRampToValueAtTime(.001,t+len)
  a.connect(v).connect(audio.destination);a.start();a.stop(t+len)
}
function tool(id,label,show=true){
 return `<button id="${id}" aria-label="${label}" title="${label}" class="tool">${icon(id)}${show?label:''}</button>`
}
function home(){
  if(busy)return
  snowStop();stage.clear();drag?.ghost?.remove();drag=null;modal.close();s=null;main.className=''
  main.innerHTML=`<div class="eyebrow">MINIGAME 02</div><h1>果园游乐社</h1>
  <div id="view" role="group" aria-label="游戏视图"></div>
  <a href="ui-studio.html" class="studio-link">界面工坊 · 组装 Demo ↗</a>
  <div class="grid">${Object.entries(modes).map(([key,[name,tag,tint]])=>`
  <button class="card" data-id="${key}" style="--tint:${tint}"><div class="poster">${illustration(key)}</div>
  <div class="caption"><div><b>${name}</b><small>${tag} · 已通关 ${read(key,0)}/5</small></div><span class="start">${icon('go')}</span></div></button>`).join('')}</div>
  <div class="extras">${['classic','index'].map((f,i)=>`<a class="extra" target="_blank" rel="noopener" href="${pixelBase}${f}.html"><span>${i?'立体版':'经典版'}</span>像素冲冲队${icon('play')}</a>`).join('')}</div>`
  setupView()
  for(const b of main.querySelectorAll('.card'))b.onclick=()=>start(b.dataset.id)
}
function start(id,level=range(5).map(i=>i+1).find(l=>!read(id+'.completed','').split(',').includes(String(l)))||1){
 if(busy)return
 snowStop();stage.clear();drag?.ghost?.remove();drag=null
 modal.close()
 s=id==='cooler'?coolerGame(level):gardenModes[id]?gardenGame(id,level):additions[id]?makeSet(id,level):create(id,level,levelSeed(id,level))
 chosen=null;lit=[];historyStack=[]
 main.className='game'
 main.innerHTML=`<nav>${solo?tool('restart','重开',false):tool('home','返回大厅',false)}
 <button id="levels" title="选择关卡"><strong>${modes[id][0]}</strong><small>第 ${level} / 5 关 ▾</small></button>
 ${tool('sound','切换声音',false)}</nav>
 <div class="hud"><div class="bar"></div><div id="view" role="group" aria-label="游戏视图"></div></div>
 <div id="board" class="${id}"></div>
 <div id="tray"></div><div role="status" id="note"></div>
 <div class="actions">${tool('undo','撤销')}${solo?'':tool('restart','重开')}${tool('hint','提示')}</div>`
 if(!solo)$('#home').onclick=home
 $('#restart').onclick=()=>{if(!busy)start(id,level)}
 function sound(){ $('#sound').innerHTML=icon(muted?'silent':'sound');$('#sound').setAttribute('aria-pressed',String(!muted)) }
 sound();$('#sound').onclick=()=>{muted=!muted;save('mute',+muted);sound();tone()}
 $('#hint').onclick=()=>{if(!busy){if(s.fridges)return coolerTip();if(gardenModes[s.id])return gardenTip();if(additions[s.id])return markMove();lit=hint(s)||[];chosen=null;draw('试试高亮的位置')}}
 $('#undo').onclick=undo
 $('#levels').onclick=()=>{
  pauseSnow()
  if(busy)return
  modal.innerHTML='<h2>选择关卡</h2><p>'+modes[id][0]+'</p><div class="actions">'+range(5).map(i=>'<button class="tool" data-level="'+(i+1)+'">'+(i+1)+'</button>').join('')+'</div><p><button id="resume">继续本局</button></p>'
  for(const b of modal.querySelectorAll('[data-level]'))b.onclick=()=>start(id,+b.dataset.level)
  $('#resume').onclick=()=>modal.close()
  modal.showModal()
 }
 setupView();bind();draw()
}
function undo(){
 if(busy||!historyStack.length)return
 modal.close();s=historyStack.pop();lit=[];chosen=null;draw()
}
function stats(){
 if(s.fridges)return ['订单 '+s.score+' / '+s.goal,'待选 '+s.buffer.length+' / '+s.capacity]
 if(gardenModes[s.id])return gardenStats()
 if(additions[s.id])return setStats()
 if(s.id==='arrows')return ['移出 '+s.score+' / '+s.goal,'♥'.repeat(s.lives)+'♡'.repeat(3-s.lives)]
 if(s.id==='stack')return ['收集 '+s.score+' / '+s.goal,'暂存 '+s.tray.length+' / 7']
 return [s.id==='merge'?'目标 '+fruit(s.goal)+fruitNames[s.goal]+' · '+(s.goal+1)+'级':'消除 '+s.score+' / '+s.goal,'剩余 '+s.left+' 步']
}
function pathData(p){
 const n=s.n
 const xy=i=>[100*(i%n+.5)/n,100*(Math.floor(i/n)+.5)/n]
 const [x,y]=xy(p.cells[0]),[a,b]=xy(p.cells[1])
 const points=p.cells.slice().reverse().map(i=>xy(i).join(',')).join(' ')
 return {x,y,points,angle:Math.atan2(y-b,x-a)*180/Math.PI,dx:Math.sign(x-a),dy:Math.sign(y-b)}
}
function arrowBoard(){
 const n=s.n,w=16/n
 return `<svg viewBox="0 0 100 100" aria-label="箭头棋盘"><defs><pattern id="dots" patternUnits="userSpaceOnUse" width="${100/n}" height="${100/n}"><circle cx="${50/n}" cy="${50/n}" r=".6" fill="#cad5d3"/></pattern></defs><rect width="100" height="100" fill="url(#dots)"/>`+
 s.paths.map((p,i)=>{
  if(p.gone)return ''
  const {x,y,angle,points}=pathData(p)
  const color=['#175f76','#29689d','#6a54ad','#028375'][i%4]
  return `<g class="arrow ${lit.includes(i)?'lit':''}" data-i="${i}" role="button" tabindex="0" aria-label="箭头 ${i+1}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="${points}"/><polyline points="${points}" stroke="transparent" stroke-width="${90/n}" pointer-events="stroke"/>
  <path d="M-1.85 -1.65L0 0 -1.85 1.65" transform="translate(${x} ${y}) rotate(${angle}) scale(${w})" stroke-width="1"/></g>`
 }).join('')+'</svg>'
}
function grid(a,hit=[]){
 return '<div class="cells" style="--n:'+s.n+'">'+a.map((v,i)=>
 `<button aria-label="${fruitNames[v]||'空位'} ${i+1}" class="cell ${chosen===i?'picked':''} ${lit.includes(i)?'focus':''} ${hit.includes(i)?'hit':''}" data-i="${i}">${fruit(v)}${s.id==='merge'&&v>=0?'<span class="level">'+(v+1)+'</span>':''}</button>`).join('')+'</div>'
}
function draw(message){
 $('.bar').innerHTML=stats().map(t=>'<span class="stat">'+t+'</span>').join('')
 $('#note').textContent=message||modes[s.id][3]
 $('#undo').disabled=!historyStack.length
 const board=$('#board')
 if(!dimensional)stage.clear()
 if(dimensional&&!stage.ready())flatFallback()
 board.classList.toggle('spatial',dimensional)
 if(s.fridges)renderCooler()
 else if(gardenModes[s.id])gardenRender()
 else if(additions[s.id])renderSet()
 else if(s.board)board.innerHTML=grid(s.board)
 else if(s.paths)board.innerHTML=arrowBoard()
 else{
  board.innerHTML='<div class="layers">'+s.tiles.map((t,i)=>{
   if(t.gone)return ''
   const off=free(s,i)?'':'covered'
   return `<button data-i="${i}" aria-label="${fruitNames[t.k]} ${i+1}" class="tile ${off} ${lit.includes(i)?'focus':''}" ${off?'disabled':''} style="left:${t.x*16.6+.35}%;top:${t.y*16.55+.5}%;z-index:${t.z+1}">${fruit(t.k)}</button>`
  }).join('')+'</div>'
  $('#tray').innerHTML='<div class="row">'+range(7).map(i=>'<div class="slot">'+fruit(s.tray[i]??-1)+'</div>').join('')+'</div>'
 }
 if(dimensional&&s.id!=='sled')stage.draw()
}
function finish(){
 const win=s.status==='won',last=s.level===5
 if(globalThis.acmLaunch){
  parent.postMessage({type:'acm:result',win,level:s.level,moves:s.moves},'*')
  return
 }
 if(win){
  const done=new Set(read(s.id+'.completed','').split(',').filter(Boolean))
  done.add(String(s.level));save(s.id+'.completed',[...done].join(','));save(s.id,done.size)
 }
 modal.innerHTML=(s.fridges?customer(win?0:1):fruit(win?9:0))+'<h2>'+(win?last&&Number(read(s.id,0))===5?'五关全通！':'过关啦！':s.fridges?'待选区已满':s.id==='sled'||s.pets?'爱心用完了':s.bins?'没有可用的移动了':s.things?'暂存区已满':s.id==='mahjong'?'没有可配对的牌了':s.id==='bus'?'车位已满':s.loom?'线架已满':s.grid?'没有空位了':s.tiles?'果篮满了':s.paths?'爱心用完了':'步数用完了')+'</h2>'+
 '<p>'+modes[s.id][0]+' · 第 '+s.level+' 关 · '+s.moves+' 次操作</p><div class="actions"><button class="tool" id="back">'+((win||s.id==='sled')&&!solo?'回大厅':s.id==='sled'&&!win?'重新选关':win?'再玩一次':'撤销一步')+'</button><button class="tool" id="next">'+(win?(last?'从头挑战':'下一关'):'重新挑战')+'</button></div>'
 $('#back').onclick=()=>s.id==='sled'&&!win?(solo?(modal.close(),start(s.id,s.level),$('#levels').click()):home()):win?(solo?start(s.id,s.level):home()):undo()
 $('#next').onclick=()=>start(s.id,win?s.level%5+1:s.level)
 modal.showModal();tone(win?960:165,.35)
}
async function glide(p,i){
 const el=$('[data-i="'+i+'"]'),{dx,dy,x,y,angle,points}=pathData(p)
 const line=el.querySelector('polyline'),tip=el.querySelector('path')
 const len=line.getTotalLength(),dist=120
 line.setAttribute('points',points+' '+(x+dx*dist)+','+(y+dy*dist))
 line.style.strokeDasharray=len+' '+(len+dist)
 const t=performance.now()
 while(true){
  const r=Math.min(1,(performance.now()-t)/285)
  const shift=dist*r*r
  line.style.strokeDashoffset=-shift
  tip.setAttribute('transform',`translate(${x+shift*dx} ${y+shift*dy}) rotate(${angle}) scale(${16/s.n})`)
  if(r>=1)break
  await new Promise(requestAnimationFrame)
 }
}
async function act(i,j){
 if(busy||!s||s.status!=='play')return
 const prev=structuredClone(s)
 const events=play(s,i,j)
 lit=[];chosen=null
 if(!events){
   draw(s.tiles?'先移开上方的水果':s.id==='merge'?'请选择相同等级的水果':'需要交换相邻水果并组成三连')
   $('#board').classList.add('bad');setTimeout(()=>$('#board')?.classList.remove('bad'),260);tone(180);return
 }
 busy=true;historyStack.push(prev)
 if(historyStack.length>40)historyStack.shift()
 tone(events.blocked?140:480)
 if(s.paths&&!events.blocked)await (dimensional?stage.exitArrow(i):glide(s.paths[i],i))
 if(dimensional&&s.tiles)await stage.pop([i])
 if(dimensional&&s.id==='merge')await stage.slide(i,j,s.n,150,true)
 for(const [idx,event] of events.entries()){
   $('#board').innerHTML=grid(event.board,event.hit)
   tone(520+idx*100)
   if(dimensional){stage.draw(event.board);await stage.pop(event.hit)}
   else await wait(248)
 }
 let note=events.blocked?'前方有阻挡，失去一颗心':events.reshuffle?'没有可交换的水果，已自动重排':events.length>1?events.length+' 连消！':null
 if(s.tiles&&s.tray.length<prev.tray.length){note='凑齐三个，消除！';tone(880)}
 draw(note)
 if(s.board&&s.id==='merge')$('[data-i="'+j+'"]').animate([{transform:'scale(1.2)'},{transform:'scale(1)'}],{duration:210})
 busy=false
 if(s.status!=='play')finish()
}
function select(i){
 if(busy||!s||s.status!=='play')return
 if(!s.board)return act(i)
 lit=[]
 if(chosen===i)chosen=null
 else if(chosen===null){if(s.board[i]>=0)chosen=i}
 else if(s.id==='match'&&!adjacent(s.n,i,chosen))chosen=i
 else if(s.id==='merge'&&s.board[i]>=0&&s.board[i]!==s.board[chosen])chosen=i
 else return act(chosen,i)
 draw()
}
function bind(){
 if(s.fridges)return bindCooler()
 if(gardenModes[s.id])return bindGarden()
 if(additions[s.id])return bindSet()
 const board=$('#board')
 const cell=e=>e?.closest('[data-i]')
 board.onclick=e=>{
  const b=cell(e.target)
  if(b&&(!s.board||e.detail===0))select(+b.dataset.i)
 }
 board.onkeydown=e=>{
  if(s.paths&&cell(e.target)&&['Enter',' '].includes(e.key)){e.preventDefault();select(+cell(e.target).dataset.i)}
 }
 board.onpointerdown=e=>{
  const b=cell(e.target)
  if(!b||!s.board||busy||!e.isPrimary||e.button!==0)return
  board.setPointerCapture(e.pointerId)
  drag={i:+b.dataset.i,x:e.clientX,y:e.clientY}
 }
 board.onpointermove=e=>{
  if(!drag||!e.isPrimary||s.board[drag.i]<0)return
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8)return
  if(!drag.ghost){
   drag.ghost=document.createElement('div');drag.ghost.className='ghost'
   drag.ghost.innerHTML=fruit(s.board[drag.i]);document.body.append(drag.ghost)
  }
  Object.assign(drag.ghost.style,{left:e.clientX+'px',top:e.clientY+'px'})
 }
 board.onpointercancel=()=>{snowStop();drag?.ghost?.remove();drag=null}
 board.onpointerup=e=>{
  if(!drag||!e.isPrimary)return
  const {i,x,y,ghost}=drag;drag=null;ghost?.remove()
  const b=cell(document.elementFromPoint(e.clientX,e.clientY))
  if(!ghost)return select(i)
  if(s.id==='match'){
   const dx=e.clientX-x,dy=e.clientY-y
   const j=i+(Math.abs(dx)>Math.abs(dy)?Math.sign(dx):s.n*Math.sign(dy))
   if(j>=0&&j<s.board.length&&adjacent(s.n,i,j))act(i,j)
  }else if(b&&+b.dataset.i!==i)act(i,+b.dataset.i)
 }
}
modal.oncancel=e=>{if(s?.status!=='play')e.preventDefault()}
document.body.insertAdjacentHTML('afterbegin',fruitDefs()+storeSymbols())
if(globalThis.acmLaunch){
 const launch=globalThis.acmLaunch
 muted=launch.muted
 dimensional=launch.dim
 start(solo,launch.level)
 $('#levels').onclick=()=>{if(!busy){pauseSnow();parent.postMessage({type:'acm:menu'},'*')}}
 window.addEventListener('message',e=>{
  if(e.source!==parent)return
  if(e.data?.type==='acm:pause')pauseSnow()
  if(e.data?.type==='acm:mute'&&muted!==e.data.muted)$('#sound').click()
 })
}else if(solo)start(solo,1)
else home()
