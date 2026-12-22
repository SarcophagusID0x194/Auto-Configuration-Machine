let snowStop=()=>{},pauseSnow=()=>{}
function setupSnow(){
 snowStop()
 const game=s,b=$('#board')
 b.innerHTML='<canvas width="820" height="820" aria-label="雪山滑道"></canvas><button class="tool launch">开始滑行</button>'
 $('#tray').innerHTML='<div class="steering"><button class="tool" data-go="-1">◀ 左移</button><button class="tool" data-go="1">右移 ▶</button></div>'
 const launch=$('.launch'),ctx=$('canvas').getContext('2d')
 const world=dimensional?stage.snow():null
 if(world)ctx.canvas.remove()
 const startButton=$('#hint'),jump=$('#undo')
 jump.innerHTML='↑ 跳跃';jump.disabled=false;startButton.innerHTML='开始'
 if(game.time){launch.textContent='继续滑行';startButton.textContent='继续'}
 for(const el of [startButton,jump]){el.removeAttribute('title');el.removeAttribute('aria-label')}
 const rider=new Image()
 rider.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(winterRider().replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" '))
 let running=false,frame=0,clock=0,remainder=0,swipe
 const round=(x,y,r,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
 function polygon(fill,...ps){
   ctx.beginPath();ctx.moveTo(ps[0],ps[1])
   for(let i=2;i<ps.length;i+=2)ctx.lineTo(ps[i],ps[i+1])
   ctx.fillStyle=fill;ctx.closePath();ctx.fill()
 }
 function pine(x,y,h){
   ctx.save();ctx.translate(x,y);ctx.scale(h/100,h/100)
   ctx.fillStyle='#845345';ctx.fillRect(-5,-17,10,17)
   for(let a=0;a<3;a++){
     const w=35-a*6,top=-60-19*a
     polygon(a===0?'#176570':'#218080',-w,top+45,0,top,w,top+45)
     polygon('#e8ffff',-w*.79,top+35,0,top,w*.79,top+35,3,top+26,-5,top+33)
   }
   ctx.restore()
 }
 function star(x,y,r){
   ctx.beginPath()
   for(let a=0;a<10;a++){
    const v=r*(a%2?.5:1),angle=a*Math.PI/5-Math.PI/2
    ctx.lineTo(x+v*Math.cos(angle),y+v*Math.sin(angle))
   }
   ctx.closePath();ctx.lineWidth=r*.12;ctx.strokeStyle='#de8418';ctx.stroke()
   ctx.fillStyle='#ffdf49';ctx.fill()
 }
 function paintFlat(){
   const g=ctx.createLinearGradient(0,0,0,335)
   g.addColorStop(0,'#6cbaf2');g.addColorStop(1,'#fff1ca')
   ctx.fillStyle=g;ctx.fillRect(0,0,820,820)
   round(565,131,57,'#fff799')
   for(const [x,y,w] of [[690,92,204],[253,57,221],[65,120,220],[445,185,135]]){
     polygon('#658dbe',x-w,338,x,y,x+w,338)
     polygon('#97c1e3',x-w,338,x,y,x-20,333)
     polygon('#fafbff',x-w*.53,(338+y)*.5,x,y,x+w*.5,(338+y)*.5,x+15,y+47,x-10,y+78,x-37,y+55)
   }
   ctx.fillStyle='#d5f5ff';ctx.fillRect(0,280,820,540)
   polygon('#f8fcff',373,280,447,280,989,820,-169,820)
   for(const i of [-1,1]){
     polygon('#b7dcfa',410+i*13,281,410+i*16,281,410+i*199,820,410+i*177,820)
     polygon('#99d1ef',410+i*36,281,410+i*48,281,410+i*595,820,410+i*553,820)
   }
   // Project a constant distance between gates onto the sloped track.
   const depth=d=>1/(1+d/8)
   for(let j=80;j>=0;j-=2){
     const d=j-game.score%2,f=depth(d)
     for(const a of [-1,1]){
       if(j%6===0)pine(410+a*(25+469*f),257+404*f,230*f)
       else round(410+a*(16+350*f),257+404*f,6*f,'#f57972')
     }
   }
   const rows=game.rows.filter(r=>!r.done&&r.z-game.score<65).reverse()
   for(const r of rows){
     const f=depth(r.z-game.score),y=257+404*f
     r.row.forEach((kind,j)=>{
       if(!kind)return
       const x=410+(j-1)*269*f
       ctx.save();ctx.translate(x,y);ctx.scale(f,f)
       ctx.fillStyle='#95c6ed77';ctx.beginPath();ctx.ellipse(0,0,64,14,0,0,Math.PI*2);ctx.fill()
       if(kind==='tree')pine(0,0,214)
       if(kind==='star')star(0,-48,39)
       if(kind==='ramp'){
         polygon('#ff764b',-95,0,-64,-60,64,-60,95,0)
         polygon('#fff',-58,-10,0,-44,58,-10,0,-22)
       }
       ctx.restore()
     })
   }
   if(game.goal-game.score<55){
     const f=depth(game.goal-game.score)
     for(let i=0;i<16;i++)for(let j=0;j<2;j++){
       ctx.fillStyle=(i+j)%2?'#213c59':'white'
       ctx.fillRect(410+(i-8)*50*f,257+(404-15*j)*f,50*f,16*f)
     }
   }
   const x=410+(game.x-1)*269
   ctx.fillStyle='#3f7eaf55';ctx.beginPath();ctx.ellipse(x,670,68,15,0,0,Math.PI*2);ctx.fill()
   ctx.save();ctx.translate(x,615-game.height*90)
   ctx.rotate((game.lane-game.x)*.36+game.spin*2*Math.PI/.81)
   if(rider.naturalWidth)ctx.drawImage(rider,-77,-77,154,154)
   ctx.restore()
   if(game.time-game.hit<.2){ctx.fillStyle='#ff4d4355';ctx.fillRect(0,0,820,820)}
   if(game.boost>0||game.time-game.glint<.38){
    ctx.font='bold 44px sans-serif';ctx.textAlign='center';ctx.fillStyle='#1b4773'
    ctx.fillText(game.boost>0?'加速！':'★ +1',410,88)
   }
   ctx.fillStyle='#243650';ctx.fillRect(38,774,744,16)
   ctx.fillStyle='#20b599';ctx.fillRect(38,774,744*game.score/game.goal,16)
 }
 function paint(){
   if(world){
    world(game)
    b.dataset.hit=game.time-game.hit<.2
    b.dataset.bonus=game.boost>0?'加速！':game.time-game.glint<.38?'★ +1':''
   }else paintFlat()
   const stats=gardenStats()
   document.querySelectorAll('.bar span').forEach((el,i)=>{if(el.textContent!==stats[i])el.textContent=stats[i]})
 }
 function tick(now){
   if(!running||s!==game)return
   remainder+=Math.min(.1,(now-clock)/1000);clock=now
   const old=game.lives,points=game.stars
   while(remainder>=1/60){downhill(game);remainder-=1/60}
   if(old!==game.lives)tone(115,.22)
   else if(points!==game.stars)tone(880,.1)
   paint()
   if(game.status!=='play'){running=false;snowStop();finish();return}
   frame=requestAnimationFrame(tick)
 }
 function toggle(){
   if(modal.open||s!==game||game.status!=='play')return
   running=!running;launch.hidden=running
   startButton.textContent=running?'暂停':'继续'
   launch.textContent='继续滑行'
   if(running){clock=performance.now();frame=requestAnimationFrame(tick)}
   else cancelAnimationFrame(frame)
 }
 function input(d){
   if(!running||modal.open)return
   steer(game,d);tone(d?330:580,.06)
 }
 function keys(e){
   if(modal.open||e.repeat)return
   if(['ArrowLeft','ArrowRight','ArrowUp',' ','Escape'].includes(e.key)){
    if(e.key===' '&&e.target.matches('button')&&!running)return
    e.preventDefault()
    if(e.key==='Escape'||!running)toggle()
    else input(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0)
   }
 }
 function pause(){if(running)toggle()}
 startButton.onclick=launch.onclick=toggle
 pauseSnow=pause
 jump.onclick=()=>input(0)
 $('#tray').onpointerdown=e=>{const a=e.target.closest('[data-go]');if(a)input(Number(a.dataset.go))}
 $('#tray').onclick=e=>{if(e.detail===0&&e.target.dataset.go)input(+e.target.dataset.go)}
 b.onpointerdown=e=>{if(!running||!e.isPrimary)return;swipe=e.clientX;b.setPointerCapture(e.pointerId)}
 b.onpointerup=e=>{if(swipe==null)return;const dx=e.clientX-swipe;swipe=null;input(Math.abs(dx)>20?Math.sign(dx):0)}
 b.onpointercancel=()=>{swipe=null}
 window.addEventListener('keydown',keys)
 window.addEventListener('blur',pause)
 document.addEventListener('visibilitychange',pause)
 snowStop=()=>{
   running=false;cancelAnimationFrame(frame);rider.onload=null
   window.removeEventListener('keydown',keys)
   window.removeEventListener('blur',pause)
   document.removeEventListener('visibilitychange',pause)
   snowStop=()=>{};pauseSnow=()=>{}
 }
 rider.onload=paint;paint()
}
