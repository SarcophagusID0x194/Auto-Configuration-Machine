import {levels} from './levels.js'

export const LAP=5.6, GAP=.34, LIMIT=5, START=.31
export const stepFor = n => 442/n
export const at = (i,n) => 300+(i-(n-1)/2)*stepFor(n)
const sideLength=468+Math.PI*16.5

// Travel starts at bottom centre. Each straight section scans one side of the grid.
export function track(t){
  const u = (t*4+.5)%4, side=Math.floor(u), d=(u-side-.5)*sideLength
  let x=-d,y=267
  if(Math.abs(d)>234){
    const a=(Math.abs(d)-234)/33
    x=-Math.sign(d)*(234+33*Math.sin(a))
    y=234+33*Math.cos(a)
  }
  switch(side){
    case 0:return {x:300+x,y:300+y}
    case 1:return {x:300-y,y:300+x}
    case 2:return {x:300-x,y:300-y}
    default:return {x:300+y,y:300-x}
  }
}

function raysFor(n){
  const rays=[]
  for(let s=0;s<4;s++)for(let j=0;j<n;j++){
    const i=s<2?n-1-j:j
    const start=[n*(n-1)+i,i*n,i,i*n+n-1][s]
    const time=(s+(at(j,n)-300)/sideLength)/4
    rays.push({time:time<0?time+1:time,start,inc:[-n,1,n,-1][s]})
  }
  return rays.sort((a,b)=>a.time-b.time)
}
function target(cells,n,ray){
  let i=ray.start
  for(let j=0;j<n;j++,i+=ray.inc)if(cells[i])return i
  return -1
}

// Deal packets against a simulated playthrough. Reuse partial packets before
// introducing another colour. The resulting order is a solution when sent individually.
function deal({cells,n},rays,index){
  const grid=cells.slice(), counts={}, order=[], waiting=[]
  for(const c of grid) if(c) counts[c]=(counts[c]||0)+1
  const intro=index===0?['p','k','o','y']:[]
  let remaining=Object.values(counts).reduce((a,b)=>a+b)
  while(remaining){
    const scores={}
    for(const ray of rays){
      const c=grid[target(grid,n,ray)]
      if(c)scores[c]=(scores[c]||0)+1
    }
    const ranked=Object.keys(scores).sort((a,b)=>scores[b]-scores[a])
    const best=ranked.find(c=>waiting.some(bot=>bot.c===c&&scores[c]>=4))
    const c=intro.shift()||best||ranked[0]
    let bot=waiting.find(b=>b.c===c)
    if(!bot){
      const max=26+index
      const preferred=Math.max(14+index,Math.min(max,scores[c]||0))
      const ammo=counts[c]<preferred+6?counts[c]:preferred
      counts[c]-=ammo
      bot={c,ammo}
      order.push({...bot})
      waiting.push(bot)
    }
    for(const ray of rays){
      const i=target(grid,n,ray)
      if(grid[i]!==c)continue
      grid[i]=''
      remaining--
      if(--bot.ammo===0){waiting.splice(waiting.indexOf(bot),1);break}
    }
    if(waiting.length>=LIMIT)throw Error('No free slots in deal')
  }
  const lanes=[[],[],[],[]]
  // Vary lanes while leaving each group of four accessible.
  order.forEach((bot,i)=>{
    const row=Math.floor(i/4)
    const col=row===0 ? i : (row%2?3-i%4:i%4)
    lanes[col].push(bot)
  })
  return {lanes}
}

export class Game{
  constructor(index,emit=()=>{}){
    const level=levels[index]
    this.index=index
    this.n=level.n
    this.cells=level.cells.slice()
    this.total=this.left=this.cells.filter(Boolean).length
    this.rays=raysFor(this.n)
    Object.assign(this,deal(level,this.rays,index))
    this.bench=Array(LIMIT).fill(null)
    this.active=[]
    this.status='play'
    this.emit=emit
    this.clock=0
    this.next=0
  }
  launch(from,i){
    if(this.status!=='play'||this.active.length>=LIMIT)return false
    const stored=from==='bench'
    const bot=stored?this.bench[i]:this.lanes[i][0]
    if(!bot)return false
    if(stored)this.bench[i]=null
    else this.lanes[i].shift()
    bot.start=Math.max(this.clock+START,this.next)
    this.next=bot.start+GAP
    bot.ray=0
    this.active.push(bot)
    this.emit('launch',bot)
    return true
  }
  tick(dt){
    if(this.status!=='play')return
    this.clock+=dt
    for(let j=0;j<this.active.length;j++){
      const b=this.active[j], t=(this.clock-b.start)/LAP
      if(t<0)continue
      while(b.ammo && b.ray<this.rays.length && this.rays[b.ray].time<=t){
        const ray=this.rays[b.ray++], i=target(this.cells,this.n,ray)
        if(this.cells[i]!==b.c)continue
        this.cells[i]=''
        this.left--; b.ammo--
        this.emit('hit',b,i,ray.time)
      }
      if(b.ammo && t<1)continue
      this.active.splice(j--,1)
      if(!b.ammo)this.emit('empty',b)
      else {
        const i=this.bench.indexOf(null)
        if(i!==-1)this.bench[i]=b
        this.emit('back',b,i)
        if(i<0 || !this.bench.includes(null)){
          this.status='lost'
          return
        }
      }
      if(!this.left){this.status='won';return}
    }
  }
}
