// Screen recipes use stable component IDs and roles. Slots map to instance data.
export const catalog={
 screens:{
  U_Main:['主界面','home',['wallet','settings','hero','title','progress','play','dock']],
  U_Level:['关卡选择','grid',['heading','level','back']],
  U_Stage:['游戏内界面','game',['gamebar','field']],
  U_Pause:['暂停菜单','pause',['heading','resume','retry','back']],
  U_StageReward:['胜利结算','award',['heading','reward','next','back']],
  U_StageFail:['失败结算','flag',['heading','retry','back']],
  U_Task:['任务中心','list',['heading','task','back']],
  U_Shop:['商店','bag',['wallet','heading','product','back']],
  U_Aspect:['收藏图鉴','book',['heading','collection','back']],
  U_Settings:['设置','gear',['heading','toggle','back']],
  U_Hint:['退出确认','question',['heading','resume','back']],
  U_Toast:['消息提示','chat',['toast']]
 },
 components:{
  wallet:['资源栏','money-stone','balance'],settings:['设置入口',null,'openSettings'],
  hero:['主视觉','A.hero','artwork'],title:['游戏标题','b-title','title'],progress:['关卡进度','a-bar','completed'],
  play:['开始按钮','a-trib','play'],dock:['底部导航','dock','routes'],
  heading:['面板标题','c-title','screen'],level:['关卡卡片','xiang-card','level'],
  back:['返回按钮','i-b','back'],gamebar:['局内标题栏','m-name','level'],
  field:['玩法容器','M.field','game'],resume:['继续按钮','quit-continue','resume'],
  retry:['重试按钮','i-a','retry'],reward:['奖励条','j-xw','reward'],
  next:['下一关按钮','h-a','next'],task:['任务条目','c-r1','task'],
  product:['商品卡片','b-card','item'],collection:['收藏格','xiang-card','unlocked'],
  toggle:['设置开关',null,'settings'],toast:['消息条','toast','message']
 },
 skins:{
  ink:['云山剑境','灵石','法相','剑意试炼','#171837','#9b7cf8','#f5d99d','#f5e9cd'],
  grove:['蜜桃果园','果币','果实','果园派对','#226959','#51bd89','#ffca51','#fffcef'],
  blue:['星糖街区','星币','饮品','星糖冒险','#1539a2','#409dfa','#ffb825','#fff7de']
 },
 optional:['U_Task','U_Shop','U_Aspect'],
 defaults:{version:1,game:'arrows',skin:'ink',title:'',cta:'开始挑战',layout:'hero',levelStyle:'grid',button:'solid',navigation:'icons',wallet:true,progress:true,enabled:['U_Task','U_Shop','U_Aspect'],dim:true,muted:false,balance:300,bonus:50},
}
export function validateRecipe(input,games){
 const {defaults,optional,skins}=catalog
 if(!input||input.version!==1||!Object.hasOwn(games,input.game)||!Object.hasOwn(skins,input.skin))throw Error('请选择版本 1 的 ACM 界面方案')
 const result={...defaults}
 if(typeof input.game!=='string'||typeof input.skin!=='string')throw Error('玩法或皮肤名称无效')
 if(input.art){
  if(typeof input.art!=='string'||!/^data:image\/(png|webp|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(input.art))throw Error('主视觉文件无效')
  result.art=input.art
 }
 if(input.gold){
  if(typeof input.gold!=='string'||!/^#[0-9a-f]{6}$/i.test(input.gold))throw Error('强调色无效')
  result.gold=input.gold
 }
 if(input.variants){
  result.variants={}
  for(const [key,value] of Object.entries(input.variants)){
   if(!Object.hasOwn(catalog.components,key)||!['accent','quiet'].includes(value))throw Error('组件样式无效')
   result.variants[key]=value
  }
 }
 for(const key of Object.keys(defaults)){
  const v=input[key]
  if(typeof v!==typeof defaults[key])throw Error('配置字段错误 '+key)
  result[key]=v
 }
 for(const [key,values] of Object.entries({button:['solid','outline'],navigation:['icons','text'],layout:['hero','poster','compact'],levelStyle:['grid','list']})){
  if(!values.includes(input[key]))throw Error('未知样式 '+key)
 }
 if(!Array.isArray(result.enabled)||result.enabled.some(id=>!optional.includes(id)))throw Error('界面列表错误')
 result.enabled=[...new Set(result.enabled)]
 for(const key of ['balance','bonus'])if(!Number.isInteger(result[key])||result[key]<0||result[key]>999999)throw Error('数值范围 0–999999')
 if(result.title.length>16||!result.cta.trim()||result.cta.length>10)throw Error('请检查标题与按钮文字长度')
 return result
}
// Data is embedded as JSON, never as executable markup.
export function safeJSON(data){return JSON.stringify(data).replaceAll('<','\\u003c')}
export function demoPage(pack,input,preview=null,custom=''){
 const cfg=validateRecipe(input,pack.games)
 if(typeof custom!=='string')throw Error('自定义玩法应为 HTML 文本')
 const assets=Object.fromEntries(Object.entries(pack.assets).filter(([name])=>cfg.skin==='ink'||!name.endsWith('.png')))
 const payload={cfg,preview,assets,custom,gameName:pack.games[cfg.game],game:custom?'':pack.game.replace('solo="__ACM_GAME__"','solo="'+cfg.game+'"'),hud:pack.hud}
 return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>ACM Demo</title><style>${pack.css}</style></head><body><main></main><script type="module">const catalog=${safeJSON(catalog)},data=${safeJSON(payload)};\n${pack.runtime}\n<\/script></body></html>`
}
