import test from 'node:test'
import assert from 'node:assert/strict'
import { makeSet, moveSet, advise, footprint, placement, routes, slides, gateCell } from './playset.mjs'
import { clear } from './rules.mjs'
import { buildIndex, search } from '../../../Resource/CardStandard/scripts/search-cards.mjs'

function checkLoom(s){
  const g=s.loom,counts={}
  for(const k of g.cells)if(k)counts[k]=(counts[k]||0)+1
  for(const a of [...g.bench,...g.lanes.flat()])if(a)counts[a.c]-=a.ammo
  assert.ok(Object.values(counts).every(n=>n===0))
  assert.equal(g.active.length,0)
  assert.equal(g.left,g.cells.filter(Boolean).length)
}
function checkLot(s){
  const count=[0,0,0,0,0]
  for(const p of s.paths)if(!p.gone)count[p.c]+=2
  for(const b of s.bays)count[b.c]+=b.seats
  for(const c of s.queue)count[c]--
  assert.ok(count.every(n=>n===0))
}
function checkMap(s){
  const taken=new Set(s.walls)
  for(const p of s.pieces)if(!p.gone){
    for(const k of footprint(s.n,p.shape,p.pos)){
      assert.ok(k>=0&&!taken.has(k))
      taken.add(k)
    }
  }
}
for(const id of ['blocks','gates','bus','yarn']){
 for(let level=1;level<=5;level++)test(id+' '+level+' can be solved with legal moves',()=>{
   const s=makeSet(id,level)
   while(s.status==='play'){
     assert.ok(s.moves<100)
     const before=structuredClone(s)
     const pair=advise(s)
     assert.deepEqual(s,before)
     assert.ok(pair)
     const evt=moveSet(s,...pair)
     assert.ok(evt)
     if(s.paths)checkLot(s)
     if(s.loom)checkLoom(s)
     if(s.pieces){
       checkMap(s)
       const [i,j]=pair
       assert.ok(slides(before,i).has(j))
       assert.equal(!!evt.escaped,j===gateCell(s.pieces[i],s.n))
     }
   }
   assert.equal(s.status,'won')
   assert.equal(moveSet(s,0,0),null)
 })
}
test('buses cannot jump a blocker; three unmatched buses fill the lot',()=>{
 const s=makeSet('bus')
 const before=structuredClone(s),bad=s.paths.findIndex((p,i)=>!clear(s,i))
 assert.equal(moveSet(s,bad),null)
 assert.deepEqual(s,before)
 for(let k=0;k<3;k++){
   const i=s.paths.findIndex((p,j)=>p.c!==s.queue[0]&&clear(s,j))
   assert.ok(moveSet(s,i))
 }
 assert.equal(s.status,'lost')
 assert.equal(s.score,0)
})
test('reject overflow, overlap and reuse of a spent piece',()=>{
 const s=makeSet('blocks')
 assert.equal(moveSet(s,0,7),null)
 assert.equal(moveSet(s,0,56),null)
 assert.equal(s.moves,0)
 assert.equal(moveSet(s,0,61).count,1)
 assert.equal(moveSet(s,0,0),null)
})
test('a row-column crossing clears 15 cells and earns two lines',()=>{
 const s=makeSet('blocks')
 s.grid.fill(null)
 for(let i=1;i<8;i++)s.grid[i]=s.grid[i*8]=0
 s.rack[0].shape=[[0,0],[1,1]]
 const hit=placement(s,0,0)
 assert.equal(hit.count,2)
 assert.equal(hit.remove.length,15)
 moveSet(s,0,0)
 assert.equal(s.grid.filter(v=>v!==null).length,1)
})
test('one gesture cannot follow a path around a corner',()=>{
 const s=makeSet('gates'),i=3,door=gateCell(s.pieces[i],s.n)
 assert.ok(routes(s,i).has(door))
 assert.equal(moveSet(s,i,door),null)
 assert.equal(s.moves,0)
})
test('empty yarn slots have no side effects; one replay matches original hits',()=>{
 const s=makeSet('yarn'),copy=structuredClone(s)
 assert.equal(moveSet(s,0),null)
 assert.deepEqual(s,copy)
 const move=advise(s)
 assert.deepEqual(moveSet(s,...move),moveSet(copy,...move))
 assert.deepEqual(s,copy)
})
test('new cards appear in the native search index',()=>{
 const index=buildIndex()
 for(const [id,term] of Object.entries({bus:'巴士',yarn:'毛线',blocks:'拼图',gates:'出口'}))
   assert.ok(search(term,{index,kind:'素材卡'}).some(c=>c.id==='orchard-'+id))
})
