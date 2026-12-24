import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {catalog,safeJSON,demoPage} from './catalog.mjs'

const dir=dirname(fileURLToPath(import.meta.url))
const read=f=>readFileSync(resolve(dir,f),'utf8')
export function buildStudio(root,modes,game,recipe){
 if(!game.includes('solo="__ACM_GAME__"'))throw Error('Missing game adapter')
 const games=Object.fromEntries(Object.entries(modes).map(([id,v])=>[id,v[1]||v[0]]))
 const assets={}
 for(const f of readdirSync(resolve(dir,'assets'))){
  if(!/\.(png|svg)$/.test(f))continue
  assets[f]='data:image/'+(f.endsWith('png')?'png':'svg+xml')+';base64,'+readFileSync(resolve(dir,'assets',f)).toString('base64')
 }
 const ref=JSON.parse(read('reference/UI节点.json'))
 const refs=Object.entries(ref.UIItems).map(([path,item])=>({...item,path,uses:Object.values(ref.UIForms).filter(nodes=>nodes.some(n=>n.prefab===path)).map(nodes=>nodes[0].label)}))
 const forms=Object.entries(ref.UIForms).map(([id,nodes])=>({id,label:nodes[0].label,nodes:nodes.length,items:[...new Set(nodes.map(n=>n.template).filter(Boolean))]}))
 const pack={game,games,assets,hud:read('hud.css'),css:read('demo.css'),runtime:read('runtime.mjs')}
 const editor=read('reference/ui_proto_v2.1.html').replace('</head>',()=>'<style>'+read('templates.css')+'</style></head>')
 const code=read('catalog.mjs').replace(/^export /gm,'')+'\nconst editorHTML='+safeJSON(editor)+';\nconst pack='+safeJSON(pack)+',refs='+safeJSON(refs)+',forms='+safeJSON(forms)+';\n'+read('studio.mjs')
 const page=read('studio.html').replace('/*style*/',()=>read('studio.css')).replace('/*app*/',()=>code)
 writeFileSync(resolve(root,'ui-studio.html'),page)
 const out=resolve(root,'Runtime','ui-kit')
 mkdirSync(out,{recursive:true})
 if(recipe){
  const saved=JSON.parse(readFileSync(recipe,'utf8').replace(/^\uFEFF/,''))
  const target=resolve(out,'demo.html')
  writeFileSync(target,demoPage(pack,saved.recipe,null,saved.custom))
  console.log(target)
 }
 for(const skin of Object.keys(catalog.skins)){
  writeFileSync(resolve(out,skin+'.html'),demoPage(pack,{...catalog.defaults,skin,game:{ink:'arrows',grove:'merge',blue:'cooler'}[skin]}))
 }
 console.log('界面工坊 ui-studio.html + Runtime/ui-kit')
}
