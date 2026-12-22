import {random,free} from './rules.mjs'

const seq=n=>Array.from({length:n},(_,i)=>i)
function permute(s,list){
  for(let i=list.length-1;i>0;i--){
    const j=random(s,i+1)
    ;[list[i],list[j]]=[list[j],list[i]]
  }
  return list
}
const same=a=>a.length>0&&a.every(v=>v===a[0])
const full=a=>a.length===4&&same(a)
export function pourSize(a,b){
  if(!a?.length||!b||a===b||b.length===4||full(a)||b.length&&a.at(-1)!==b.at(-1))return 0
  let size=1
  while(size<a.length&&a.at(-1-size)===a.at(-1))size++
  return Math.min(size,4-b.length)
}
function pour(a,b,n,flowers){
  b.push(...a.splice(-n))
  if(full(b)&&flowers)b.length=0
}
// Equivalent container permutations share a search node. Omit pointless
// moves of a uniform stack to an empty container while looking for a hint.
export function sortPlan(bins,flowers){
  const seen=new Set()
  function visit(rows,depth){
    if(rows.every(a=>!a.length||full(a)))return []
    if(seen.size>=35000||depth>65)return null
    const key=rows.map(a=>a.join('')).sort().join('/')
    if(seen.has(key))return null
    seen.add(key)
    const choices=[]
    rows.forEach((a,i)=>rows.forEach((b,j)=>{
      const n=pourSize(a,b)
      if(!n||!b.length&&same(a))return
      const value=(!b.length?0:8)+(same(b)&&b.length+n===4?10:0)+(n===a.length?3:0)+n
      choices.push({i,j,n,value})
    }))
    choices.sort((a,b)=>b.value-a.value)
    for(const {i,j,n} of choices){
      const copy=rows.map(r=>r.slice())
      pour(copy[i],copy[j],n,flowers)
      const sub=visit(copy,depth+1)
      if(sub)return [[i,j],...sub]
    }
    return null
  }
  return visit(bins,0)
}
function colorsPuzzle(s){
  s.flowers=s.id==='flowers'
  s.goal=s.level+2
  const pool=seq(s.goal).flatMap(c=>[c,c,c,c])
  for(let attempt=0;attempt<60;attempt++){
    permute(s,pool)
    s.bins=seq(s.goal).map(i=>pool.slice(4*i,4*i+4)).concat([[],[]])
    if(!s.bins.some(full)){
      s.plan=sortPlan(s.bins,s.flowers)
      if(s.plan)return
    }
  }
  throw Error('No layout')
}

