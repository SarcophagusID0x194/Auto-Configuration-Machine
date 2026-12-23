import {Game,LAP,START,track,GAP} from './game.js'
import {levels} from './levels.js'
import {graphics} from './render.js'
import {belt,logo,robot as flatRobot} from './art.js'
import {board3d} from './three-board.js'

const $=s=>document.querySelector(s)
const board=$('#board'), fleet=$('#fleet'), dialog=$('dialog')
$('.brand').innerHTML=logo()
const canvas=$('canvas')
const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
const view=gl?board3d(canvas,gl,()=>{dirty=true;wake()}):graphics(canvas)
const robot=view.robot||flatRobot
if(gl)document.body.classList.add('dimensional')
else {
  $('#angle').remove()
  $('#belt').innerHTML=belt()
}
function load(key,fallback){try{return localStorage.getItem('dash-'+key)??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem('dash-'+key,value)}catch{}}
let audio, enabled=load('sound','1')==='1', speed=load('speed',1)==2?2:1
let latest=0
function unlock(){
  if(!enabled||!window.AudioContext)return
  audio??=new AudioContext()
  if(audio.state==='suspended')audio.resume()
}
function tone(frequency,length=.075,volume=.038,delay=0,end=frequency){
  if(!enabled||!audio||audio.state!=='running')return
  const t=audio.currentTime+delay
  const oscillator=audio.createOscillator(), gain=audio.createGain()
  oscillator.type='triangle'
  oscillator.frequency.setValueAtTime(frequency,t)
  oscillator.frequency.exponentialRampToValueAtTime(end,t+length)
  gain.gain.setValueAtTime(.0001,t)
  gain.gain.exponentialRampToValueAtTime(volume,t+.006)
  gain.gain.exponentialRampToValueAtTime(.0001,t+length)
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start(t);oscillator.stop(t+length+.01)
}
function soundUI(){
  $('#audio use').setAttribute('href',enabled?'#sound':'#mute')
  $('#audio').setAttribute('aria-pressed',enabled)
  $('#audio').title=enabled?'关闭音效':'打开音效'
  $('#speed b').textContent=speed+'×'
  $('#speed').classList.toggle('on',speed===2)
}
soundUI()
document.addEventListener('pointerdown',unlock,{passive:true})
$('#audio').onclick=()=>{enabled=!enabled;save('sound',+enabled);soundUI();unlock();tone(640)}
$('#speed').onclick=()=>{speed=3-speed;save('speed',speed);soundUI();tone(300*speed)}

