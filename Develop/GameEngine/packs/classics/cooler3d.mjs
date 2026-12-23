// The shelf trim and the input regions are shared with the flat view.
// Orthographic product models sit above the glass, with a dim recessed row.
function stockScene(T,kit,scene,canvas){
 const {box,group,disc,mesh,get,shade}=kit
 const rect=canvas.getBoundingClientRect(),u=100/rect.width,h=rect.height*u
 const camera=new T.OrthographicCamera(0,100,0,-h,.1,250)
 camera.position.z=120
 const frontY=-5,rearY=4,peekY=16,peekX=3.5
 const goods=[]
 function packageAt(k,root,dim){
  const [c,hi,lo,type,mark]=drinkStyle[k]
  const paint=col=>dim?get('shadow'+col,()=>new T.MeshBasicMaterial({color:new T.Color(col).multiplyScalar(.28)})):col
  const metal=paint('#f8fdff'),body=paint(c),cap=paint(lo),glint=paint(hi)
  const g=group(root);g.rotation.x=.146
  function cylinder(y,r,d,color,top=r){
   const m=disc(g,color,0,y,0,r,d,top)
   m.rotation.x=0
  }
  let z=16
  if(type==='can'){
   cylinder(3,17,42,body)
   cylinder(-20,17,5,body,14)
   cylinder(-23,15,3,metal)
   cylinder(26,15,4,body,17)
   cylinder(29,15,2.6,metal)
   cylinder(-24.7,11,.65,paint('#a9bfd5'))
   box(g,metal,0,-25,2,7,1.7,10,.66)
   cylinder(21,17.1,2,glint)
   z=17
  }else if(type==='carton'){
   g.rotation.y=.24
   box(g,body,0,6,0,33,48,25,2)
   const lid=group(g,0,-17,0)
   box(lid,metal,0,-4,6,32,16,2,.8).rotation.x=-.82
   box(lid,metal,0,-4,-6,32,16,2,.8).rotation.x=.82
   box(g,cap,0,-28,0,32,5,3,.82)
   box(g,glint,0,23,0,33,3,25.4,1)
   z=13
  }else if(type==='bottle'){
   cylinder(10,15,35,body)
   cylinder(28,13,4,cap,15)
   cylinder(-12,15,9,body,8)
   cylinder(-20,8,9,glint)
   cylinder(-26,10,8,cap)
   cylinder(-30,9.7,1.7,glint)
   cylinder(21,15.18,3,glint)
   z=15
  }else{
   cylinder(6,13,47,body,19)
   cylinder(-17,21,6,metal)
   cylinder(-23,18,6,metal,16)
   cylinder(7,15.6,23,cap,18.6)
   z=18
  }
  const mat=get('soda-logo'+k+dim,()=>{
   const c=document.createElement('canvas');c.width=c.height=128
   const ctx=c.getContext('2d')
   ctx.translate(64,64);ctx.scale(5,5);ctx.fillStyle='#fffced'
   ctx.beginPath();ctx.arc(0,0,12.3,0,7);ctx.fill()
   ctx.fillStyle=lo;ctx.fill(new Path2D(mark))
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
   return new T.MeshBasicMaterial({map,alphaTest:.3,color:dim?'#8585a4':'white'})
  })
  const logo=mesh(g,get('plane',()=>new T.PlaneGeometry()),mat,0,6,z+1)
  logo.scale.set(22.5,22.5,1)
  if(!dim){
   const light=get('glass',()=>new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.48}))
   box(g,light,-9,type==='bottle'?-1:-9,type==='carton'?z:z-2.2,2.9,type==='bottle'?10:15,1.88,.9)
  }
  return g
 }
 for(let i=0;i<s.fridges.length*3;i++){
  const el=$('[data-sip="'+i+'"]'),r=el.getBoundingClientRect()
  const x=(r.left+r.width*.5-rect.left)*u,y=(r.top+r.height*.5-rect.top)*u
  const root=group(scene,x,y,0,Math.min(r.width*u/43,r.height*u/82))
  root.scale.x=Math.min(r.width*u/43,root.scale.y*1.14)
  const rear=s.fridges[Math.floor(i/3)][1]?.[i%3],k=drinkAt(s,i)
  // Separate the silhouettes without moving the clickable shelf cells.
  const front=group(root,0,-frontY),back=group(root,0,-rearY,-40,.77)
  if(rear!=null)packageAt(rear,back,true)
  if(k!=null)packageAt(k,front,false)
  if(k!=null&&rear!=null)back.position.set(peekX,peekY,-40)
  if(k!=null||rear!=null)shade(root,0,29.5-frontY,-60,20,3.4)
  goods.push({front,back,root,rear})
 }
 function take(i){
  const {front,back}=goods[i]
  front.visible=false
  back.position.set(0,rearY,-40)
 }
 function stock(i){
  const row=goods.slice(i-i%3,i-i%3+3)
  for(const g of row){
   g.back.visible=false
   g.forward=group(g.root)
   packageAt(g.rear,g.forward,false)
  }
  return t=>{
   for(const {forward} of row){
    forward.scale.setScalar(.77+.23*t+.072*Math.sin(t*Math.PI))
    forward.position.set(0,rearY+(frontY-rearY)*t+3*Math.sin(Math.PI*t),-40+40*t)
   }
  }
 }
 return {camera,take,stock}
}
