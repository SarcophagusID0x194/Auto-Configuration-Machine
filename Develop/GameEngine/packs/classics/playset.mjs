import {random,clear} from './rules.mjs'
import {Game,track,LAP,START} from '../../../Resource/AssetLib/游戏素材/pixel-flow-like/Snapshot/src/game.js'

const series=n=>Array.from({length:n},(_,i)=>i)
const choose=(s,list)=>list[random(s,list.length)]
const directions=[[0,-1],[1,0],[0,1],[-1,0]]
function offset(n,p,x,y){
  const a=p%n+x,b=Math.floor(p/n)+y
  return a<0||b<0||a>=n||b>=n?-1:b*n+a
}
// Occupancy works for both fixed puzzle tiles and moving, nonrectangular blocks.
export function footprint(n,shape,p){
  return shape.map(([x,y])=>offset(n,p,x,y))
}
function fits(n,shape,p,taken){
  return p>=0&&p<n*n&&footprint(n,shape,p).every(k=>k!==-1&&!taken[k])
}
export function makeSet(id,level=1){
  if(!Number.isInteger(level)||level<1||level>5)throw RangeError('关卡范围 1–5')
  const s={id,level,seed:level*149+33,moves:0,status:'play',score:0}
  if(id==='bus')fleet(s)
  else if(id==='yarn'){
    const game=new Game([1,3,0,5,6][level-1])
    delete game.emit // keep state serializable for undo
    s.loom={...game};s.goal=game.total
  }else if(id==='blocks'){
    s.n=8;s.goal=3+level*2
    s.grid=series(64).map(()=>null)
    for(let y=0;y<3;y++)for(let x=0;x<8;x++){
      if((x+y*2)%8<5)s.grid[8*(7-y)+x]=(y+level)%5
    }
    refill(s)
  }else if(id==='gates')gateLayout(s)
  else throw Error(id)
  return s
}

// Place each bus only when its route is clear of all buses already on the
// map. Removing in reverse placement order then gives a solution.
function fleet(s){
  const n=s.n=5+Math.ceil(s.level/2)
  s.paths=[];s.bays=[];s.queue=[]
  const occupied=new Set()
  for(let b=0;b<6+2*s.level;b++){
    const options=[]
    for(let head=0;head<n*n;head++)for(const [dx,dy] of directions){
      const tail=offset(n,head,-dx,-dy)
      if(tail<0||occupied.has(head)||occupied.has(tail))continue
      const p={cells:[head,tail],d:head-tail}
      if(clear({n,paths:[...s.paths,p]},b))options.push(p)
    }
    if(!options.length)break
    const p=choose(s,options)
    p.c=choose(s,series(Math.min(5,3+Math.floor(s.level/2))))
    p.cells.forEach(j=>occupied.add(j))
    s.paths.push(p)
  }
  s.paths.reverse()
  for(let i=0;i<s.paths.length;i+=2){
    const a=s.paths[i].c,b=s.paths[i+1]?.c
    s.queue.push(...(b==null?[a,a]:[a,b,b,a]))
  }
  s.goal=s.paths.length*2
}
function boardBus(s,i){
  const p=s.paths[i]
  if(!p||p.gone||!clear(s,i))return null
  p.gone=true;s.bays.push({c:p.c,seats:2})
  let boarded=0
  while(s.queue.length){
    const j=s.bays.findIndex(bus=>bus.c===s.queue[0])
    if(j<0)break
    s.queue.shift();s.score++;boarded++
    if(--s.bays[j].seats===0)s.bays.splice(j,1)
  }
  if(s.bays.length>=3)s.status='lost'
  return {boarded}
}

// A whole trip is one undoable turn. Capture hit times for the yarn animation.
export function spoolAt(g,i){return i<5?g.bench[i]:g.lanes[i-5]?.[0]}
function wind(s,i){
  const g=s.loom,spool=spoolAt(g,i)
  if(!spool)return null
  const trip={hits:[],c:spool.c,ammo:spool.ammo}
  const actor=Object.assign(Object.create(Game.prototype),g,{
    emit(type,bot,k,t){
      if(type==='hit')trip.hits.push({k,t})
      if(type==='back')trip.returned=true
    }
  })
  actor.launch(i<5?'bench':'lane',i<5?i:i-5)
  actor.tick(START+LAP+.05)
  delete actor.emit
  Object.assign(g,actor)
  s.score=g.total-g.left;s.status=g.status
  return trip
}
export function orbit(t){return track(t)}
function yarnHint(s){
  const g=s.loom,seen={}
  for(const r of g.rays)for(let j=0;j<g.n;j++){
    const k=g.cells[r.start+r.inc*j]
    if(k){seen[k]=(seen[k]||0)+1;break}
  }
  const weight=i=>{
    const b=spoolAt(g,i)
    return b&&seen[b.c]?seen[b.c]+(i<5?100:0):0
  }
  const choice=series(9).sort((a,b)=>weight(b)-weight(a)).find(weight)
  return choice==null?null:[choice]
}

