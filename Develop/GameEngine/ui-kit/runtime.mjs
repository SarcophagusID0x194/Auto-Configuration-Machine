const {cfg,preview,assets,custom,gameName,game,hud}=data
const {screens,components}=catalog
const [,currency,collectName,defaultTitle,bg,accent,gold,paper]=catalog.skins[cfg.skin]
const title=cfg.title.trim()||defaultTitle
const main=document.querySelector('main'),root=document.documentElement
document.title=title
root.dataset.skin=cfg.skin
root.dataset.button=cfg.button
root.style.cssText='--base:'+bg+';--accent:'+accent+';--gold:'+(cfg.gold||gold)+';--paper:'+paper
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const image=(file,cls='')=>'<img alt="" class="'+cls+'" src="'+assets[file]+'">'
const icons={U_Level:'blade',U_Task:'fu',U_Aspect:'xiang',U_Shop:'ingot',U_Settings:'core'}
const icon=id=>image((icons[id]||id)+'.svg','glyph')
const names={U_Level:'选关',U_Task:'任务',U_Aspect:collectName,U_Shop:'商店'}
const state={level:1,done:new Set(),paid:new Set(),owned:new Set(),money:cfg.balance,dim:cfg.dim,muted:cfg.muted,moves:0}
let active='',modal='',timeout,gameFrame
function notify(){
 if(preview)parent.postMessage({type:'acm:screen',id:modal||active},'*')
}
function node(key,html,action='',cls=''){
 const [name,source,binding]=components[key],tag=action?'button':'div'
 const template=key==='level'?cfg.levelStyle:key==='play'?cfg.button:key==='dock'?cfg.navigation:'default'
 return `<${tag} class="part ${key} ${cls}" data-item="${key}" data-template="${template}" data-variant="${cfg.variants?.[key]||'default'}" data-source="${source||''}" data-bind="${binding}" ${action?'data-act="'+action+'"':''}>${html}</${tag}>`
}
const total=custom?1:5
const available=()=>Array.from({length:total},(_,i)=>i+1).find(i=>!state.done.has(i))||1
const wallet=()=>node('wallet',icon('stone')+'<b>'+state.money+'</b> '+currency)
const homeBtn=()=>node('back','返回主页','home','minor')
const heading=t=>node('heading',esc(t))
const smallButton=(label,action)=>'<button class="mini" data-act="'+action+'">'+esc(label)+'</button>'
const sceneArt=()=>'<div class="scenery"><div class="moon"></div>'+
 (cfg.skin==='ink'?image('bg-cloud.png','cloud')+image('bg-mountain.png','mountains'):'<div class="hill"></div><div class="hill rear"></div>')+'</div>'
