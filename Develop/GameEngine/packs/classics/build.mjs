import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,dirname} from 'node:path'
import {colors} from '../../../Resource/AssetLib/游戏素材/pixel-flow-like/Snapshot/src/levels.js'
import {buildStudio} from '../../ui-kit/build.mjs'
const dir=dirname(fileURLToPath(import.meta.url))
const root=resolve(dir,'../../../..')
const read=name=>readFileSync(resolve(dir,name),'utf8')
const modes={cooler:['饮料柜','冰柜大作战','便利店','饮料订单'],water:['倒水分类','彩虹倒水'],flowers:['花朵分类','花园串串'],cats:['猫咪逻辑推理','猫咪领地'],mahjong:['麻将配对消除','竹林对对碰'],room:['房间整理寻物','暖屋收纳'],sled:['雪橇滑行跑酷','雪山冲刺'],bus:['巴士停车场'],yarn:['毛线轨道消除','毛线绕绕'],blocks:['方块拼图消除','方块拼消'],gates:['彩色方块出逃','彩块出逃'],merge:['二合','果园二合'],match:['三消','缤纷三消'],stack:['叠层三消','叠叠果篮','羊了个羊like'],arrows:['箭头','箭头出逃']}
const recipe=process.argv[2]==='--recipe'?process.argv[3]:null
if(process.argv[2]==='--recipe'&&!recipe)throw Error('请指定 .acm.json 文件路径')
const request=recipe?'':process.argv.slice(2).join(' ').trim().toLowerCase()
const selected=Object.keys(modes).find(key=>key===request||modes[key].includes(request))
if(request&&!selected&&request!=='--all')throw Error('本地玩法包未匹配。可选饮料柜、倒水分类、花朵分类、猫咪逻辑推理、麻将配对消除、房间整理寻物、雪橇滑行跑酷、巴士停车场、毛线绕绕、方块拼消、彩块出逃、二合、三消、叠层三消、箭头。其他需求请从控制台进入小游戏开发流。')
// Use the same offline JS as the tested modules. Scope the snapshot to keep
// its palette and item names separate from the arcade UI.
const inline=f=>read(f).replace(/^import .*$/gm,'').replace(/^export /gm,'')
const pixel='../../../Resource/AssetLib/游戏素材/pixel-flow-like/Snapshot/src/'
const loom='const {Game,track,LAP,START}=(()=>{\n'+inline(pixel+'levels.js')+'\n'+inline(pixel+'game.js')+'\nreturn {Game,track,LAP,START}})()'
const library='/* '+read('vendor/three.LICENSE.txt')+' */\n'+read('vendor/three.min.js')
const js=[library,loom,...['rules.mjs','playset.mjs','art.mjs','pack-view.mjs','garden.mjs','garden-art.mjs','garden-view.mjs','snow.mjs','diorama.mjs','models.mjs','ski3d.mjs','cooler.mjs','cooler-art.mjs','cooler-view.mjs','cooler3d.mjs','app.mjs'].map(inline)].join('\n')
function gamePage(id){
const title=modes[id]?.[1]??modes[id]?.[0]??'果园游乐社'
const page=`<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title} · MiniGame2</title><link rel="icon" href="data:,">
<style>${read('style.css')}${read('pack.css')}${read('garden.css')}${read('diorama.css')}${read('cooler.css')}</style></head>
<body><main></main><dialog class="modal"></dialog><script type="module">
const colors=${JSON.stringify(colors)},solo=${JSON.stringify(id||null)}
const pixelBase="Develop/Resource/AssetLib/游戏素材/pixel-flow-like/Snapshot/"
${js}
</script></body></html>`
return page.replace(/\r\n/g,'\n')
}
for(const id of request==='--all'?[null,...Object.keys(modes)]:[selected]){
const output=id?resolve(root,'Runtime','classics',id,'game.html'):resolve(root,'index.html')
mkdirSync(dirname(output),{recursive:true})
writeFileSync(output,gamePage(id))
console.log(output)
if(!id)buildStudio(root,modes,gamePage('__ACM_GAME__'),recipe)
}
