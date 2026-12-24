const $=q=>document.querySelector(q)
const {screens,components,skins,defaults,optional}=catalog
const icons={
 home:'M3 11 12 3 21 11V21H15V14H9V21H3Z',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 game:'M7 6h10q3 0 4 5l1 7q-1 4-6-1H8q-5 5-6 1l1-7q1-5 4-5ZM6 12h4m-2-2v4m7-1h.1m2-2h.1',
 pause:'M4 3h5v18H4zM15 3h5v18h-5z',award:'M6 3h12v5a6 6 0 1 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 2v6m-5 1h10',
 flag:'M5 21V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0',list:'M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2',
 bag:'M4 8h16l1 13H3zM8 10V7a4 4 0 0 1 8 0v3',book:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5Q16 3 12 6v15',
 gear:'M12 2l2 3 4-.1 1 4 3 3-3 3-1 4-4-.1-2 3-2-3-4 .1-1-4-3-3 3-3 1-4 4 .1zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 question:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.1',
 chat:'M3 4h18v13H10l-6 4v-4H3zM7 9h10m-10 4h5',export:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
 custom:'M12 4v16M4 12h16',save:'M4 3h13l4 4v14H3V3h1M8 4v5h8V4M7 20v-7h10v7',
 load:'M2 20V4h7l3 3h9v4M2 20h17l3-9H5Z',full:'M4 9V4h5M15 4h5v5M4 15v5h5m6 0h5v-5',
 part:'M12 2 22 7v10l-10 5-10-5V7zM2 7l10 5 10-5m-10 5v10'
}
const sym=name=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'
for(const id of ['save','load','export','custom','full','reference'])$('#'+id).insertAdjacentHTML('afterbegin',sym(id==='reference'?'book':id))
const html=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let cfg=structuredClone(defaults),active='U_Main',tab='screens',custom='',customName='',timer,renderTimer,small=false,selected=''
const remember='acm.kit.recipe.v1'
try{
 const last=JSON.parse(localStorage.getItem(remember))
 if(last)cfg=validateRecipe(last,pack.games)
}catch{}
function status(msg){
 const box=$('#status');box.textContent=msg;box.hidden=false
 clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,3000)
}
function enabled(id){return !optional.includes(id)||cfg.enabled.includes(id)}
function setTitle(){
 $('#crumb').innerHTML='<b>'+screens[active][0]+'</b> <span>/</span> '+(custom?html(customName):pack.games[cfg.game])
}
const labels={wallet:'资源栏',progress:'进度条',dim:'默认 3D',muted:'默认静音'}
function library(){
 const entries=Object.entries(screens)
 if(tab==='screens'){
  $('#library').innerHTML=entries.map(([id,[label,ico]],i)=>
  (i===0?'<h4>核心流程</h4>':i===6?'<h4>扩展与通用</h4>':'')+
  `<button class="row ${active===id?'selected':''}" data-page="${id}">${sym(ico)}${label}<small>${!enabled(id)?'未启用':active===id?'●':'›'}</small></button>`).join('')
 }else{
  $('#library').innerHTML='<h4>通用组件 · '+Object.keys(components).length+'</h4>'+Object.entries(components).map(([id,[name,ref,binding]])=>{
   const parent=entries.find(([,v])=>v[2].includes(id))[0]
   return `<button class="row" data-component="${id}" data-page="${parent}">${sym('part')}<span>${name}<em>${binding}</em></span><small>›</small></button>`
  }).join('')
 }
 setTitle()
}
function controls(){
 $('#restoreArt').hidden=!cfg.art
 $('#gold').value=cfg.gold||skins[cfg.skin][6]
 $('#game').innerHTML=Object.entries(pack.games).map(([id,t])=>'<option value="'+id+'">'+t+'</option>').join('')+(custom?'<option value="custom">'+html(customName)+'</option>':'')
 $('#game').value=custom?'custom':cfg.game
 $('#skins').innerHTML=Object.entries(skins).map(([key,[name,,,title,bg,c,g]])=>
 `<button class="skin ${key} ${cfg.skin===key?'selected':''}" data-skin="${key}" aria-pressed="${cfg.skin===key}"><span style="background:linear-gradient(140deg,${bg},${c})">${key==='ink'?'<img src="'+pack.assets['cultivator.png']+'" alt="">':key==='blue'?'<i>★</i>':'<i>❀</i>'}</span>${name}</button>`).join('')
 $('[data-key=title]').placeholder=skins[cfg.skin][3]
 for(const el of document.querySelectorAll('.fields [data-key]'))el.value=cfg[el.dataset.key]
 const opt=(key,label,checked,kind)=>`<label class="opt">${label}<input type="checkbox" data-${kind}="${key}" ${checked?'checked':''}></label>`
 $('#optional').innerHTML=optional.map(id=>opt(id,screens[id][0],enabled(id),'route')).join('')
 $('#options').innerHTML=Object.entries(labels).filter(([k])=>!custom||k!=='dim').map(([key,label])=>opt(key,label,cfg[key],'key')).join('')
 for(const b of document.querySelectorAll('[data-preset]'))b.classList.toggle('selected',cfg.enabled.length===(b.dataset.preset==='full'?3:0))
 library()
}
function inspect(){
 const panel=$('#inspector')
 panel.hidden=!selected
 if(!selected){panel.innerHTML='';return}
 const [label,id,binding]=components[selected]
 const ref=refs.find(o=>o.template===id)
 const uses=Object.keys(screens).filter(key=>screens[key][2].includes(selected))
 panel.innerHTML='<b>'+label+'</b>　<code>'+binding+'</code><div>'+
  (ref?'原型参考 · '+html(ref.label)+'<br>'+html(ref.path)+'<br><button data-editor="comps" data-original="'+html(id)+'">查看原版组件 ↗</button>':'ACM 通用控件')+'</div>'+
  uses.map(key=>'<button data-page="'+key+'" data-component="'+selected+'">'+screens[key][0]+'</button>').join('')+
  '<select id="variant" aria-label="组件样式"><option value="">跟随皮肤</option><option value="accent">强调描边</option><option value="quiet">轻质底板</option></select>'
 $('#variant').value=cfg.variants?.[selected]||''
 $('#variant').onchange=e=>{
  cfg.variants??={}
  if(e.target.value)cfg.variants[selected]=e.target.value
  else delete cfg.variants[selected]
  render()
 }
 $('.right').scrollTop=0
}
function render(focus=selected){
 clearTimeout(renderTimer)
 if(!enabled(active))active='U_Main'
 try{
  const frame=$('#preview')
  frame.srcdoc=demoPage(pack,cfg,active,custom).replace('<body>',()=>'<body data-focus="'+focus+'">')
  try{localStorage.setItem(remember,JSON.stringify(cfg))}catch{status('本机存储空间不足，请用保存方案保留更改')}
  library()
 }catch(e){status(e.message)}
}
function changeRoutes(ids){cfg.enabled=optional.filter(k=>ids.includes(k));controls();render()}
function resize(){
 const desk=$('#desk'),w=small?360:390,h=small?720:844
 const scale=Math.min((desk.clientWidth-28)/(w+16),(desk.clientHeight-24)/(h+16),1.25)
 const phone=$('#phone')
 phone.style.width=Math.floor(w*scale)+'px';phone.style.height=Math.floor(h*scale)+'px'
 phone.style.transform='translate(-50%,-50%)'
 $('#size').textContent=small?'18 : 9 竖屏 ⇄':'19.5 : 9 竖屏 ⇄'
}
new ResizeObserver(resize).observe($('#desk'))
$('#size').onclick=()=>{small=!small;resize()}
$('#full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await $('#preview').requestFullscreen()}
 catch{status('当前浏览器不允许全屏，可导出后打开试玩')}
}
function deselect(){
 if(selected)$('#preview').contentWindow.postMessage({type:'acm:clear-focus'},'*')
 selected='';inspect()
}
$('#resetPage').onclick=()=>{deselect();active='U_Main';render()}
$('#reset').onclick=()=>{deselect();cfg=structuredClone(defaults);active='U_Main';custom=customName='';controls();render()}
$('#game').onchange=e=>{deselect();cfg.game=e.target.value;custom=customName='';active='U_Main';controls();render()}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 const {page,component,skin,preset,tab:t}=b.dataset
 if(t){
  tab=t;deselect()
  for(const item of document.querySelectorAll('[data-tab]'))item.classList.toggle('selected',item===b)
  library();$('#library').scrollTop=0
 }
 if(page){
  if(!enabled(page)){status('已将'+screens[page][0]+'加入方案');cfg.enabled.push(page);controls()}
  selected=component||''
  inspect()
  active=page;render()
  if(component&&((['wallet','progress'].includes(component)&&!cfg[component])||(component==='hero'&&cfg.layout==='compact')))status('当前方案已隐藏这个组件')
 }
 if(skin){cfg.skin=skin;delete cfg.gold;controls();render()}
 if(preset)changeRoutes(preset==='full'?optional:[])
})
document.addEventListener('change',e=>{
 const el=e.target,{key,route}=el.dataset
 if(route)changeRoutes([...document.querySelectorAll('[data-route]:checked')].map(n=>n.dataset.route))
 if(key){
  if(el.type==='checkbox')cfg[key]=el.checked
  else if(el.type==='number')el.value=cfg[key]=Math.min(999999,Math.max(0,Math.floor(Number(el.value))))
  else if(key==='cta'&&!el.value.trim())el.value=cfg.cta=defaults.cta
  else cfg[key]=el.value
  render()
 }
})
document.addEventListener('input',e=>{
 const el=e.target,key=el.dataset.key
 if(!['title','cta'].includes(key)||e.isComposing)return
 cfg[key]=el.value||defaults[key]
 clearTimeout(renderTimer);renderTimer=setTimeout(()=>render(),240)
})
window.addEventListener('message',e=>{
 if(e.source===$('#preview').contentWindow&&e.data?.type==='acm:screen'&&Object.hasOwn(screens,e.data.id)){
  active=e.data.id;library()
 }
})
function download(data,type,extension){
 const link=document.createElement('a')
 link.download=(cfg.title.trim()||skins[cfg.skin][3]).replace(/[^\p{L}\p{N} _-]/gu,'_')+extension
 link.href=URL.createObjectURL(new Blob([data],{type}));link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
$('#save').onclick=()=>{
 download(JSON.stringify({recipe:cfg,custom,customName},null,2),'application/json','.acm.json')
 status('已生成方案文件，可在工坊重新导入')
}
$('#export').onclick=()=>{
 download(demoPage(pack,cfg,null,custom),'text/html;charset=utf-8','.html')
 status('已生成单文件 Demo，打开即可试玩')
}
$('#load').onclick=()=>$('#importRecipe').click()
$('#saveSkin').onclick=()=>{
 const {skin,art,gold,button,navigation,variants}=cfg
 download(JSON.stringify({type:'acm.skin.v1',skin,art,gold,button,navigation,variants},null,2),'application/json','.skin.json')
}
$('#loadSkin').onclick=()=>$('#skinFile').click()
$('#skinFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
  const {type,skin,art,gold,button,navigation,variants}=JSON.parse(await file.text())
  if(type!=='acm.skin.v1')throw Error('请选择 .skin.json 文件')
  cfg=validateRecipe({...cfg,skin,art,gold,button,navigation,variants},pack.games)
  deselect();controls();render();status('已套用皮肤，玩法与界面组合保持不变')
 }catch(err){status(err.message)}
}
$('#custom').onclick=()=>$('#importGame').click()
async function importFile(e){
 const el=e.target,file=el.files[0];el.value=''
 if(!file)return
 try{
  const text=await file.text()
  if(el.id==='importGame'){
   if(!/\.html?$/i.test(file.name))throw Error('请选择单文件 HTML')
   custom=text;customName=file.name
   status('已嵌入小游戏。自动结算需接入 acm:result 事件')
  }else{
   const saved=JSON.parse(text)
   if(typeof saved.custom!=='string'||typeof saved.customName!=='string')throw Error('方案文件格式不正确')
   cfg=validateRecipe(saved.recipe,pack.games);custom=saved.custom;customName=saved.customName
  }
  deselect();active='U_Main';controls();render()
 }catch(err){status('导入失败 · '+err.message)}
}
$('#importGame').onchange=$('#importRecipe').onchange=importFile
function search(){
 const term=$('#search').value.toLowerCase().trim()
 const match=o=>JSON.stringify(o).toLowerCase().includes(term)
 const f=forms.filter(match),r=refs.filter(match)
 $('#results').innerHTML='<h3>原型界面 · '+f.length+'</h3>'+f.map(o=>'<details><summary>'+html(o.label)+'　'+o.id+' · '+o.nodes+' 个节点</summary>'+html(o.items.join(' · '))+'</details>').join('')+
 '<h3>原型组件及样式 · '+r.length+'</h3>'+r.map(o=>'<details><summary>'+html(o.label)+'　'+html(o.template)+'</summary>'+html(o.path)+'<br>'+o.size.join(' × ')+'<br>控件　'+html(o.controls.map(c=>c.label+' / '+c.slot).join('，'))+'<br>用于　'+html(o.uses.join('，'))+'</details>').join('')
}
$('#reference').onclick=()=>{search();$('#source').showModal()}
const deskDialog=$('#templateDesk'),editorFrame=$('#templateFrame')
function openTemplates(section,original){
 deskDialog.showModal()
 function selectSection(){
  const doc=editorFrame.contentDocument
  if(!doc.body.classList.contains('tuning'))doc.querySelector('#bTune').click()
  doc.querySelector('[data-cat=tpl]').click()
  doc.querySelector('[data-sub='+section+']').click()
  const cards=doc.querySelectorAll('#tplCompList .tpl-card')
  if(section==='comps'){
   const target=original&&Array.from(cards).find(card=>card.dataset.tag===original||card.dataset.merged?.split(',').includes(original))
   const current=target||doc.querySelector('#tplCompList .tpl-card.on')||cards[0]
   const variant=target&&Array.from(target.querySelectorAll('[data-comp]')).find(b=>b.dataset.comp===original)
   ;(variant||current)?.click()
   current?.scrollIntoView({block:'nearest'})
  }
  editorFrame.contentWindow.dispatchEvent(new Event('resize'))
 }
 if(editorFrame.contentDocument?.querySelector('#tCats'))selectSection()
 else{
  editorFrame.onload=()=>{
   editorFrame.onload=null
   const doc=editorFrame.contentDocument
   const fitCanvas=()=>{
    if(!deskDialog.open||!doc.body.classList.contains('tuning'))return
    const left=doc.querySelector('#tune').offsetWidth
    doc.body.style.setProperty('--left',left+'px')
    const scale=Math.min((doc.querySelector('#app').clientWidth-12)/1080,(editorFrame.clientHeight-96)/1920)
    if(scale<=0)return
    doc.querySelector('#stage').style.transform='scale('+scale+')'
    Object.assign(doc.querySelector('#fit').style,{width:1080*scale+'px',height:1920*scale+'px'})
   }
   new ResizeObserver(fitCanvas).observe(doc.querySelector('#tune'))
   editorFrame.contentWindow.addEventListener('resize',fitCanvas)
   selectSection()
  }
  editorFrame.srcdoc=editorHTML
 }
}
document.addEventListener('click',e=>{
 const entry=e.target.closest('[data-editor]')
 if(entry)openTemplates(entry.dataset.editor,entry.dataset.original)
})
$('#templates').insertAdjacentHTML('afterbegin',sym('grid'))
$('#backStudio').onclick=()=>deskDialog.close()
$('#templateIndex').onclick=$('#reference').onclick
$('#dismiss').onclick=()=>$('#source').close()
$('#search').oninput=search
$('#cover').onclick=()=>$('#art').click()
$('#restoreArt').onclick=()=>{delete cfg.art;controls();render()}
$('#art').onchange=e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 if(!['image/jpeg','image/webp','image/png'].includes(file.type))return status('请使用 PNG、JPEG 或 WebP')
 const reader=new FileReader()
 reader.onload=()=>{
  const img=new Image()
  img.onload=()=>{cfg.art=reader.result;cfg.layout='hero';active='U_Main';controls();render()}
  img.onerror=()=>status('图片无法解码')
  img.src=reader.result
 }
 reader.readAsDataURL(file)
}
$('#gold').onchange=e=>{cfg.gold=e.target.value;render()}
$('#resetGold').onclick=()=>{delete cfg.gold;controls();render()}
controls();render()
function openLinkedTemplate(){
 if(deskDialog.open)return
 if(location.hash==='#templates')openTemplates('screens')
 if(location.hash==='#components')openTemplates('comps')
}
window.addEventListener('hashchange',openLinkedTemplate)
openLinkedTemplate()
