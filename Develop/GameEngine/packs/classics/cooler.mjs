// A shelf owns its full queue of three-wide layers. Empty front slots stay
// null until all three have been picked. The renderer never advances stock.
export const drinkNames=['莓果汽水','鲜橙汁','纯牛奶','青柠茶','葡萄汽水','冰咖啡','桃桃奶','柠檬水','薄荷苏打']
export const coolerBays=3, coolerRows=6
export function coolerGame(level=1){
 if(!Number.isInteger(level)||level<1||level>5)throw RangeError('1–5')
 const seed=[43,24,15,87,793][level-1]
 let rand=seed
 const next=n=>{rand=(Math.imul(rand,1664525)+1013904223)>>>0;return Math.floor(rand*n/4294967296)}
 const count=[7,8,9,9,9][level-1],goal=[6,9,12,15,18][level-1]
 const flavors=Array.from({length:count},(_,i)=>(i+(level-1)*2)%count)
 const requests=Array.from({length:goal},(_,i)=>({id:i,k:flavors[i%count],left:3}))
 const fridges=Array.from({length:coolerBays*coolerRows},()=>[[],[]])
 // Later stages add a third layer to selected shelves.
 for(let j=0;j<Math.max(0,level-3)*coolerRows;j++)fridges[(j*5+level)%fridges.length].push([])
 const total=fridges.reduce((n,r)=>n+r.length*3,0)
 const qty=Array(count).fill(0)
 for(const t of requests)qty[t.k]+=3
 for(let j=0;j<total-goal*3;j++)qty[flavors[(j+3)%count]]++
 const layers=fridges.flatMap(r=>r.map((a,index)=>({a,index}))).sort((a,b)=>a.index-b.index)
 // Allocate three distinct SKUs per layer. Keep some popular drinks at the back.
 const quota=qty.map((n,k)=>flavors.indexOf(k)<3?2:n)
 for(const [j,{a,index}] of layers.entries()){
  const candidates=flavors.map(k=>({k,score:qty[k]+next(100)/46}))
   .filter(({k})=>qty[k]&&(index||quota[k]))
   .sort((u,v)=>v.score-u.score)
  const required=layers.length-j
  candidates.sort((u,v)=>Number(qty[v.k]===required)-Number(qty[u.k]===required))
  if(candidates.length<3)throw Error('Invalid cooler layout')
  for(const {k} of candidates.slice(0,3)){a.push(k);qty[k]--;quota[k]--}
  for(let i=2;i>0;i--){const q=next(i+1);[a[i],a[q]]=[a[q],a[i]]}
 }
 // Distribute the initial order matches across cabinets and shelf heights.
 for(let i=fridges.length-1;i>0;i--){
  const j=next(i+1)
  ;[fridges[i],fridges[j]]=[fridges[j],fridges[i]]
 }
 return {id:'cooler',level,goal,fridges,orders:requests.splice(0,3),pending:requests,buffer:[],capacity:6,score:0,status:'play',moves:0}
}
export function drinkAt(s,i){
 return Number.isInteger(i)&&i>=0&&i<s.fridges.length*3?s.fridges[Math.floor(i/3)][0]?.[i%3]??null:null
}
function ticket(s,k){return s.orders.findIndex(o=>o?.k===k)}
export function takeDrink(s,i){
 const k=drinkAt(s,i)
 if(s.status!=='play'||k==null)return null
 const row=s.fridges[Math.floor(i/3)]
 row[0][i%3]=null
 const cleared=row[0].every(d=>d==null)
 if(cleared)row.shift()
 s.moves++
 const flights=[]
 function serve(kind,slot,from){
  const order=s.orders[slot]
  if(!--order.left){
   s.score++
   const next=s.pending.findIndex(t=>ticket(s,t.k)<0)
   s.orders[slot]=s.pending.splice(Math.max(0,next),1)[0]??null
  }
  flights.push({kind,slot,from,after:s.orders[slot]&&{...s.orders[slot]},complete:!order.left})
 }
 const target=ticket(s,k)
 if(target<0){
  s.buffer.push(k)
  flights.push({kind:k,slot:-1,from:-1})
  if(s.buffer.length===s.capacity)s.status='lost'
 }else{
  serve(k,target,-1)
  for(;;){
   const from=s.buffer.findIndex(d=>ticket(s,d)>=0)
   if(from<0)break
   const [d]=s.buffer.splice(from,1)
   serve(d,ticket(s,d),from)
  }
 }
 if(s.score===s.goal)s.status='won'
 return {flights,advance:cleared&&row.length>0,cleared}
}
// Prefer current orders, then clear the least expensive shelf hiding a match.
export function coolerHint(s){
 if(s.status!=='play')return null
 let best=null,rank=-Infinity
 for(let i=0;i<s.fridges.length*3;i++){
  const k=drinkAt(s,i)
  if(k==null)continue
  const row=s.fridges[Math.floor(i/3)],j=ticket(s,k)
  const cost=row[0].filter(v=>v!=null).length
  const useful=a=>(a||[]).filter(v=>ticket(s,v)>=0).length
  if(j<0&&(cost+s.buffer.length>=s.capacity||!row[1]))continue
  const value=(j>=0?200-s.orders[j].left*10:0)+useful(row[1])*10+useful(row[2])-cost*4
  if(value>rank){rank=value;best=i}
 }
 return best
}
