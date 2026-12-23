// Each pack uses serializable state and a deterministic seed. Inputs are cell IDs.
export function random(s,n){
  s.seed=(Math.imul(1664525,s.seed)+1013904223)>>>0
  return Math.floor(s.seed/4294967296*n)
}
function shuffle(s,a){
  for(let i=a.length-1;i>0;i--){
    const j=random(s,i+1); [a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
const range=n=>Array.from({length:n},(_,i)=>i)
const swap=(a,i,j)=>{[a[i],a[j]]=[a[j],a[i]]}
export function create(id,level=1,seed=levelSeed(id,level)){
  if(!Number.isInteger(level)||level<1||level>5)throw RangeError('Level must be 1–5')
  const s={id,level,seed,score:0,moves:0,status:'play'}
  if(id==='merge'){
    s.n=5;s.goal=level+4;s.left=28+level*10
    s.board=shuffle(s,[...range(14).map(i=>i%(level+2)),...Array(11).fill(-1)])
  }else if(id==='match'){
    s.n=7;s.goal=36+level*12;s.left=21+level;s.types=level<3?5:6
    freshBoard(s)
  }else if(id==='stack'){
    s.tray=[];s.n=6;s.tiles=[]
    // A solution order first, then shuffle each small group of triples.
    // At most three unfinished types before any scheduled triple resolves.
    for(let z=0;z<level+1;z++){
      const w=6-z%2
      for(let y=0;y<w;y++)for(let x=0;x<w;x++){
        if(z%2 && x===2 && y===2)continue
        if(z>=2 && (x+y)%3===0)continue
        s.tiles.push({x:x+z%2*.5,y:y+z%2*.5,z})
      }
    }
    s.tiles.splice(s.tiles.length-s.tiles.length%3)
    const order=[]
    while(order.length<s.tiles.length){
      const open=s.tiles.filter(t=>!t.planned&&!s.tiles.some(u=>!u.planned&&covers(u,t)))
      const tile=open[random(s,open.length)]
      tile.planned=true;order.push(tile)
    }
    const batch=level===1?6:9
    for(let a=0;a<order.length;a+=batch){
      const kinds=shuffle(s,range(Math.min(8,level+4))).slice(0,Math.min(batch,order.length-a)/3)
      shuffle(s,kinds.flatMap(k=>[k,k,k])).forEach((k,i)=>{
        const t=order[a+i];delete t.planned;t.k=k;t.rank=a+i
      })
    }
    s.goal=order.length
  }else if(id==='arrows'){
    s.n=6+level;s.lives=3;s.paths=arrows(s);s.goal=s.paths.length
  }else throw Error('Unknown pack '+id)
  return s
}
function covers(u,t){return !u.gone&&u.z>t.z&&Math.abs(t.x-u.x)<1&&Math.abs(t.y-u.y)<1}
export function free(s,i){
  const t=s.tiles[i]
  return !!t&&!t.gone&&!s.tiles.some(u=>covers(u,t))
}
function matches(s){
  const a=s.board,n=s.n,hits=new Set()
  for(let i=0;i<a.length;i++)for(const d of [1,n]){
    if(d===1&&i%n>=n-2)continue
    if(a[i]===a[i+d]&&a[i]===a[i+2*d])for(let j=0;j<3;j++)hits.add(i+j*d)
  }
  return [...hits]
}
function freshBoard(s){
  do{
    s.board=[]
    for(let i=0;i<s.n**2;i++){
      const a=s.board,n=s.n
      let k
      do{k=random(s,s.types)}while((i%n>1&&a[i-1]===k&&a[i-2]===k)||(a[i-n]===k&&a[i-2*n]===k))
      a.push(k)
    }
  }while(!hint(s))
}
function adjacent(n,i,j){
  return Math.abs(i%n-j%n)+Math.abs(Math.floor(i/n)-Math.floor(j/n))===1
}
function possible(s,i,j){
  if(j<0||j>=s.board.length||!adjacent(s.n,i,j))return false
  swap(s.board,i,j)
  const yes=matches(s).length>0
  swap(s.board,i,j)
  return yes
}
function cascade(s,events){
  const a=s.board,n=s.n
  for(let hit=matches(s);hit.length;hit=matches(s)){
    events.push({board:a.slice(),hit})
    s.score+=hit.length
    for(const i of hit)a[i]=-1
    for(let x=0;x<n;x++){
      let dest=n-1
      for(let y=n-1;y>=0;y--)if(a[y*n+x]>=0)a[(dest--)*n+x]=a[y*n+x]
      while(dest>=0)a[(dest--)*n+x]=random(s,s.types)
    }
  }
  if(s.score<s.goal&&s.left>0&&!hint(s)){freshBoard(s);events.reshuffle=true}
}
// Peel outer cells first. Each new head has a clear exit through earlier paths.
function step(n,i,d){
  const j=i+d
  return j>=0&&j<n*n&&adjacent(n,i,j)?j:-1
}
function ray(n,i,d){
  const cells=[]
  while((i=step(n,i,d))!==-1)cells.push(i)
  return cells
}
function arrows(s){
  const n=s.n,dirs=[1,-1,n,-n],pool=new Set(range(n*n)),paths=[]
  while(pool.size){
    const choices=[]
    for(const h of pool)for(const d of dirs){
      const neck=step(n,h,-d)
      if(pool.has(neck)&&ray(n,h,d).every(p=>!pool.has(p)))choices.push([h,d,neck])
    }
    if(!choices.length)break // isolated dots
    const [h,d,b]=choices[random(s,choices.length)]
    const cells=[h,b];pool.delete(h);pool.delete(b)
    let heading=-d
    const length=3+random(s,2+s.level)
    while(cells.length<length){
      const tail=cells.at(-1)
      const options=dirs.filter(t=>pool.has(step(n,tail,t)))
      if(!options.length)break
      if(!options.includes(heading)||random(s,3)===0)heading=options[random(s,options.length)]
      const next=tail+heading
      cells.push(next);pool.delete(next)
    }
    paths.push({cells,d})
  }
  return paths
}
export function clear(s,i){
  const path=s.paths[i]
  if(!path||path.gone)return false
  const out=ray(s.n,path.cells[0],path.d)
  return !s.paths.some(p=>!p.gone&&p.cells.some(j=>out.includes(j)))
}
export function hint(s){
  if(s.id==='stack'){
    const a=s.tiles.map((t,i)=>({...t,i})).filter(t=>free(s,t.i))
    const count=k=>s.tray.filter(v=>v===k).length
    a.sort((a,b)=>count(b.k)-count(a.k)||a.rank-b.rank)
    const t=a.find(t=>count(t.k)===2)||a.sort((a,b)=>a.rank-b.rank)[0]
    return t?[t.i]:null
  }
  if(s.id==='arrows'){
    const i=s.paths.findIndex((p,i)=>clear(s,i))
    return i<0?null:[i]
  }
  for(const i of s.board.keys()){
    if(s.id==='merge'){
      if(s.board[i]<0)continue
      const j=s.board.indexOf(s.board[i],i+1)
      if(j!==-1)return [i,j]
    }else for(const j of [i+1,i+s.n])if(possible(s,i,j))return [i,j]
  }
  return null
}
export function play(s,i,j){
  if(s.status!=='play'||!Number.isInteger(i))return null
  const events=[]
  if(s.id==='merge'||s.id==='match'){
    const a=s.board
    if(!Number.isInteger(j)||a[i]==null||a[j]==null||i===j||a[i]<0)return null
    if(s.id==='merge'){
      if(a[j]<0){swap(a,i,j);return events}
      if(a[j]!==a[i])return null
      a[i]=-1;a[j]++
      s.score=Math.max(s.score,a[j])
      const spaces=shuffle(s,range(a.length).filter(k=>a[k]<0))
      // Two fresh fruits per merge until full, one thereafter.
      for(const pos of spaces.slice(0,2))a[pos]=random(s,s.level+2)
      s.left--; if((!s.left||!hint(s))&&s.score<s.goal)s.status='lost'
    }else{
      if(!possible(s,i,j))return null
      swap(a,i,j);s.left--;cascade(s,events)
      if(!s.left&&s.score<s.goal)s.status='lost'
    }
  }else if(s.id==='stack'){
    if(!free(s,i))return null
    const t=s.tiles[i];t.gone=true;s.score++
    const pos=s.tray.lastIndexOf(t.k)
    s.tray.splice(pos<0?s.tray.length:pos+1,0,t.k)
    if(s.tray.filter(k=>k===t.k).length===3)s.tray=s.tray.filter(k=>k!==t.k)
    if(s.tray.length>=7)s.status='lost'
  }else{
    const p=s.paths[i]
    if(!p||p.gone)return null
    if(!clear(s,i)){
      if(--s.lives===0)s.status='lost'
      events.blocked=true
    }else{p.gone=true;s.score++}
  }
  s.moves++
  if(s.score>=s.goal)s.status='won'
  return events
}

export function levelSeed(id,level){
  if(id==='merge')return [44,7,1,2,2][level-1]
  if(id==='match')return 1
  return level*1907+54
}
