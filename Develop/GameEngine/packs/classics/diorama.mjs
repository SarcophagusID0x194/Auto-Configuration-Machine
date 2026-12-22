// One renderer per page. Reuse geometry and materials across moves, release on exit.
function createDiorama(T){
 const cache=new Map(),objects=new Map(),pads=new Map()
 const C=Math.cos(Math.PI/6),dark='#243b59',gold='#ffce25',white='#fff6dc'
 let renderer,scene,camera,base,runner,thread,needle,ride,shop
 const get=(key,create)=>{
  if(!cache.has(key))cache.set(key,create())
  return cache.get(key)
 }
 function ready(){
  if(renderer)return !renderer.getContext().isContextLost()
  try{
   const canvas=document.createElement('canvas')
   canvas.className='world';canvas.setAttribute('aria-hidden','true')
   const context=canvas.getContext('webgl2',{antialias:true,alpha:true})
   if(!context)return false
   renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true})
   canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    if(dimensional&&s){pauseSnow();dimensional=false;draw();flatFallback()}
   })
   return true
  }catch(err){console.warn(err);return false}
 }
 function clear(){
  objects.clear();pads.clear()
  for(const m of cache.values()) {m.map?.dispose();m.dispose()}
  cache.clear()
  renderer?.domElement.remove()
  renderer?.renderLists.dispose()
  scene=camera=base=runner=thread=needle=ride=shop=null
 }
 function material(color){
  if(typeof color==='object')return color
  return get('m'+color,()=>new T.MeshPhongMaterial({color,shininess:32,specular:0x34303a}))
 }
 function at(parent,obj,x,y,z){
  obj.position.set(x,-y,z);parent.add(obj);return obj
 }
 const group=(p,x=0,y=0,z=0,size=1)=>{
  const g=at(p,new T.Group(),x,y,z);g.scale.setScalar(size);return g
 }
 const mesh=(p,geo,color,x,y,z)=>at(p,new T.Mesh(geo,material(color)),x,y,z)
 function box(p,c,x,y,z,w,h,d,r=0){
  const key=[w,h,d,r].map(v=>v.toFixed(4)).join(',')
  const geo=get('b'+key,()=>r?new T.RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d))
  return mesh(p,geo,c,x,y,z)
 }
 function orb(p,c,x,y,z,w,h=w,d=w){
  const m=mesh(p,get('orb',()=>new T.SphereGeometry(1,20,14)),c,x,y,z)
  m.scale.set(w,h,d);return m
 }
 function ring(p,c,x,y,z,r,d){
  return mesh(p,get('ring'+r+','+d,()=>new T.TorusGeometry(r,d,9,40)),c,x,y,z)
 }
 function disc(p,c,x,y,z,r,h,top=r,segments=32){
  const m=mesh(p,get('d'+[r,h,top,segments],()=>new T.CylinderGeometry(top,r,h,segments)),c,x,y,z)
  m.rotation.x=Math.PI/2;return m
 }
 function rod(p,c,x,y,z,u,v,w,r){
  const obj=mesh(p,get('rod',()=>new T.CylinderGeometry(1,1,1,12)),c,(x+u)/2,(y+v)/2,(z+w)/2)
  const axis=obj.position.clone().set(u-x,y-v,w-z)
  obj.scale.set(r,axis.length(),r)
  obj.quaternion.setFromUnitVectors(obj.up,axis.normalize())
  return obj
 }
 function star(p,c,x,y,z,r){
  const geo=get('star',()=>{
   const shape=new T.Shape()
   for(let i=0;i<10;i++){
    const a=i*Math.PI/5,r=i%2?.52:1
    shape[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a))
   }
   shape.closePath()
   return new T.ExtrudeGeometry(shape,{depth:.26,bevelSize:.06,bevelThickness:.07,bevelSegments:3})
  })
  const m=mesh(p,geo,c,x,y,z);m.scale.setScalar(r);return m
 }
 function label(p,text,x,y,z,size,color=dark){
  const mat=get('l'+text+color,()=>{
   const c=document.createElement('canvas');c.width=c.height=128
   const ctx=c.getContext('2d')
   ctx.font='900 '+(String(text).length>1?72:102)+'px "Microsoft Yahei",sans-serif'
   ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,64,68)
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
   return new T.MeshBasicMaterial({map,alphaTest:.24})
  })
  const m=mesh(p,get('plane',()=>new T.PlaneGeometry()),mat,x,y,z)
  m.scale.setScalar(size);return m
 }
 function shade(p,x,y,z,w,h){
  const mat=get('shade',()=>new T.MeshBasicMaterial({color:0x211330,transparent:true,opacity:.24,depthWrite:false}))
  const m=disc(p,mat,x,y,z,1,.009);m.scale.set(w,1,h);return m
 }
 const kit={box,group,orb,ring,rod,star,disc,shade,label,mesh,get,material}
 const toy=toyModels(T,kit)
 function setup(ski=false){
  objects.clear();pads.clear()
  scene=new T.Scene()
  const board=$('#board'),canvas=renderer.domElement
  board.append(canvas)
  const size=Math.min(ski?760:1152,Math.max(640,board.clientWidth*2))
  const height=s.fridges?Math.round(size*board.clientHeight/board.clientWidth):size
  if(canvas.width!==size||canvas.height!==height)renderer.setSize(size,height,false)
  const key=new T.DirectionalLight(0xfff3dd,2.15)
  key.position.set(-40,55,85);scene.add(key)
  scene.add(new T.HemisphereLight(0xfffaff,0xb8c6ef,1.71))
  const fill=new T.DirectionalLight(0xd8eeff,.87)
  fill.position.set(50,-66,24);scene.add(fill)
  if(s.fridges){
   shop=stockScene(T,kit,scene,canvas)
   camera=shop.camera
   return
  }
  if(ski){
   ride=skiScene(T,kit,scene)
   camera=ride.camera
   return
  }
  camera=new T.OrthographicCamera(-50,50,50,-50,.1,500)
  camera.position.set(50,-150,200*C);camera.lookAt(50,-50,0)
  base=group(scene)
  const tint={mahjong:'#15846d',arrows:'#faeacb',room:'#d5886c',flowers:'#ffdc9c',cats:'#35546a',water:'#526b92',bus:'#4d6477'}
  const dy=s.things?13:0,h=s.things?71:99
  box(base,'#152c40',50,50+dy,-5,99,h,5,2.35)
  box(base,tint[s.id]||'#354f69',50,50+dy,-2.1,99,h,4,1.9)
 }
 function paint(){if(scene)renderer.render(scene,camera)}
 function loc(el){
  const r=el.getBoundingClientRect(),v=renderer.domElement.getBoundingClientRect(),f=100/v.width
  return [(r.x-v.x+r.width/2)*f,50+((r.y-v.y+r.height/2)*f-50)/C,r.width*f,r.height*f/C]
 }
 function pad(i,x,y,w,h,c,z=.02){
  const m=box(base,c,x,y,z,w,h,.73,.36)
  pads.set(i,m);return m
 }
 function placed(i,x,y,z,size){
  const g=group(base,x,y,z,size);objects.set(i,g);return g
 }
 function draw(values=s.board){
  setup()
  if(s.fridges)return paint()
  if(values){
   values.forEach((k,i)=>{
    const [x,y,w]=loc($('[data-i="'+i+'"]')),active=lit.includes(i)||chosen===i
    pad(i,x,y,w*.986,w*.986,active?gold:'#1d354e')
    if(k<0)return
    const g=placed(i,x,y+1,.55,w*.96)
    shade(g,.035,.096,0,.414,.368)
    const body=group(g,0,.099,active?.484:.38)
    body.rotation.x=.416
    toy.fruitModel(group(body,0,0,-.38),k)
    if(s.id==='merge'){
     disc(g,white,.345,.358,.28,.132,.058)
     label(g,k+1,.345,.357,.317,.231)
    }
   })
  }else if(s.tiles){
   const jade=s.id==='mahjong'
   for(const [i,t] of s.tiles.entries()){
    if(t.gone)continue
    const el=$(jade?'[data-g="'+i+'"]':'[data-i="'+i+'"]')
    const [x,y,w,h]=loc(el),on=chosen===i||lit.includes(i)
    const dz=jade?3.35:2.57,z=t.z*dz
    el.style.translate='0 '+(-(z+dz)*.5/C*renderer.domElement.clientWidth/el.offsetHeight)+'%'
    const g=placed(i,x,y,z,1)
    box(g,jade?'#21b994':'#b77b43',0,0,dz*.29,w*.984,h*.99,dz*.56,.68)
    box(g,on?gold:el.disabled?'#889597':white,0,0,dz*.746,w*.98,h*.986,dz*.56,.69)
    const top=group(g,0,0,dz*1.04,w*.935)
    if(jade)toy.jade(top,t.k)
    else{
     // A shallow sculpted fruit keeps the next physical layer above it.
     top.scale.z=.067*w
     toy.fruitModel(top,t.k)
    }
   }
  }else if(s.bins)containers()
  else if(s.things||s.pets)garden()
  else if(s.loom)knitting()
  else if(s.paths)routes()
  else puzzle()
  paint()
 }
 function containers(){
  s.bins.forEach((bin,i)=>{
   const [x,y,w,h]=loc(gEl(i)),active=chosen===i||lit.includes(i)
   const g=placed(i,x,y,active?1.55:.3,1)
   if(s.flowers){
    box(g,active?gold:'#c78048',0,0,.46,w,h,1.46,.71)
    box(g,active?'#fff389':'#ffecb0',0,0,1.25,w-.85,h-.85,.62,.3)
    rod(g,'#815036',-w*.46,0,2,w*.46,0,2,.54)
    bin.forEach((c,j)=>toy.flower(group(g,(j-1.5)*w/4,.85,1.91,w/4),c))
   }else{
    const r=Math.min(w*.376,7.4)
    const a=group(g,0,1.5,0)
    box(a,active?gold:'#9ad8f3',0,0,.81,r*2+1.65,36,1.88,.88)
    box(a,'#233e60',0,0,1.72,r*2+.22,34.75,.89,.42)
    for(let j=0;j<4;j++){
     const c=bin[j],dy=12.31-j*7.55
     if(c===undefined)continue
     const fluid=disc(a,dyes[c],0,dy,2.36,r,7.54)
     fluid.rotation.x=0;fluid.scale.z=.54
     label(a,tokenSigns[c],0,dy+1,2.4+r*.54,4.64)
    }
    for(const side of [-1,1])rod(a,active?gold:'#cbf2ff',r*side,16,2.33,r*side,-15,2.33,.57)
    const lip=ring(a,active?gold:'#b4edff',0,-16,2.63,r+.36,.87)
    lip.rotation.x=1.13;lip.scale.y=.59
    if(full(bin)){
     disc(a,'#127656',r*.62,15,7,3.01,.62)
     label(a,'✓',r*.62,15,7.36,5,'white')
    }
   }
  })
 }
 function garden(){
  if(s.pets){
   s.regions.forEach((c,i)=>{
    const [x,y,w]=loc(gEl(i))
    const on=lit.includes(i)
    box(base,on?'#ffe534':regionPaint[c],x,y,.75,w*.98,w*.98,1.65,.63)
    const g=placed(i,x,y,1.64,w)
    if(on)ring(g,'white',0,0,.05,.351,.046)
    if(s.pets.includes(i))toy.pet(group(g,0,.071,0,.96))
    else if(s.notes.includes(i))label(g,'×',0,0,.02,.92)
    else if(excluded(s,i))disc(g,dark,0,0,.029,.061,.036)
   })
  }else s.things.forEach((t,i)=>{
   if(t.gone)return
   const el=gEl(i),[x,y]=loc(el),w=el.offsetWidth/renderer.domElement.clientWidth*100
   const visible=visibleThing(s,i)
   const g=placed(i,x,y+1.64,visible?2.8:.15,w*.97)
   shade(g,.025,.113,.001,.438,.348)
   if(lit.includes(i))disc(g,'#fff35d',0,0,.008,.51,.046)
   const model=group(g)
   model.rotation.z=-t.angle*Math.PI/180
   if(!visible)model.scale.z=.11
   toy.object(model,t.k)
  })
 }

 function routes(){
  const bus=s.id==='bus',n=s.n
  const [x,y,w]=loc($(bus?'.lot':'#board>svg')),u=w/n
  const xy=k=>[x-w/2+(k%n+.5)*u,y-w/2+(Math.floor(k/n)+.5)*u]
  for(let k=0;k<n*n;k++){
   const [a,b]=xy(k)
   if(bus)pad(k,a,b,u*.93,u*.93,'#33495f')
   else disc(base,'#c1ad99',a,b,.018,.51,.32)
  }
  s.paths.forEach((p,i)=>{
   if(p.gone)return
   const [a,b]=xy(p.cells[0]),[e,f]=xy(p.cells[1])
   const on=lit.includes(i)
   if(bus){
    const g=placed(i,(a+e)/2,(b+f)/2+1.73,.61,u)
    g.rotation.z=-Math.atan2(b-f,a-e)
    box(g,'#132a3c',0,0,.009,1.998,.992,.05,.023)
    toy.bus(g,p.c)
    if(on){
     for(const d of [-1,1]){
      box(g,'#fff64c',0,.422*d,.751,1.81,.082,.08,.037)
      box(g,'#fff64c',.906*d,0,.751,.082,.922,.08,.037)
     }
    }
   }else{
    const c=on?'#f95726':['#12698b','#2260bc','#7040b1','#02846c'][i%4]
    const g=placed(i,0,0,0,1)
    const points=p.cells.map(xy)
    const dir=[a-e,b-f]
    function path(move){
     g.clear()
     const tip=[a+move*dir[0],b+move*dir[1]]
     const line=[tip]
     for(let j=0;j<points.length-1-move;j++)line.push(points[j])
     if(move<points.length-1){
      const k=points.length-1-Math.floor(move),t=move%1
      line.push(points[k].map((q,h)=>q*(1-t)+points[k-1][h]*t))
     }else line.push(tip.map((q,h)=>q-dir[h]*(points.length-1)))
     const r=u*.103
     for(let j=0;j<line.length;j++){
      const [v,l]=line[j]
      orb(g,c,v,l,r,r)
      if(j){
       const [xx,yy]=line[j-1]
       rod(g,'#c3ae91',xx+.29,yy+.57,.03,v+.29,l+.57,.03,r*.89)
       rod(g,c,xx,yy,r,v,l,r,r)
      }
     }
     for(const d of [-1,1]){
      const xx=tip[0]-dir[0]*.325+dir[1]*.286*d,yy=tip[1]-dir[1]*.325-dir[0]*.286*d
      rod(g,c,...tip,r,xx,yy,r,r)
      orb(g,c,xx,yy,r,r)
     }
    }
    path(0)
    g.userData.run=path
   }
  })
 }
 function puzzle(){
  const u=loc($(s.grid?'.matrix':'.maze'))[2]/s.n
  for(const el of document.querySelectorAll('#board [data-cell]')){
   const i=+(el.dataset.position??el.dataset.cell),[x,y,w]=loc(el)
   pad(i,x,y,w,w,s.grid?'#192e47':'#253b53')
   if(el.matches('.wall'))box(base,'#91a5b4',x,y,2.05,w,w,3.97,.78)
   if(el.matches('.open'))disc(base,'#fff0a5',x,y,.51,u*.118,.22)
   if(s.grid&&s.grid[i]!=null)gemAt(i,s.grid[i])
  }
  for(const door of document.querySelectorAll('.door')){
   const [x,y,w,h]=loc(door),k=+door.dataset.door
   box(base,swatches[k],x,y,1,w,h,2.1,.8)
   label(base,marks[k],x,y,2.2,6.12)
  }
  s.pieces?.forEach((p,i)=>{
   if(p.gone)return
   const center=pads.get(p.pos).position
   const g=placed(i,center.x,-center.y,.57,u)
   p.shape.forEach(([x,y],j)=>{
    const active=chosen===i
    box(g,active?gold:dark,x,y,.071,.999,.999,.13,.055)
    box(g,swatches[p.c],x,y,.202,active?.88:.96,active?.88:.96,.29,.077)
    if(!j)label(g,marks[p.c],x,y,.356,.53)
   })
  })
  mark()
 }
 function gemAt(i,c){
  const center=pads.get(i).position,w=loc($('.matrix'))[2]/s.n
  const g=placed(i,center.x,-center.y,.56,w)
  box(g,swatches[c],0,0,.148,.902,.902,.299,.094)
  box(g,swatches[c],0,0,.305,.645,.645,.097,.046)
 }
 function mark(){
  if(!dimensional||!renderer||!s||(!s.grid&&!s.pieces))return
  for(const el of document.querySelectorAll('#board [data-cell]')){
   const pad=pads.get(+(el.dataset.position??el.dataset.cell))
   if(!pad)continue
   pad.material=material(el.matches('.target,.fuse')?gold:el.matches('.preview,.destination')?'#7ceccd':el.matches('.open')?'#688597':s.grid?'#192e47':'#253b53')
  }
  paint()
 }
 function knitting(){
  const {cells,n}=s.loom,w=442/6/n
  for(const k of [5.5,94.5]){
   box(base,'#172d43',50,k,.21,94,6.8,.97,.46)
   box(base,'#172d43',k,50,.21,6.8,94,.97,.46)
   for(let i=6;i<96;i+=4){
    box(base,'#a2b4c6',i,k,.74,1.9,.55,.09)
    box(base,'#a2b4c6',k,i,.74,.55,1.9,.09)
   }
  }
  cells.forEach((c,i)=>{
   if(!c)return
   const g=placed(i,79/6+w*(i%n+.5),79/6+w*(Math.floor(i/n)+.5),.1,w)
   for(const d of [-1,1]){
    const m=mesh(g,get('loop',()=>new T.SphereGeometry(1,9,6)),c==='k'?'#9384a9':colors[c],d*.224,0,.29)
    m.scale.set(.234,.566,.283);m.rotation.z=-d*.423
   }
  })
  runner=null;thread=null;needle=null
 }
 function unwind(hit){
  const stitch=objects.get(hit.k)
  stitch.visible=false;needle=stitch.position
 }
 function wind3d(r,pos,connecting,t){
  const c=r.c==='k'?'#9384a9':colors[r.c]
  if(!runner){
   runner=group(base);orb(runner,c,0,0,0,4.5)
   for(let i=-2;i<=2;i++)ring(runner,c,0,0,0,4.47,.279).rotation.y=1.57+i*.286
  }
  runner.position.set(pos.x/6,-pos.y/6,4.7);runner.rotation.z=-t*13
  if(thread)base.remove(thread)
  if(connecting&&needle)thread=rod(base,c,pos.x/6,pos.y/6,4.6,needle.x,-needle.y,2,.45)
  paint()
 }
 async function tween(ms,fn){
  const start=performance.now()
  for(;;){
   const t=Math.min(1,(performance.now()-start)/ms)
   fn(t);paint()
   if(t===1)return
   await new Promise(requestAnimationFrame)
  }
 }
 function pop(indices){
  const list=Array.from(indices,i=>objects.get(i)).filter(Boolean).map(g=>[g,g.scale.x,g.position.z])
  return tween(212,t=>{
   for(const [g,size,z] of list){
    g.scale.setScalar(size*(1+.17*Math.sin(Math.PI*t)-.992*t*t*t))
    g.position.z=z+t*6
   }
  })
 }
 function slide(i,j,n,ms,merge=false,escaped=false,start=i){
  const g=objects.get(i),orig=g.position.clone()
  const w=loc($(merge?'.cells':'.maze'))[2]/n
  const [a,b]=escaped?directions[s.pieces[i].c]:[0,0]
  return tween(ms,t=>{
   const f=Math.min(1,t*(escaped?1.42:1)),v=Math.max(0,t-.7)*6
   g.position.x=orig.x+w*((j%n-start%n)*f+a*v)
   g.position.y=orig.y-w*((Math.floor(j/n)-Math.floor(start/n))*f+b*v)
   if(merge)g.position.z=orig.z+Math.sin(t*Math.PI)*12
  })
 }
 function leave(i,d){
  const g=objects.get(i),{x,y}=g.position
  return tween(370,t=>{
   g.position.x=x+(Math.abs(d)===1?d:0)*132*t*t
   g.position.y=y-(Math.abs(d)===1?0:Math.sign(d))*132*t*t
  })
 }
 function exitArrow(i){return tween(325,t=>objects.get(i).userData.run(2*s.n*t*t))}
 function pour3d(i,j,c){
  const from=objects.get(i).position,to=objects.get(j).position
  const g=group(base)
  if(s.flowers)toy.flower(group(g,0,0,0,11),c)
  else orb(g,dyes[c],0,0,0,3.3,4.6,3.3)
  return tween(282,t=>{
   g.position.lerpVectors(from,to,t)
   g.position.z=10+16*Math.sin(t*Math.PI)
   g.rotation.z=t*Math.PI*2
  })
 }
 function snow(){
  setup(true)
  return game=>{ride.update(game);paint()}
 }
 function take(i){shop.take(i);paint()}
 function stock(i){return tween(245,shop.stock(i))}
 return {take,stock,ready,clear,draw,mark,pop,slide,leave,exitArrow,pour3d,gemAt,unwind,wind3d,snow}
}