function trinket(i){
 if(cfg.skin==='ink')return image('dharma-'+['sword','antler','orb','lantern','axe'][i%5]+'.png')
 const c=['#ff556b','#90dc39','#9865e7','#ff9324','#1accca'][i%5]
 const face='<g fill="#41203e"><ellipse cx="49" cy="64" rx="3" ry="5"/><ellipse cx="71" cy="64" rx="3" ry="5"/><path d="M55 69Q60 76 65 69" stroke="#41203e" stroke-width="3" fill="none" stroke-linecap="round"/></g>'
 const fruit='<path fill="#4cbd46" stroke="#156452" stroke-width="3" d="M59 29Q58 0 91 8Q91 31 59 29Z"/><path d="M60 31Q3 14 18 77Q29 115 60 104Q93 114 102 74Q115 16 60 31Z" fill="'+c+'" stroke="#883253" stroke-width="4"/><ellipse cx="37" cy="50" rx="10" ry="6" fill="white" opacity=".67" transform="rotate(-40 37 50)"/>'
 const drink='<path d="M63 32L76 8H95" fill="none" stroke="#ffcf31" stroke-width="8" stroke-linecap="round"/><path d="M26 36H94L84 107H36Z" fill="'+c+'" stroke="#292d70" stroke-width="5"/><rect x="21" y="25" width="78" height="18" rx="9" fill="#fff5de" stroke="#292d70" stroke-width="4"/><path fill="#fff" opacity=".55" d="M35 46H44L49 101H42Z"/>'
 return '<svg viewBox="0 0 120 120">'+(cfg.skin==='grove'?fruit:drink)+face+'</svg>'
}
function hero(){
 const art=cfg.art?'<img alt="" class="portrait" src="'+cfg.art+'">':cfg.skin==='ink'?image('cultivator.png','portrait'):'<div class="mascot">'+[1,3,0].map(trinket).join('')+'</div>'
 return node('hero','<div class="halo"></div>'+art)
}
function dock(){
 return node('dock',['U_Level',...cfg.enabled].map(id=>'<button data-act="'+id+'">'+(cfg.navigation==='icons'?icon(id):'')+names[id]+'</button>').join(''))
}
function lobby(){
 const buttons=node('play',esc(cfg.cta),'play','cta')
 const logo=node('title','<h1 style="font-size:'+Math.min(11,83/Math.max(1,Array.from(title).length))+'cqw">'+esc(title)+'</h1><p>✦　'+esc(custom?'自定义玩法':gameName)+'　✦</p>')
 const progress=cfg.progress?node('progress','<div>第 '+available()+' 关 <span>已通关 '+state.done.size+' / '+total+'</span></div><meter min="0" max="'+total+'" value="'+state.done.size+'"></meter>'):''
 return sceneArt()+'<header>'+(cfg.wallet?wallet():'<div></div>')+node('settings','⚙','U_Settings')+'</header>'+
 '<section class="landing '+cfg.layout+'">'+logo+hero()+'<div class="launch">'+progress+buttons+'</div></section>'+dock()
}
function levels(){
 return '<section class="levels '+cfg.levelStyle+'">'+Array.from({length:total},(_,j)=>{
  const i=j+1,won=state.done.has(i)
  return node('level',trinket(j)+'<b>第 '+i+' 关</b><small>'+(won?'★ 已通关':i===available()?'当前关卡':'可挑战')+'</small>','level:'+i,i===available()?'current':'')
 }).join('')+'</section>'
}
function tasks(){
 return [1,3,5].filter(n=>n<=total).map(n=>node('task','<div>通关 '+n+' 个关卡<small>'+Math.min(n,state.done.size)+' / '+n+'　·　奖励 '+n*30+' '+currency+'</small></div>'+smallButton(state.paid.has(n)?'已领取':state.done.size>=n?'领取':'去挑战','claim:'+n),'','line')).join('')
}
function goods(shop){
 return '<div class="shelf">'+Array.from({length:5},(_,i)=>{
  const id=i+1,owned=state.owned.has(id)
  return node(shop?'product':'collection',trinket(i)+'<b>'+collectName+' · '+['壹','贰','叁','肆','伍'][i]+'</b>'+(shop?smallButton(owned?'已拥有':(id*25)+' '+currency,'buy:'+id):'<small>'+(owned?'已收集':'未获得')+'</small>'),'',owned?'owned':'')
 }).join('')+'</div>'
}
function sheet(id){
 const isWin=id==='U_StageReward',result=isWin||id==='U_StageFail'
 let content=''
 if(id==='U_Level')content=levels()
 else if(id==='U_Settings')content=['muted','dim'].filter(k=>!custom||k==='muted').map(k=>node('toggle',(k==='dim'?'默认视图':'界面音效')+smallButton(k==='dim'?(state.dim?'3D':'2D'):(state.muted?'关闭':'开启'),'switch:'+k),'','line')).join('')
 else if(id==='U_Task')content=tasks()
 else if(id==='U_Shop'||id==='U_Aspect')content=goods(id==='U_Shop')+(id==='U_Aspect'&&cfg.enabled.includes('U_Shop')?smallButton('去商店','U_Shop'):'')
 else if(result){
  content='<div class="prize">'+trinket(state.level-1)+'</div><p>第 '+state.level+' 关 · '+state.moves+' 次操作</p>'+
   (isWin?node('reward',icon('stone')+currency+' +'+cfg.bonus)+node('next',state.level===total?'再次挑战':'下一关','next','cta'):node('retry','重新挑战','retry','cta'))
 }
 return sceneArt()+'<article>'+(id==='U_Shop'?wallet():'')+heading(result?(isWin?'挑战成功':'挑战失败'):screens[id][0])+content+homeBtn()+'</article>'
}
function popup(id){
 modal=id
 const ask=id==='U_Hint'
 document.querySelector('.overlay')?.remove()
 main.insertAdjacentHTML('beforeend','<div class="overlay" data-form="'+id+'"><article>'+heading(ask?'确认退出本局？':'已暂停')+
  (ask?'<p>退出后，本关将重新开始。</p>':'')+node('resume','继续游戏','resume','cta')+
  (ask?'':node('retry','重新开始','retry','minor'))+node('back',ask?'确认退出':'退出本局',ask?'home':'U_Hint','minor')+'</article></div>')
 gameFrame?.contentWindow.postMessage({type:'acm:pause'},'*')
 if(gameFrame)gameFrame.inert=true
 notify()
}
function toast(text){
 clearTimeout(timeout)
 main.querySelector('.toast')?.remove()
 main.insertAdjacentHTML('beforeend',node('toast',esc(text)))
 timeout=setTimeout(()=>main.querySelector('.toast')?.remove(),1800)
}
function launch(){
 main.innerHTML=node('gamebar','<button data-act="U_Pause" aria-label="暂停">Ⅱ</button><b>'+esc(title)+'</b><button data-act="U_Hint">退出</button>')+
 node('field','<iframe title="游戏" sandbox="allow-scripts"></iframe>')
 gameFrame=main.querySelector('iframe')
 const launch=JSON.stringify({level:state.level,muted:state.muted,dim:state.dim})
 gameFrame.srcdoc=custom||game.replace('</head>',()=>'<style>'+hud+'</style><script>window.acmLaunch='+launch+';document.documentElement.dataset.skin="'+cfg.skin+'"<\/script></head>')
 gameFrame.onload=()=>gameFrame?.contentWindow.postMessage({type:'acm:start',level:state.level,skin:cfg.skin,muted:state.muted},'*')
}
function page(id){
 modal='';gameFrame=null;active=id
 main.dataset.form=id
 main.className='Frame'
 if(id==='U_Stage')launch()
 else main.innerHTML=id==='U_Main'?lobby():sheet(id)
 main.scrollTop=0
 notify()
}
function sound(){
 if(state.muted||!window.AudioContext)return
 try{
  sound.ctx??=new AudioContext()
  const c=sound.ctx,o=c.createOscillator(),v=c.createGain()
  o.frequency.value=630;v.gain.setValueAtTime(.045,c.currentTime);v.gain.exponentialRampToValueAtTime(.001,c.currentTime+.11)
  o.connect(v);v.connect(c.destination);o.start();o.stop(c.currentTime+.12)
 }catch{}
}
main.onclick=e=>{
 const act=e.target.closest('button')?.dataset.act
 if(!act)return
 sound()
 const [action,n]=act.split(':'),i=Number(n)
 if(action==='home')page('U_Main')
 else if(action==='resume'){
  modal='';main.querySelector('.overlay')?.remove();gameFrame.inert=false
  gameFrame.contentWindow.postMessage({type:'acm:resume'},'*');notify()
 }else if(action==='U_Pause'||action==='U_Hint')popup(action)
 else if(action.startsWith('U_'))page(action)
 else if(['play','level','next','retry'].includes(action)){
  if(action==='play')state.level=available()
  if(action==='level')state.level=i
  if(action==='next'&&state.level<total)state.level++
  page('U_Stage')
 }else if(action==='switch'){
  state[n]=!state[n];page(active)
 }else if(action==='buy'){
  if(state.owned.has(i))return toast('已拥有该藏品')
  if(state.money<i*25)return toast(currency+'不足，通关可获得奖励')
  state.money-=i*25;state.owned.add(i);page(active);toast('已加入收藏')
 }else if(action==='claim'){
  if(state.paid.has(i))return toast('奖励已领取')
  if(state.done.size<i)return page('U_Level')
  state.money+=i*30;state.paid.add(i);page(active);toast('领取成功')
 }
}
window.addEventListener('message',e=>{
 if(preview&&e.source===parent&&e.data?.type==='acm:clear-focus'){
  for(const item of main.querySelectorAll('.highlight'))item.classList.remove('highlight')
  return
 }
 if(!gameFrame||e.source!==gameFrame.contentWindow||active!=='U_Stage')return
 const msg=e.data
 if(msg?.type==='acm:menu')return popup('U_Pause')
 if(msg?.type!=='acm:result'||typeof msg.win!=='boolean')return
 state.moves=Number.isSafeInteger(msg.moves)?msg.moves:0
 if(msg.win){state.done.add(state.level);state.money+=cfg.bonus}
 page(msg.win?'U_StageReward':'U_StageFail')
})
if(['U_Pause','U_Hint'].includes(preview)){page('U_Stage');popup(preview)}
else if(preview==='U_Toast'){page('U_Main');toast('已加入收藏')}
else page(preview||'U_Main')
const focus=document.body.dataset.focus
if(focus)for(const item of main.querySelectorAll('[data-item]'))if(item.dataset.item===focus)item.classList.add('highlight')
