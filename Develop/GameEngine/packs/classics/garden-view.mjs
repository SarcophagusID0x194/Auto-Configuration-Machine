function gardenStats(){
 if(s.bins)return [(s.flowers?'花束 ':'归瓶 ')+s.score+' / '+s.goal,s.moves+' 步']
 if(s.pets)return ['找到 '+s.score+' / '+s.goal,'♥'.repeat(s.lives)+'♡'.repeat(3-s.lives)]
 if(s.tiles)return ['已配 '+s.score+' / '+s.goal+' 对','可选 '+s.tiles.filter((_,i)=>loose(s,i)).length+' 张']
 if(s.things)return ['归位 '+s.score+' / '+s.goal,'暂存 '+s.buffer.length+' / 4']
 return [Math.floor(s.score)+' / '+s.goal+' m','★ '+s.stars+'  '+'♥'.repeat(s.lives)]
}
const gClass=i=>(lit.includes(i)?' glow':'')+(chosen===i?' held':'')
const gEl=i=>document.querySelector('#board [data-g="'+i+'"]')
function gardenRender(){
 const b=$('#board'),tray=$('#tray')
 if(s.bins){
  const columns=s.flowers?2:Math.ceil(s.bins.length/2)
  b.innerHTML=`<div class="containers" style="--cols:${columns}">`+s.bins.map((a,i)=>{
    const inside=s.flowers?'<span class="wire">'+seq(4).map(t=>'<i>'+(a[t]!==undefined?blossom(a[t]):'')+'</i>').join('')+'</span>':flask(a)
    return `<button aria-label="第 ${i+1} ${s.flowers?'串':'瓶'}" data-g="${i}" class="jar${gClass(i)} ${full(a)?'complete':''}">${inside}</button>`
  }).join('')+'</div>'
  if(s.flowers)tray.innerHTML='<div class="vases">'+seq(s.goal).map(k=>s.bins.some(a=>a.includes(k))?'<i></i>':blossom(k)).join('')+'</div>'
 }else if(s.pets){
  const n=s.n
  b.innerHTML=`<div class="territory" style="--n:${n}">`+s.regions.map((c,i)=>{
    const edge=[i<n||s.regions[i-n]!==c,i%n===n-1||s.regions[i+1]!==c,i>=n*(n-1)||s.regions[i+n]!==c,i%n===0||s.regions[i-1]!==c]
    const inside=s.pets.includes(i)?petArt():s.notes.includes(i)?'×':excluded(s,i)?'·':''
    return `<button data-g="${i}" class="plot${gClass(i)}" aria-label="${Math.floor(i/n)+1}行${i%n+1}列" style="background:${regionPaint[c]};border-color:${edge.map(v=>v?'#284159':'#28415928').join(' ')}">${inside}</button>`
  }).join('')+'</div>'
  tray.innerHTML=`<div class="pencil"><button class="${!s.pencil?'on':''}" data-mode="cat">放猫咪</button><button class="${s.pencil?'on':''}" data-mode="mark">× 做标记</button></div>`
 }else if(s.tiles){
  b.innerHTML='<div class="tileset">'+s.tiles.map((p,i)=>{
    if(p.gone)return ''
    const can=loose(s,i)
    return `<button class="jade${gClass(i)}" aria-label="牌 ${p.k+1}" ${can?'':'disabled'} data-g="${i}" style="left:${p.x*16.15+p.z*.75}%;top:${(s.level===1?12:2)+p.y*23-p.z*1.1}%;z-index:${p.z+1}">${bamboo(p.k)}</button>`
  }).join('')+'</div>'
 }else if(s.things){
  b.innerHTML='<div class="shelf">'+s.wants.slice(0,2).map(w=>'<div>'+household(w.k)+'<b>'+objectName[w.k]+' × '+w.left+'</b></div>').join('')+'</div><div class="mat">'+s.things.map((t,i)=>{
    if(t.gone)return ''
    return `<button class="trinket${gClass(i)}" aria-label="${objectName[t.k]}" data-g="${i}" ${visibleThing(s,i)?'':'disabled'} style="left:${25*(t.spot%4)+(3-t.z)*2.6}%;top:${32*Math.floor(t.spot/4)+(3-t.z)*3}%;z-index:${t.z+1};transform:rotate(${t.angle}deg)">${household(t.k)}</button>`
  }).join('')+'</div>'
  tray.innerHTML='<div class="staging">暂存'+seq(4).map(i=>'<div>'+(s.buffer[i]!=null?household(s.buffer[i]):'')+'</div>').join('')+'</div>'
 }else setupSnow()
}
function gardenTip(){
 if(s.id==='sled')return pauseSnow()
 const h=gardenHint(s)
 if(!h){$('#note').textContent='没找到合适的下一步，试试撤销。';return}
 lit=h;chosen=null
 if(s.pets)s.pencil=false
 draw(s.bins?'从第 '+(h[0]+1)+' 个移到第 '+(h[1]+1)+' 个（从左至右，逐行数）':'试试发光的位置')
}
function rememberGarden(prev){
 historyStack.push(prev)
 if(historyStack.length>40)historyStack.shift()
}
async function gardenAction(i,j){
 if(busy||s.status!=='play')return
 const prev=structuredClone(s),ev=gardenMove(s,i,j)
 lit=[];chosen=null
 if(!ev){
   if(s.bins||s.tiles)chosen=s.tiles||s.bins[j]?.length&&!full(s.bins[j])?j:null
   draw(s.tiles?'选两张相同、没有被挡住的牌。':s.bins?'只能移入空位或末端同色的位置。':'这个位置暂时不能选。')
   tone(155);return
 }
 rememberGarden(prev);busy=true
 let msg
 try{
   const a=gEl(i)
   tone(ev.miss?150:490)
   if(s.bins){
     const b=gEl(j),r=a.getBoundingClientRect(),t=b.getBoundingClientRect()
     const flight=document.createElement('div')
     flight.className='transfer'
     flight.style.cssText=`left:${r.x+r.width*.5}px;top:${r.y+r.height*.48}px;--dye:${dyes[ev.k]}`
     flight.innerHTML=s.flowers?blossom(ev.k):'<i></i>'
     document.body.append(flight)
     const x=t.x+t.width/2-r.x-r.width/2,y=t.y+t.height*.48-r.y-r.height*.48
     if(dimensional){flight.hidden=true;await stage.pour3d(i,j,ev.k)}
     else await flight.animate([{translate:'0 0'},{translate:x/2+'px '+(y/2-50)+'px'},{translate:x+'px '+y+'px'}],{duration:245,easing:'ease-in-out'}).finished
     flight.remove()
     if(s.score>prev.score){tone(850);msg=s.flowers?'收好一束花！':'一瓶颜色归齐了！'}
   }else if(s.tiles||s.things){
     if(dimensional)await stage.pop(s.tiles?[i,j]:[i])
     else await Promise.all((s.tiles?[a,gEl(j)]:[a]).map(el=>el.animate([{scale:1},{scale:1.12},{scale:.3,opacity:0}],{duration:190}).finished))
     if(s.things)msg=ev.count?'已收纳 '+ev.count+' 件物品':'放入暂存区，收纳篮更新后会自动归位。'
   }else if(ev.miss){
     msg='这里没有猫，损失一颗心。'
     await (dimensional?$('#board'):a).animate([{background:'#ee5144',translate:'-4px'},{translate:'4px'},{translate:'0'}],{duration:245}).finished
   }
 }finally{
   busy=false;draw(msg)
   if(s.status!=='play')finish()
 }
}
function gardenPick(i){
 if(busy||!s||s.status!=='play')return
 if(s.pets)return gardenAction(i,s.pencil?'note':null)
 if(s.things)return gardenAction(i)
 lit=[]
 if(chosen===i)chosen=null
 else if(chosen!=null)return gardenAction(chosen,i)
 else if(s.tiles||s.bins[i].length&&!full(s.bins[i]))chosen=i
 draw()
}
function bindGarden(){
 if(s.id==='sled')return
 const b=$('#board')
 $('#tray').onclick=e=>{
   const btn=e.target.closest('[data-mode]')
   if(btn&&!busy){s.pencil=btn.dataset.mode==='mark';lit=[];draw()}
 }
 b.onclick=e=>{
   const btn=e.target.closest('[data-g]')
   if(btn&&(!s.bins||e.detail===0))gardenPick(+btn.dataset.g)
 }
 b.onpointerdown=e=>{
   const btn=e.target.closest('[data-g]')
   if(!s.bins||!btn||busy||e.button||!e.isPrimary)return
   b.setPointerCapture(e.pointerId)
   drag={i:+btn.dataset.g,x:e.clientX,y:e.clientY}
 }
 b.onpointermove=e=>{
   if(!drag||!e.isPrimary||!s.bins[drag.i].length)return
   if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<9)return
   if(!drag.ghost){
     const k=s.bins[drag.i].at(-1)
     drag.ghost=document.createElement('div');drag.ghost.className='transfer'
     drag.ghost.innerHTML=s.flowers?blossom(k):'<i></i>'
     drag.ghost.style.setProperty('--dye',dyes[k])
     document.body.append(drag.ghost)
   }
   Object.assign(drag.ghost.style,{left:e.clientX+'px',top:e.clientY+'px'})
 }
 b.onpointercancel=()=>{drag?.ghost?.remove();drag=null}
 b.onpointerup=e=>{
   if(!drag||!e.isPrimary)return
   const {i,ghost}=drag;drag=null;ghost?.remove()
   const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-g]')
   if(ghost&&dest&&+dest.dataset.g!==i)gardenAction(i,+dest.dataset.g)
   else if(!ghost)gardenPick(i)
 }
}