const names={k:'深蓝',o:'橙',p:'红',w:'白',y:'黄',v:'紫',b:'蓝',t:'青',g:'绿'}
let game, frame=0, last=0, endTime=0, mode='',dirty=true, entry=1
let notice,launchPoint
function toast(message){
  clearTimeout(notice)
  $('output').textContent=message
  notice=setTimeout(()=>$('output').textContent='',1300)
}
function launchButton(bot,from,i){
  const button=document.createElement('button')
  if(from==='bench')button.className='slot'
  if(bot){
    button.setAttribute('aria-label',`发射${names[bot.c]}色，剩余${bot.ammo}发`)
    button.innerHTML=robot(bot)
    if(from==='bench'&&riders.has(bot)){
      button.disabled=true
      button.firstElementChild.style.visibility='hidden'
    }
    button.onclick=()=>{
      unlock()
      launchPoint=point(button)
      if(!game.launch(from,i)){
        if(game.status==='play')toast('轨道已满，稍等一下')
        return
      }
      if(from==='bench')bench()
      else lane(i,true)
      wake()
    }
  }else {button.disabled=true;button.setAttribute('aria-label','空位')}
  return button
}
function bench(){
  const count=game.bench.filter(Boolean).length
  $('#count').textContent=count+' / 5'
  $('#count').classList.toggle('danger',count>=4)
  $('#slots').replaceChildren(...game.bench.map((bot,i)=>launchButton(bot,'bench',i)))
}
function lane(i,animate=false){
  const el=document.createElement('div'), bots=game.lanes[i]
  el.className='lane'+(animate?' move':'')
  if(bots.length){
    el.append(launchButton(bots[0],'lane',i))
    for(const bot of bots.slice(1,3))el.insertAdjacentHTML('beforeend',robot(bot))
  }
  const old=$('#lanes').children[i]
  if(old)old.replaceWith(el)
  else $('#lanes').append(el)
}
function progress(){
  const value=Math.floor(100*(game.total-game.left)/game.total)
  const label=$('#percent')
  if(label.textContent===value+'%')return
  label.textContent=value+'%'
  $('#fill').style.transform='translateX('+(value-100)+'%)'
}
function point(node){
  const r=node.getBoundingClientRect(),b=board.getBoundingClientRect()
  return {x:600*(r.x+r.width/2-b.x)/b.width,y:600*(r.y+r.height/2-b.y)/b.height}
}
let aspect=board.clientHeight/board.clientWidth
function place(el,p,scale=1,tilt=0){
  el.style.transform=`translate(${p.x/63*100}%,${p.y/63*aspect*100}%) rotate(${tilt}deg) scale(${scale})`
}
function onBoard(p){return view.screen?view.screen(p.x,p.y,32):p}
const riders=new Map()
function event(type,bot,i,t){
  if(type==='launch'){
    const el=document.createElement('div')
    el.className='flying';el.innerHTML=robot(bot)
    fleet.append(el)
    const origin=launchPoint
    riders.set(bot,{el,origin,since:game.clock,kick:-1})
    place(el,origin)
    tone(280,.145,.09,0,740)
    return
  }
  const rider=riders.get(bot),el=rider.el
  if(type==='hit'){
    view.hit(game,bot.c,i,t)
    progress()
    rider.kick=game.clock
    if(bot.ammo)el.querySelector('text,b').textContent=bot.ammo
    if(audio&&audio.currentTime-latest>.041){
      latest=audio.currentTime
      tone(520+(game.total-game.left)%6*54,.079,.052,.055,330)
    }
  }else if(type==='empty'){
    rider.out={at:game.clock,from:onBoard(track(Math.min(1,(game.clock-bot.start)/LAP)))}
    tone(1047,.16,.04,.04)
  }else if(type==='back'){
    bench()
    if(i>=0)rider.out={at:game.clock,from:onBoard(track(1)),to:point($('#slots').children[i]),slot:i}
    else {el.remove();riders.delete(bot)}
    tone(430,.17,.06,0,240)
  }
}
function move(){
  const now=game.clock
  for(const [bot,r] of riders){
    const t=(now-bot.start)/LAP
    if(r.out){
      r.el.classList.remove('racing')
      const {at,from,to}=r.out
      const u=(now-at)/(to ? .24 : .14)
      if(u>=1){
        r.el.remove()
        riders.delete(bot)
        if(to){
          const button=$('#slots').children[r.out.slot]
          button.disabled=false
          button.firstElementChild.style.visibility=''
        }
        continue
      }
      if(to)place(r.el,{x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u-65*Math.sin(u*Math.PI)},1-.3*u)
      else place(r.el,from,1-u,15*u)
    }else if(t<0){
      const u=Math.min(1,(now-r.since)/START)
      const x=300+Math.min(3,(bot.start-now)/GAP)*55
      const end=onBoard({x,y:567})
      place(r.el,{x:r.origin.x+(end.x-r.origin.x)*u,y:r.origin.y+(end.y-r.origin.y)*u-70*Math.sin(u*Math.PI)},1-.19*u+.12*Math.sin(u*Math.PI),-10*Math.sin(u*Math.PI))
    }else{
      const p=track(t),kick=Math.max(0,1-(now-r.kick)/.095)
      if(view.ride){
        r.el.classList.add('racing')
        place(r.el,view.ride(bot,p,kick,now),.79)
      }else place(r.el,p,.875+.115*kick,Math.sin(t*50)*3)
    }
  }
}
function wake(){
  if(!frame&&!dialog.open&&!document.hidden){last=performance.now();frame=requestAnimationFrame(loop)}
}
function loop(now){
  frame=0
  if(dialog.open||document.hidden)return
  const elapsed=Math.max(0,Math.min(.067,(now-last)*.001))
  let dt=elapsed*speed
  if(entry<1){
    entry=Math.min(1,entry+elapsed/.38)
    dirty=true
  }
  last=now
  while(dt>0){
    const step=Math.min(dt,1/120)
    if(game.status==='play')game.tick(step)
    else {endTime+=step;game.clock+=step}
    dt-=step
  }
  if(view.prepare){view.prepare(elapsed);dirty=true}
  move()
  if(dirty||view.busy()){view.draw(game,entry);dirty=false}
  if(endTime>.62){result();return}
  if(entry<1||riders.size||view.busy()||game.status!=='play')frame=requestAnimationFrame(loop)
}
function start(index){
  riders.clear();fleet.replaceChildren()
  game=new Game(index,event)
  endTime=0;save('level',index)
  $('#number').textContent=String(index+1).padStart(2,'0')
  for(let i=0;i<4;i++)lane(i)
  entry=matchMedia('(prefers-reduced-motion: reduce)').matches?1:0
  bench();progress();view.clear();view.resize();view.draw(game,entry)
  mode=''
  if(dialog.open)dialog.close()
  wake()
}
function open(type,title,details,buttons){
  mode=type
  $('#title').textContent=title
  $('#details').innerHTML=details
  $('#mascot').innerHTML=robot({c:type==='lost'?'p':'t',ammo:type==='won'?'★':'GO'})
  const locked=type==='won'||type==='lost'
  $('#close').style.display=locked?'none':'flex'
  $('#actions').replaceChildren(...buttons.map(([text,fn])=>{
    const b=document.createElement('button');b.textContent=text;b.onclick=fn;return b
  }))
  if(!dialog.open)dialog.showModal()
}
const resume=()=>dialog.close()
const restart=()=>start(game.index)
function result(){
  if(game.status==='won'){
    const final=game.index===levels.length-1
    save('level',(game.index+1)%levels.length)
    open('won',final?'全部通关！':'消除成功！',final?'8 幅像素画全部完成。':`已清空 ${game.total} 个像素方块`,[['再玩一次',restart],[final?'从头挑战':'下一关',()=>start((game.index+1)%levels.length)]])
    ;[523,659,784,1046].forEach((f,i)=>tone(f,.38,.085,i*.095))
  }else{
    open('lost','候场区已满','优先重发候场区里能命中外层的颜色。',[['重新挑战',restart]])
    tone(330,.46,.1,0,110)
  }
}
function pause(){
  if(!dialog.open&&game.status==='play')open('pause','已暂停',`第 ${game.index+1} 关 · 已消除 ${$('#percent').textContent}`,[['重新开始',restart],['继续游戏',resume]])
}
dialog.oncancel=e=>{if(['won','lost'].includes(mode))e.preventDefault()}
dialog.onclose=()=>{mode='';wake()}
$('#stop').onclick=pause
$('#restart').onclick=()=>{
  if(game.left===game.total&&!game.active.length)restart()
  else open('reset','重玩这一关？','本关的消除进度将重置。',[['取消',resume],['重新开始',restart]])
}
$('#guide').onclick=()=>open('guide','玩法说明',
  '<p>① 点击每列最前方的发射器出发。最多可以同时派出 5 个。</p><p>② 发射器会自动射击每行或每列最外侧的同色方块，数字表示剩余弹量。</p><p>③ 绕行一圈还有余弹，就会进入候场区。点击可再次出发。别让 5 个位置都被占满！</p>'+
  (gl?'<p>④ 拖动棋盘旋转视角，双击恢复。用顶部的立方体按钮切换视角。</p>':''),
  [['知道了',resume]])
document.addEventListener('keydown',e=>{
  if(!dialog.open&&e.key==='Escape')pause()
  if(!dialog.open&&/^[1-4]$/.test(e.key)&&!e.repeat)$('#lanes').children[+e.key-1].querySelector('button')?.click()
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&riders.size)pause()
  else if(!document.hidden)wake()
})
function resize(){aspect=board.clientHeight/board.clientWidth;view.resize();dirty=true;wake()}
window.addEventListener('resize',resize)
$('canvas').addEventListener('webglcontextrestored',resize)
const index=Number(load('level',0))
start(Number.isInteger(index)&&levels[index]?index:0)
