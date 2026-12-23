import test from 'node:test'
import assert from 'node:assert/strict'
import {Game,track,LAP,START,GAP,LIMIT} from '../src/game.js'
import {colors,levels} from '../src/levels.js'

function audit(g){
  const balance={}
  for(const c of g.cells)if(c){
    assert.ok(colors[c]);balance[c]=(balance[c]||0)+1
  }
  assert.equal(g.left,g.cells.filter(Boolean).length)
  for(const bot of [...g.active,...g.bench,...g.lanes.flat()]){
    if(bot)balance[bot.c]-=bot.ammo
  }
  assert.ok(Object.values(balance).every(n=>n===0))
}
function visible(g){
  const scores={}
  for(const {start,inc} of g.rays){
    for(let j=0;j<g.n;j++){
      const c=g.cells[start+j*inc]
      if(c){scores[c]=(scores[c]||0)+1;break}
    }
  }
  return scores
}
for(let i=0;i<levels.length;i++)test('Level '+(i+1)+' can be cleared with exposed colours',()=>{
  const g=new Game(i)
  audit(g)
  for(let move=0;move<150&&g.status==='play';move++){
    const scores=visible(g)
    const options=[...g.bench.map((b,i)=>[b,'bench',i]),...g.lanes.map(([b],i)=>[b,'lane',i])]
    const weight=([b,from])=>b&&scores[b.c]?scores[b.c]+(from==='bench'?100:0):0
    const [bot,from,index]=options.sort((a,b)=>weight(b)-weight(a))[0]
    assert.ok(bot&&scores[bot.c])
    assert.ok(g.launch(from,index))
    while(g.active.length)g.tick(1/60)
    audit(g)
  }
  assert.equal(g.status,'won')
  assert.equal(g.left,0)
  assert.ok(!g.launch('lane',0))
})
test('Track is continuous across corners and start line',()=>{
  for(let i=0;i<1000;i++){
    const a=track(i/1000),b=track((i+1)/1000)
    const dist=Math.hypot(a.x-b.x,a.y-b.y)
    assert.ok(dist>2&&dist<2.13)
  }
})
test('A full track rejects the next launch without consuming it',()=>{
  const g=new Game(0)
  for(let i=0;i<LIMIT;i++)assert.ok(g.launch('lane',i%4))
  assert.equal(g.launch('lane',2),false)
  assert.equal(g.active[0].start,START)
  assert.ok(Math.abs(g.active[4].start-START-4*GAP)<.001)
  for(let k=0;k<600;k++)g.tick(1/60)
  audit(g)
})
test('Five blocked launchers fill the bench and end the game',()=>{
  const g=new Game(0)
  g.cells.fill('w')
  for(let j=0;j<5;j++){
    g.lanes[0]=[{c:'k',ammo:10}]
    assert.ok(g.launch('lane',0))
    g.tick(START+LAP+.01)
  }
  assert.ok(g.bench.every(b=>b?.ammo===10))
  assert.equal(g.status,'lost')
  assert.equal(g.launch('bench',0),false)
})
