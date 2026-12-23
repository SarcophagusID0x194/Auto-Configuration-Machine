import test from 'node:test'
import assert from 'node:assert/strict'
import {coolerGame,drinkAt,takeDrink,coolerHint} from './cooler.mjs'
import {buildIndex,search} from '../../../Resource/CardStandard/scripts/search-cards.mjs'
import {expBriefLines} from '../../../../OS/App/minigame-develop-flow/runner/expbrief.mjs'
import {fileURLToPath} from 'node:url'

test('Only clearing all three front drinks exposes the next three in that row',()=>{
 const s=coolerGame(),before=structuredClone(s.fridges)
 assert.equal(takeDrink(s,0).advance,false)
 assert.equal(drinkAt(s,0),null)
 assert.equal(takeDrink(s,0),null)
 assert.equal(takeDrink(s,1).advance,false)
 assert.equal(drinkAt(s,1),null)
 assert.deepEqual(s.fridges[0][1],before[0][1])
 assert.equal(takeDrink(s,2).advance,true)
 assert.deepEqual(s.fridges[0],before[0].slice(1))
 assert.deepEqual(s.fridges.slice(1),before.slice(1))
 assert.deepEqual(s.buffer,[4,3])
 assert.equal(s.orders[2].left,2)
})
test('All six rows are playable in each cabinet, including the last slot',()=>{
 const s=coolerGame()
 assert.equal(drinkAt(s,54),null)
 for(const line of [5,11,17]){
  const game=coolerGame()
  const next=game.fridges[line][1].slice()
  for(let col=0;col<3;col++){
   const i=line*3+col
   assert.equal(drinkAt(game,i),s.fridges[line][0][col])
   assert.equal(takeDrink(game,i).advance,col===2)
  }
  assert.deepEqual(game.fridges[line][0],next)
  assert.deepEqual(game.fridges[line-1],s.fridges[line-1])
 }
})
test('A new order consumes buffered items, including chained replacements',()=>{
 const s=coolerGame()
 s.orders[2].left=1
 s.buffer=[3,4,3,5,3]
 const e=takeDrink(s,2)
 assert.deepEqual(e.flights.map(f=>f.kind),[2,3,3,3,4])
 assert.equal(s.orders[2].left,2)
 assert.deepEqual(s.buffer,[5])
 assert.equal(s.score,2)
})
test('A matching item bypasses a nearly full reserve, the sixth unmatched item loses',()=>{
 const s=coolerGame()
 for(const i of [0,1,4,5,6])takeDrink(s,i)
 assert.equal(s.buffer.length,5)
 takeDrink(s,2)
 assert.equal(s.status,'play')
 takeDrink(s,10)
 assert.equal(s.buffer.length,6)
 assert.equal(s.status,'lost')
 assert.equal(takeDrink(s,9),null)
})
for(let level=1;level<=5;level++)test('Cooler level '+level+' conserves stock and has a winning path',()=>{
 const s=coolerGame(level)
 const stock=()=>s.fridges.flat(2).filter(k=>k!=null).length
 const total=stock()
 let peak=0
 assert.equal(s.fridges.length,18)
 for(const row of s.fridges){
  assert.ok(row.length>=2)
  for(const layer of row)assert.equal(new Set(layer).size,3)
 }
 while(s.status==='play'){
  const i=coolerHint(s)
  assert.notEqual(i,null)
  const before=drinkAt(s,i)
  assert.equal(takeDrink(s,i).flights[0].kind,before)
  assert.ok(!s.orders.some(o=>o&&s.buffer.includes(o.k)))
  assert.equal(stock()+s.moves,total)
  assert.equal(s.moves,s.buffer.length+3*s.score+s.orders.reduce((n,o)=>n+(o?3-o.left:0),0))
  peak=Math.max(peak,s.buffer.length)
 }
 assert.equal(s.status,'won')
 assert.equal(s.goal,3+level*3)
 assert.equal(s.score,s.goal)
 assert.equal(peak,level)
})
test('Cooler is retrievable by drink order and 3D content',()=>{
 const index=buildIndex()
 assert.ok(search('饮料柜',{index,dim:'3d'}).some(c=>c.id==='orchard-cooler'))
 const ctx={ROOT:fileURLToPath(new URL('../../../../',import.meta.url)),APP:'minigame-develop-flow',state:{params:{},run_id:'test'},meta:{title:'冰柜大作战'},wsOf:f=>'Runtime/check/none/'+f}
 assert.ok(expBriefLines(ctx,{bot:'coder'}).join(' ').includes('PACK-cooler'))
})
