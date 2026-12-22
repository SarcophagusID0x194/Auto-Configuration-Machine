import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {create,play,hint,levelSeed,free,clear} from './rules.mjs'
import {buildIndex,search} from '../../../Resource/CardStandard/scripts/search-cards.mjs'
import {expBriefLines} from '../../../../OS/App/minigame-develop-flow/runner/expbrief.mjs'

for(const id of ['merge','match','stack','arrows']){
  for(let level=1;level<=5;level++)test(id+' level '+level,()=>{
    const s=create(id,level,levelSeed(id,level))
    let steps=0
    while(s.status==='play'){
      assert.ok(++steps<200)
      const before=structuredClone(s)
      const move=hint(s)
      assert.deepEqual(s,before)
      assert.ok(move)
      assert.ok(play(s,...move))
      if(s.tiles)assert.ok(s.tray.length<7)
      if(s.paths)assert.equal(s.lives,3)
      if(s.board)assert.ok(s.left>=0)
    }
    assert.equal(s.status,'won')
    assert.equal(play(s,0,1),null)
  })
}

test('merge requires two matching fruits; empty relocations do not spend steps',()=>{
 const s=create('merge',1,44)
 const [i,j]=hint(s),v=s.board[i],blank=s.board.indexOf(-1),before=structuredClone(s)
 assert.equal(play(s,i,s.board.findIndex(k=>k>=0&&k!==v)),null)
 assert.deepEqual(s,before)
 play(s,i,blank)
 assert.equal(s.left,before.left)
 assert.equal(s.board[blank],v)
 play(s,blank,j)
 assert.equal(s.board[j],v+1)
 assert.equal(s.left,before.left-1)
})
test('match rejects distant swaps and non-matches without spending a move',()=>{
 const s=create('match',1,1),before=structuredClone(s)
 assert.equal(play(s,6,7),null)
 assert.equal(play(s,0,48),null)
 const same=s.board.findIndex((v,i)=>i%7!==6&&s.board[i+1]===v)
 assert.ok(same>=0)
 assert.equal(play(s,same,same+1),null)
 assert.deepEqual(s,before)
})
test('stack respects overlaps, resolves a triple before capacity and fails on seven',()=>{
 const s=create('stack',1)
 assert.equal(play(s,0),null)
 const i=s.tiles.findIndex((t,i)=>free(s,i))
 const k=s.tiles[i].k
 s.tray=[k,k,7,8,9,7]
 play(s,i)
 assert.deepEqual(s.tray,[7,8,9,7])
 assert.equal(s.status,'play')
 s.tray=[6,6,7,7,8,8]
 play(s,s.tiles.findIndex((t,i)=>free(s,i)))
 assert.equal(s.status,'lost')
})
test('arrow checks the entire ray including remote body segments; blocking costs one heart',()=>{
 const s=create('arrows',1)
 s.paths=[{cells:[1,0],d:1},{cells:[11,4],d:s.n}]
 assert.equal(clear(s,0),false)
 const snapshot=structuredClone(s)
 for(let i=0;i<3;i++)assert.equal(play(s,0).blocked,true)
 assert.equal(s.status,'lost')
 assert.equal(s.score,0)
 assert.deepEqual(s.paths,snapshot.paths)
 play(snapshot,1)
 assert.ok(clear(snapshot,0))
})
test('asset search and experience prompts resolve the imported records',()=>{
 const index=buildIndex()
 for(const [term,id] of [['发射器','pfl-launcher-3d'],['像素','pfl-pixel-stamps'],['轨道','pfl-orbit-queue'],['透视','pfl-orbit-camera'],['二合','orchard-merge'],['三消','orchard-match'],['七格','orchard-stack'],['箭头','orchard-arrows']]){
  assert.ok(search(term,{index,kind:'素材卡'}).some(c=>c.id===id),id)
 }
 const ROOT=fileURLToPath(new URL('../../../../',import.meta.url))
 for(const [title,key] of [['轨道消除 发射器 候场 队列 弹量','ORBIT'],['相机旋转 俯视 透视 WebGL2','VIEW']]){
   const ctx={ROOT,APP:'minigame-develop-flow',state:{params:{},run_id:'check'},meta:{title},wsOf:f=>path.join(ROOT,'Runtime/check/empty',f)}
   assert.ok(expBriefLines(ctx,{bot:'coder'}).join('\n').includes('IMPORT-PFL-'+key))
 }
})
