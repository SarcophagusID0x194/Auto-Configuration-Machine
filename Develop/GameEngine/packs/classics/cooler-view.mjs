function renderTickets(orders,buffer){
 $('#orders').innerHTML=orders.map((o,j)=>{
  if(!o)return '<div class="ticket served">✓ 已送达</div>'
  return `<div class="ticket" data-ticket="${j}" aria-label="${drinkNames[o.k]}还需${o.left}件">
   ${customer(o.id)}<div class="wish">${sip(o.k)}<b>×${o.left}</b></div>
   <div class="checks">${range(3).map(n=>'<i class="'+(3-o.left>n?'filled':'')+'"></i>').join('')}</div></div>`
 }).join('')
 $('#tray').innerHTML=`<div class="reserve ${buffer.length>=s.capacity-1?'danger':''}"><span>待选区<br>${buffer.length} / ${s.capacity}</span>`+
 range(s.capacity).map(j=>`<div data-hold="${j}">${buffer[j]!=null?sip(buffer[j]):''}</div>`).join('')+'</div>'
}
function renderCooler(){
 if(!$('#orders'))$('#board').insertAdjacentHTML('beforebegin','<div id="orders"></div>')
 renderTickets(s.orders,s.buffer)
 $('#board').innerHTML='<div class="market" style="--rows:'+coolerRows+'">'+range(coolerBays).map(bay=>{
  const panels=range(coolerRows).map(row=>{
   const line=bay*coolerRows+row,layers=s.fridges[line]
   return `<div class="bayRow" data-row="${line}">`+range(3).map(col=>{
    const i=line*3+col,k=drinkAt(s,i),next=layers[1]?.[col]
    return `<button data-sip="${i}" class="stock ${lit[0]===i?'suggest':''}"
     aria-label="${bay+1}柜${row+1}行${col+1}列 ${k!=null?drinkNames[k]:next!=null?'后排'+drinkNames[next]+'未解锁':'已售空'}" ${k==null?'disabled':''}>
     ${next!=null?'<span class="behind">'+sip(next)+'</span>':''}
     ${k!=null?'<span class="front">'+sip(k)+'</span>':''}</button>`
   }).join('')+`<div class="shelfEdge">${range(layers.length).map(()=>'<i></i>').join('')}</div></div>`
  }).join('')
  return '<div class="fridge"><div class="fridgeTop">✦</div>'+panels+'</div>'
 }).join('')+'</div>'
}
function coolerTip(){
 const i=coolerHint(s)
 lit=i==null?[]:[i]
 draw(i==null?'待选区空间不足，试试撤销。':s.orders.some(o=>o?.k===drinkAt(s,i))?'取出发光的'+drinkNames[drinkAt(s,i)]+'，送到上方订单。':'先放入待选区，清空这一排让后面的饮料上前。')
}
async function flyDrink(k,from,to){
 const a=from.getBoundingClientRect(),b=to.getBoundingClientRect()
 const x=a.left+a.width/2,y=a.top+a.height/2
 const dx=b.left+b.width/2-x,dy=b.top+b.height/2-y
 const el=document.createElement('div')
 el.className='sodaFlight';el.style.left=x+'px';el.style.top=y+'px'
 el.innerHTML=sip(k);document.body.append(el)
 try{
  await el.animate([{transform:'translate(-50%,-50%) scale(.83)'},
   {transform:`translate(calc(-50% + ${dx*.47+17}px),calc(-50% + ${dy*.5-25}px)) rotate(17deg) scale(1.17)`},
   {transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) rotate(-6deg) scale(.64)`}],{duration:255,easing:'ease-in-out'}).finished
 }finally{el.remove()}
}
async function coolerPick(i){
 if(busy||s.status!=='play')return
 const prev=structuredClone(s),result=takeDrink(s,i)
 if(!result)return
 rememberGarden(prev);busy=true;lit=[]
 const orders=prev.orders.slice(),buffer=prev.buffer.slice()
 const shelf=$('[data-row="'+Math.floor(i/3)+'"]')
 const btn=$('[data-sip="'+i+'"]')
 btn.disabled=true;btn.classList.remove('suggest')
 if(dimensional)stage.take(i)
 btn.querySelector('.front').remove()
 const first=result.flights[0]
 tone(first.slot<0?320:640)
 try{
  for(const f of result.flights){
   const from=f.from<0?btn:$('[data-hold="'+f.from+'"]')
   const to=f.slot<0?$('[data-hold="'+buffer.length+'"]'):$('[data-ticket="'+f.slot+'"] .wish svg')
   if(f.from>=0)from.firstElementChild.style.visibility='hidden'
   await flyDrink(f.kind,from,to)
   if(f.from>=0)buffer.splice(f.from,1)
   if(f.slot<0)buffer.push(f.kind)
   else orders[f.slot]=f.after
   if(f.complete){
    tone(960)
    const ticket=$('[data-ticket="'+f.slot+'"]')
    ticket.classList.add('delivered')
    await wait(165)
   }
   renderTickets(orders,buffer)
   const dest=f.slot<0?$('[data-hold="'+(buffer.length-1)+'"]'):$('#orders').children[f.slot]
   dest.animate([{scale:.85},{scale:1.08},{scale:1}],{duration:185})
  }
  if(result.advance){
   tone(760,.1)
   if(dimensional)await stage.stock(i)
   else{
    shelf.classList.add('restock')
    await wait(250)
   }
  }
 }finally{
  busy=false
  const message=result.flights.length>1?'新订单来了，待选区自动送出 '+(result.flights.length-1)+' 件。':
   result.advance?'这一排已取空，后排三件一起补上。':
   s.buffer.length===s.capacity-1?'只剩一个空位，再放一件就会失败！':
   first.slot<0?'暂放待选区，新订单需要时会自动送出。':
   first.complete?'订单完成！':'取完同一排的三件，后排才会一起上前。'
  draw(message)
  if(s.status!=='play')finish()
 }
}
function bindCooler(){
 const queue=[]
 let running=false
 async function drain(){
  running=true
  try{
   while(queue.length&&s.status==='play'){
    const i=queue.shift()
    await coolerPick(i)
   }
  }finally{running=false;queue.length=0}
 }
 $('#board').onclick=e=>{
  const item=e.target.closest('[data-sip]')
  if(!item||item.disabled||s.status!=='play')return
  const i=+item.dataset.sip
  // Accept rapid taps on different front bottles, never a second tap on a shadow.
  if(queue.includes(i)||drinkAt(s,i)==null)return
  queue.push(i)
  if(!running)drain()
  else item.classList.add('queued')
 }
}
