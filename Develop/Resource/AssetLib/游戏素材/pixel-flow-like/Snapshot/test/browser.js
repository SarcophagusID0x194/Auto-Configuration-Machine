import puppeteer from 'puppeteer-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {Game} from '../src/game.js'

// Choose a legal sequence from board visibility without accessing browser game state.
function plan(){
  const g=new Game(0), actions=[]
  while(g.status==='play'&&actions.length<200){
    const scores={}
    for(const r of g.rays){
      for(let j=0;j<g.n;j++){
        const c=g.cells[r.start+j*r.inc]
        if(c){scores[c]=(scores[c]||0)+1;break}
      }
    }
    const weights=g.bench.concat(g.lanes.map(l=>l[0])).map((b,i)=>
      b&&scores[b.c]?scores[b.c]+(i<5?100:0):0)
    const i=weights.indexOf(Math.max(...weights))
    actions.push(i<5?'#slots button:nth-child('+(i+1)+')':'.lane:nth-child('+(i-4)+') button')
    assert.ok(g.launch(i<5?'bench':'lane',i%5))
    g.tick(6)
  }
  assert.equal(g.status,'won')
  return actions
}
const browser=await puppeteer.launch({
  executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless:true,args:['--no-first-run']
})
try{
  const actions=plan()
  for(const [fallback,mobile] of [[false,false],[false,true],[true,true]]){
    const context=await browser.createBrowserContext()
    const page=await context.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.setViewport(mobile?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1280,height:720})
    await page.evaluateOnNewDocument(flat=>{
      if(flat){
        const context=HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext=function(type,...args){
          return type==='webgl2'?null:context.call(this,type,...args)
        }
      }
      let now=0, next
      window.requestAnimationFrame=fn=>{next=fn;return 1}
      window.advance=()=>{
        let iterations=0
        now=Math.max(now,performance.now())
        while(next&&iterations++<80){
          const fn=next
          next=null
          fn(now+=67)
        }
      }
    },fallback)
    await page.goto(pathToFileURL(resolve('index.html')).href)
    const result=await page.evaluate(actions=>{
      const get=s=>document.querySelector(s)
      const click=s=>{
        const el=get(s)
        if(!el||el.disabled)throw Error('Unavailable control '+s)
        el.click()
      }
      const gl=!!get('canvas').getContext('webgl2')
      if(gl){
        if(!get('.lane .toy'))throw Error('Missing model')
        for(let i=0;i<3;i++){click('#angle');window.advance()}
        const board=get('canvas')
        board.dispatchEvent(new MouseEvent('dblclick'))
        window.advance()
      }else if(get('#angle'))throw Error('3D controls present in compatibility mode')
      if(!get('#speed').classList.contains('on'))click('#speed')
      for(const action of actions){click(action);window.advance()}
      const title=get('#title').textContent
      const progress=get('#percent').textContent
      click('#actions button:last-child')
      return {title,progress,level:get('#number').textContent,gl,
        overflow:document.body.scrollHeight>innerHeight||document.body.scrollWidth>innerWidth}
    },actions)
    console.log(result)
    assert.deepEqual(errors,[])
    assert.deepEqual(result,{title:'消除成功！',progress:'100%',level:'02',gl:!fallback,overflow:false})
    await context.close()
  }
}finally{await browser.close()}