const polyShapes=[
 [[0,0],[1,0]],[[0,0],[0,1]],[[0,0],[1,0],[2,0]],
 [[0,0],[0,1],[0,2]],[[0,0],[0,1],[1,1]],[[0,0],[1,0],[0,1],[1,1]],
 [[0,0],[1,0],[2,0],[1,1]],[[0,0],[1,0],[1,1],[2,1]],
 [[0,0],[0,1],[0,2],[1,2],[2,2]],[[0,0],[1,0],[2,0],[3,0]],
 [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]]
]
function refill(s){
  s.rack=series(3).map((_,i)=>({
    shape:polyShapes[random(s,Math.min(polyShapes.length,s.level+6))],c:(i+s.moves+s.level)%5
  }))
}
export function placement(s,i,j){
  const piece=s.rack[i],n=s.n
  if(!piece||!Number.isInteger(j)||!fits(n,piece.shape,j,s.grid.map(c=>c!==null)))return null
  const cells=footprint(n,piece.shape,j)
  const lines=[],remove=new Set()
  for(const axis of [0,1])for(let a=0;a<n;a++){
    const line=series(n).map(k=>axis?a*n+k:k*n+a)
    if(line.every(k=>s.grid[k]!==null||cells.includes(k))){
      lines.push(line);line.forEach(k=>remove.add(k))
    }
  }
  return {cells,count:lines.length,remove:[...remove]}
}
function blockHint(s,first=false){
  let best=null,value=-1
  for(const i of series(3))if(s.rack[i])for(let j=0;j<s.n*s.n;j++){
    const hit=placement(s,i,j)
    if(!hit)continue
    if(first)return [i,j]
    let v=hit.count*100+hit.cells.length
    for(const p of hit.cells)for(const [dx,dy] of directions){
      const k=offset(s.n,p,dx,dy)
      if(k===-1||s.grid[k]!==null)v++
    }
    if(v>value){best=[i,j];value=v}
  }
  return best
}
function place(s,i,j){
  const result=placement(s,i,j)
  if(!result)return null
  result.c=s.rack[i].c
  result.cells.forEach(k=>s.grid[k]=result.c)
  result.remove.forEach(k=>s.grid[k]=null)
  s.score+=result.count;s.rack[i]=null
  if(!s.rack.some(Boolean))refill(s)
  if(!blockHint(s,true))s.status='lost'
  return result
}

// Gates span the middle two squares of a wall. A legal slide is a sequence
// of orthogonal unit translations of the entire piece, never a teleport.
export function gateCell(p,n){
  const w=Math.max(...p.shape.map(a=>a[0]))+1,h=Math.max(...p.shape.map(a=>a[1]))+1
  return [2,2*n+n-w,(n-h)*n+2,2*n][p.c]
}
export function routes(s,i,from=s.pieces[i]?.pos){
  const piece=s.pieces[i],n=s.n
  const paths=new Map()
  if(!piece||piece.gone)return paths
  const taken=[]
  for(const p of s.pieces)if(!p.gone&&piece!==p)footprint(n,p.shape,p.pos).forEach(k=>taken[k]=true)
  for(const k of s.walls)taken[k]=true
  if(!fits(n,piece.shape,from,taken))return paths
  paths.set(from,[])
  for(const [pos,path] of paths){
    if(pos!==from&&pos===gateCell(piece,n))continue
    for(const [dx,dy] of directions){
      const to=offset(n,pos,dx,dy)
      if(!paths.has(to)&&fits(n,piece.shape,to,taken))paths.set(to,[...path,to])
    }
  }
  return paths
}
function gateLayout(s){
  s.n=6
  s.walls=[[],[7],[7,28],[10,25],[7,28,10]][s.level-1]
  // Scramble backwards from each exit. Each insertion has a verified return path.
  for(let attempt=0;attempt<150;attempt++){
    s.pieces=[]
    const count=s.level+3
    for(let j=0;j<count;j++){
      const c=j%4
      const shape=j===0&&s.level>1?polyShapes[5]:j===1&&s.level>2?polyShapes[4]:polyShapes[c%2]
      const p={shape,c}
      p.pos=gateCell(p,6)
      s.pieces.push(p)
      const options=[...routes(s,j)].filter(([k,path])=>path.length>0)
      options.sort((a,b)=>b[1].length-a[1].length)
      if(!options.length)break
      p.pos=choose(s,options.slice(0,Math.ceil(options.length*.55)))[0]
      if(j===count-1){s.goal=count;return}
    }
  }
  throw Error('Gate layout unavailable')
}
// A single gesture follows one straight segment. Hints use the first
// segment of the shortest route instead of taking over the whole puzzle.
export function slides(s,i){
  const moves=new Map(),p=s.pieces[i]
  if(!p||p.gone)return moves
  for(const [k,path] of routes(s,i)){
    const d=path[0]-p.pos
    if(path.length&&path.every((v,t)=>v===p.pos+d*(t+1)))moves.set(k,path)
  }
  return moves
}
function slide(s,i,j){
  const path=slides(s,i).get(j)
  if(!path?.length)return null
  const p=s.pieces[i];p.pos=j
  if(j===gateCell(p,s.n)){p.gone=true;s.score++}
  return {path,escaped:p.gone}
}
export function advise(s){
  if(s.id==='yarn')return yarnHint(s)
  if(s.id==='blocks')return blockHint(s)
  if(s.id==='bus'){
    const legal=s.paths.map((p,i)=>i).filter(i=>clear(s,i))
    const k=legal.find(i=>s.paths[i].c===s.queue[0])??legal[0]
    return k==null?null:[k]
  }
  for(let i=s.pieces.length-1;i>=0;i--){
    const j=gateCell(s.pieces[i],s.n)
    const path=routes(s,i).get(j)
    if(path?.length){
      const start=s.pieces[i].pos,d=path[0]-start
      let k=path[0]
      for(const next of path.slice(1)){
        if(next-k!==d)break
        k=next
      }
      return [i,k]
    }
  }
  return null
}
export function moveSet(s,i,j){
  if(s.status!=='play'||!Number.isInteger(i)||i<0)return null
  const result=({bus:boardBus,yarn:wind,blocks:place,gates:slide})[s.id](s,i,j)
  if(result){
    s.moves++
    if(s.score>=s.goal)s.status='won'
  }
  return result
}
