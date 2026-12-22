import test from 'node:test'
import assert from 'node:assert/strict'
import {gardenGame,gardenHint,gardenMove,pourSize,catSolutions,loose,visibleThing,steer,downhill} from './garden.mjs'
import {buildIndex,search} from '../../../Resource/CardStandard/scripts/search-cards.mjs'
import {expBriefLines} from '../../../../OS/App/minigame-develop-flow/runner/expbrief.mjs'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../../../../',import.meta.url))
for(const id of ['water','flowers','cats','room','mahjong']){
 for(let level=1;level<=5;level++)test(id+' '+level+' hint route is legal and finite',()=>{
   const s=gardenGame(id,level)
   if(s.pets)assert.deepEqual(catSolutions(s.regions,s.n),[s.solution])
   let neededBuffer=false
   while(s.status==='play'){
     assert.ok(s.moves<60)
     const before=structuredClone(s)
     const pair=gardenHint(s)
     assert.ok(pair)
     assert.deepEqual(s,before)
     assert.ok(gardenMove(s,...pair))
     if(s.bins){
       assert.ok(s.bins.every(a=>a.length<=4))
       assert.equal(s.bins.flat().length+(s.flowers?s.score*4:0),s.goal*4)
     }
     if(s.buffer){
       neededBuffer ||= s.buffer.length>0
       assert.equal(s.things.filter(t=>t.gone).length,s.score+s.buffer.length)
     }
   }
   if(s.buffer&&level>=3)assert.equal(neededBuffer,true)
   assert.equal(s.status,'won')
   assert.equal(s.score,s.goal)
   assert.equal(gardenMove(s,0,1),null)
 })
}
for(let level=1;level<=5;level++)test('sled '+level+' has enough time to cross both lanes',()=>{
 const s=gardenGame('sled',level)
 for(const row of s.rows){
   const dest=row.row.findIndex(t=>t==='star'||t==='ramp')
   while(s.lane!==dest)steer(s,dest-s.lane)
   while(!row.done&&s.status==='play')downhill(s)
   assert.equal(s.lives,3)
 }
 while(s.status==='play')downhill(s)
 assert.equal(s.status,'won')
 assert.equal(s.stars,s.rows.filter(r=>r.row.includes('star')).length)
})
test('sort only moves a matching top run up to capacity',()=>{
 assert.equal(pourSize([1,2,2,2],[2,2]),2)
 assert.equal(pourSize([1,2,2,2],[]),3)
 assert.equal(pourSize([1,2],[1]),0)
 assert.equal(pourSize([2],[2,2,2,2]),0)
 const s=gardenGame('water')
 const before=structuredClone(s)
 assert.equal(gardenMove(s,0,0),null)
 assert.deepEqual(s,before)
})
test('pencil is reversible and placing a cat incorrectly costs one life',()=>{
 const s=gardenGame('cats')
 const i=s.regions.findIndex((v,k)=>!s.solution.includes(k))
 gardenMove(s,i,'note')
 assert.equal(s.notes[0],i)
 gardenMove(s,i,'note')
 assert.equal(s.notes.length,0)
 for(let j=0;j<3;j++)assert.equal(gardenMove(s,i).miss,true)
 assert.equal(s.status,'lost')
})
test('side blockers and upper layers independently prevent pairing',()=>{
 const s=gardenGame('mahjong',2)
 assert.equal(loose(s,0),true)
 assert.equal(loose(s,1),false)
 s.tiles[0].gone=true
 assert.equal(loose(s,1),true)
 s.tiles[6].gone=true
 assert.equal(loose(s,7),false)
})
test('room denies hidden objects and stops on the fourth unrelated object',()=>{
 const s=gardenGame('room',4)
 assert.equal(gardenMove(s,12),null)
 for(let k=0;k<4;k++){
   const i=s.things.findIndex((t,i)=>visibleThing(s,i)&&!s.wants.slice(0,2).some(w=>w.k===t.k))
   assert.equal(gardenMove(s,i).count,0)
 }
 assert.equal(s.status,'lost')
})
test('sled can jump, land and fail after three distinct hits',()=>{
 const s=gardenGame('sled')
 s.rows=[2,12,23,34].map(z=>({z,row:['','tree','']}))
 steer(s,0)
 while(s.score<3)downhill(s)
 assert.equal(s.lives,3)
 while(s.status==='play')downhill(s)
 assert.equal(s.height,0)
 assert.equal(s.status,'lost')
})
test('search and experience retrieval cover every new game',()=>{
 const index=buildIndex()
 for(const [id,title] of Object.entries({water:'彩虹倒水',flowers:'花园串串',cats:'猫咪领地',mahjong:'竹林对对碰',room:'暖屋收纳',sled:'雪山冲刺'})){
   assert.ok(search(title,{index,kind:'素材卡'}).some(c=>c.id==='orchard-'+id))
   const ctx={ROOT:root,APP:'minigame-develop-flow',state:{params:{},run_id:'test'},meta:{title},wsOf:f=>root+'/Runtime/check/none/'+f}
   assert.ok(expBriefLines(ctx,{bot:'coder'}).join(' ').includes('PACK-'+id))
 }
})