// One cat per row, column and connected color region. Diagonal neighbors
// are excluded. Stop at a second solution to reject ambiguous puzzles.
export function catSolutions(regions,n){
  const result=[],placed=[],columns=new Set(),used=new Set()
  function walk(y){
    if(result.length>1)return
    if(y===n){result.push(placed.slice());return}
    for(let x=0;x<n;x++){
      const pos=y*n+x,r=regions[pos]
      if(columns.has(x)||used.has(r)||y&&Math.abs(placed.at(-1)%n-x)<2)continue
      placed.push(pos);columns.add(x);used.add(r)
      walk(y+1)
      placed.pop();columns.delete(x);used.delete(r)
    }
  }
  walk(0)
  return result
}
function catBoard(s){
  const n=s.n=s.level+3
  s.goal=n;s.lives=3;s.pets=[];s.notes=[]
  for(let trial=0;trial<150000;trial++){
    const xs=permute(s,seq(n))
    if(xs.some((x,i)=>i&&Math.abs(xs[i-1]-x)<2))continue
    const regions=Array(n*n).fill(-1),edges=[]
    function paint(i,c){
      regions[i]=c
      for(const k of [i-n,i+n,i-1,i+1]){
        if(regions[k]===-1&&Math.abs(k%n-i%n)<=1)edges.push([k,c])
      }
    }
    xs.forEach((x,y)=>paint(y*n+x,y))
    while(edges.length){
      const [k,c]=edges.splice(random(s,edges.length),1)[0]
      if(regions[k]===-1)paint(k,c)
    }
    const sols=catSolutions(regions,n)
    if(sols.length===1){s.regions=regions;s.solution=sols[0];return}
  }
  throw Error('No unique cat board')
}
export function excluded(s,i){
  return s.pets.some(k=>s.regions[i]===s.regions[k]||i%s.n===k%s.n||
   Math.floor(i/s.n)===Math.floor(k/s.n)||Math.abs(i%s.n-k%s.n)===1&&Math.abs(Math.floor(i/s.n)-Math.floor(k/s.n))===1)
}
export function loose(s,i){
  if(!free(s,i))return false
  const p=s.tiles[i]
  return [-1,1].some(dx=>!s.tiles.some(t=>!t.gone&&t.z===p.z&&t.x===p.x+dx&&t.y===p.y))
}
function mahjongBoard(s){
  const height=s.level===1?3:4
  s.tiles=[]
  function layer(x,y,w,h,z){
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)s.tiles.push({x:x+i,y:y+j,z})
  }
  layer(0,0,6,height,0)
  if(s.level>=2)layer(1,1,4,2,1)
  if(s.level>=3)layer(2,1.5,2,1,2)
  if(s.level>=4){layer(1,0,4,1,1);layer(1,3,4,1,1)}
  if(s.level===5){layer(2,.5,2,1,2);layer(2,2.5,2,1,2);layer(2,1.5,2,1,3)}
  s.goal=s.tiles.length/2
  // Peel two free endpoints together. Roll back a bad peel when one tile
  // alone would be left blocking the last pair.
  for(let pass=0;pass<100;pass++){
    let rank=0
    for(const t of s.tiles)t.gone=false
    for(;rank<s.goal;rank++){
      const options=permute(s,seq(s.tiles.length).filter(i=>loose(s,i)))
      if(options.length<2)break
      for(const i of options.slice(0,2))Object.assign(s.tiles[i],{rank,k:rank%12,gone:true})
    }
    if(rank===s.goal){
      for(const t of s.tiles)t.gone=false
      return
    }
  }
  throw Error('Unsolvable tile deal')
}
function tilePair(s){
  const open=seq(s.tiles.length).filter(i=>loose(s,i)).sort((a,b)=>s.tiles[a].rank-s.tiles[b].rank)
  for(const i of open){
    const j=open.find(k=>i!==k&&s.tiles[k].k===s.tiles[i].k)
    if(j!==undefined)return [i,j]
  }
  return null
}
function tidyRoom(s){
  s.orders=permute(s,seq(4+s.level))
  s.wants=s.orders.map(k=>({k,left:3}))
  s.goal=s.wants.length*3
  s.buffer=[];s.things=[]
  // Each pile is dealt backwards. Within each wave, either of the two
  // requested objects may be picked first.
  const order=[]
  for(let i=0;i<s.orders.length;i+=2){
    order.push(...permute(s,s.orders.slice(i,i+2).flatMap(k=>[k,k,k])))
  }
  // Later rooms bury the last requested item of each basket under a
  // future order. Keeping one buffer slot open becomes essential.
  const buried=[order.indexOf(s.orders[0]),order.indexOf(s.orders[1]),order.lastIndexOf(s.orders[0])]
  for(let j=0;j<Math.min(3,s.level-1);j++){
    const k=buried[j]
    ;[order[k],order[12+k]]=[order[12+k],order[k]]
  }
  const spots=permute(s,seq(12))
  for(let i=0;i<order.length;i++){
    s.things.push({k:order[i],spot:spots[i%12],z:3-Math.floor(i/12),angle:random(s,31)-15})
  }
}
export function visibleThing(s,i){
  const t=s.things[i]
  return !!t&&!t.gone&&!s.things.some(a=>!a.gone&&a.spot===t.spot&&a.z>t.z)
}
function collect(s,i){
  if(!visibleThing(s,i))return null
  const t=s.things[i]
  t.gone=true;s.buffer.push(t.k)
  let count=0
  while(true){
    const w=s.wants.slice(0,2).find(a=>s.buffer.includes(a.k))
    if(!w)break
    s.buffer.splice(s.buffer.indexOf(w.k),1)
    count++;s.score++
    if(!--w.left)s.wants.splice(s.wants.indexOf(w),1)
  }
  if(s.buffer.length>=4)s.status='lost'
  return {count}
}

function slope(s){
  s.goal=180+40*s.level
  Object.assign(s,{lane:1,x:1,lives:3,stars:0,height:0,vy:0,boost:0,spin:0,rows:[],time:0})
  for(let z=24;z<s.goal-6;z+=16-s.level){
    const lane=random(s,3),extra=random(s,2)
    const row=seq(3).map(i=>i===lane?'star':(i===(lane+1)%3||s.level>2||extra?'tree':''))
    if(s.rows.length%5===2)row[lane]='ramp'
    s.rows.push({z,row})
  }
}
export function steer(s,dir){
  if(s.status!=='play')return
  if(dir===0){if(s.height===0&&s.vy===0){s.vy=6.2;s.moves++}}
  else{
    const lane=Math.min(2,Math.max(0,s.lane+Math.sign(dir)))
    if(lane!==s.lane){s.lane=lane;s.moves++}
  }
}
// Called at a fixed 60 Hz. One row is resolved exactly once as it passes.
export function downhill(s){
  if(s.status!=='play')return
  const dt=1/60
  s.time+=dt
  s.x+=Math.max(-.13,Math.min(.13,s.lane-s.x))
  const speed=8.5+s.level*.65+4*s.score/s.goal+(s.boost>0?3:0)
  s.score=Math.min(s.goal,s.score+speed*dt)
  s.boost=Math.max(0,s.boost-dt)
  s.height=Math.max(0,s.height+s.vy*dt-10*dt*dt)
  s.vy=s.height>0?s.vy-20*dt:0
  if(s.spin>0)s.spin=s.height>0?s.spin+dt:0
  for(const r of s.rows){
    if(r.done||r.z>s.score)continue
    r.done=true
    const lane=Math.round(s.x),item=r.row[lane]
    if(item==='tree'&&s.height<.65){
      s.lives--;s.hit=s.time
      if(s.lives===0)s.status='lost'
    }else if(item==='star'){s.stars++;s.glint=s.time}
    else if(item==='ramp'){s.vy=8;s.spin=.01;s.boost=1.8}
  }
  if(s.score>=s.goal)s.status='won'
}

export function gardenGame(id,level=1){
  if(!Number.isInteger(level)||level<1||level>5)throw RangeError('1–5')
  const s={id,level,seed:713*level+(id==='flowers'?567:45),moves:0,status:'play',score:0}
  const init={water:colorsPuzzle,flowers:colorsPuzzle,cats:catBoard,mahjong:mahjongBoard,room:tidyRoom,sled:slope}
  init[id](s)
  return s
}
export function gardenHint(s){
  if(s.bins)return s.plan?.[0]
  if(s.pets)return [s.solution.find(i=>!s.pets.includes(i))]
  if(s.tiles)return tilePair(s)
  if(s.things){
    const i=s.things.findIndex((t,i)=>visibleThing(s,i)&&s.wants.slice(0,2).some(w=>w.k===t.k))
    if(i!==-1)return [i]
    const blocker=s.things.findIndex((t,k)=>visibleThing(s,k)&&s.things.some(a=>
      !a.gone&&a.spot===t.spot&&s.wants.slice(0,2).some(w=>w.k===a.k)))
    return blocker===-1?null:[blocker]
  }
}
export function gardenMove(s,i,j){
  if(s.status!=='play'||!Number.isInteger(i)||i<0)return null
  let event={}
  if(s.bins){
    const a=s.bins[i],b=s.bins[j],size=pourSize(a,b)
    if(!size)return null
    event={size,k:a.at(-1)}
    pour(a,b,size,s.flowers)
    s.plan=s.plan?.[0]?.[0]===i&&s.plan[0][1]===j?s.plan.slice(1):sortPlan(s.bins,s.flowers)
    if(s.flowers){if(!b.length){s.score++;event.bloom=true}}
    else s.score=s.bins.filter(full).length
    if(s.score<s.goal&&!s.bins.some((a)=>s.bins.some(b=>pourSize(a,b)&&(!same(a)||b.length))))s.status='lost'
  }else if(s.pets){
    if(i>=s.regions.length||s.pets.includes(i))return null
    if(j==='note'){
      s.notes=s.notes.includes(i)?s.notes.filter(k=>k!==i):s.notes.concat(i)
      return {note:true}
    }
    if(s.solution.includes(i)){s.pets.push(i);s.score++}
    else{event.miss=true;if(!--s.lives)s.status='lost'}
  }else if(s.tiles){
    if(i===j||!loose(s,i)||!loose(s,j)||s.tiles[i].k!==s.tiles[j].k)return null
    s.tiles[i].gone=s.tiles[j].gone=true;s.score++
    if(s.score<s.goal&&!tilePair(s))s.status='lost'
  }else if(s.things){
    event=collect(s,i)
    if(!event)return null
  }else return null
  s.moves++
  if(s.score===s.goal)s.status='won'
  return event
}
