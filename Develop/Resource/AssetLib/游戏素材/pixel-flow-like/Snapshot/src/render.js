import {WebGLRenderer,Scene,OrthographicCamera,BufferGeometry,Float32BufferAttribute,
  InstancedMesh,ShaderMaterial,Matrix4,Color,DynamicDrawUsage,InstancedBufferAttribute} from 'three'
import {colors} from './levels.js'
import {at,stepFor,track} from './game.js'

// A rounded block with a short vertical wall and a light bevel. Shade in display
// space so that the flat face matches the vector art exactly.
function block(){
  const xyz=[], light=[], indices=[]
  const rings=[[.49,.079,0],[.49,-.048,.13],[.388,-.048,.18]]
  for(let k=0;k<3;k++){
    const [w,dy,z]=rings[k]
    const r=k===2 ? .072 : .131
    for(let j=0;j<4;j++)for(let h=0;h<3;h++){
      const a=(j+h/2)*Math.PI/2, x=Math.cos(a), y=Math.sin(a)
      const i=xyz.length/3
      xyz.push((j===0||j===3?1:-1)*(w-r)+x*r,(j<2?1:-1)*(w-r)+y*r+dy,z)
      light.push(k===0?-.47:k===1?-.06-.32*y-.10*x:-.046*y-.02*x)
      if(k>0){
        const next=h===2&&j===3?i-11:i+1
        indices.push(i-12,i,next,next,next-12,i-12)
      }
    }
  }
  for(let i=25;i<35;i++)indices.push(24,i+1,i)
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('tone',new Float32BufferAttribute(light,1))
  geo.setIndex(indices)
  return geo
}
const cap=1450
function webgl(canvas,context){
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
  const scene=new Scene(), camera=new OrthographicCamera(0,600,600,0,.1,100)
  camera.position.z=60
  const geo=block()
  const material=new ShaderMaterial({
    vertexShader:`
      attribute float tone;
      attribute vec3 tint;
      varying vec3 rgb;
      void main(){
        rgb=tone<0.?tint*(1.+tone):mix(tint,vec3(1.),tone);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:'varying vec3 rgb; void main(){gl_FragColor=vec4(rgb,1.);}'
  })
  const mesh=new InstancedMesh(geo,material,cap),mat=new Matrix4()
  const tints=new InstancedBufferAttribute(new Float32Array(cap*3),3)
  geo.setAttribute('tint',tints)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  tints.setUsage(DynamicDrawUsage)
  mesh.frustumCulled=false
  scene.add(mesh)
  const rgb=Object.fromEntries(Object.entries(colors).map(([c,s])=>[c,new Color(s).convertLinearToSRGB()]))
  let i=0
  return {
    size(px){renderer.setSize(px,px,false)},
    start(){i=0},
    add(x,y,size,c,z){
      if(i>=cap)return
      const color=rgb[c]
      tints.setXYZ(i,color.r,color.g,color.b)
      mat.makeScale(size,-size,size).setPosition(x,600-y,z)
      mesh.setMatrixAt(i++,mat)
    },
    finish(){
      mesh.count=i
      tints.needsUpdate=mesh.instanceMatrix.needsUpdate=true
      renderer.render(scene,camera)
    }
  }
}

function flat(canvas){
  const ctx=canvas.getContext('2d')
  const tiles={}
  for(const [c,color] of Object.entries(colors)){
    const tile=document.createElement('canvas')
    tile.width=48;tile.height=52
    const g=tile.getContext('2d')
    for(const [y,fill] of [[5,color],[5,'#19142d55'],[0,color],[0,'#ffffff55'],[3,color]]){
      g.fillStyle=fill;g.beginPath();g.roundRect(0,y,47,46,6);g.fill()
    }
    tiles[c]=tile
  }
  return {
    size(px){canvas.width=canvas.height=px;ctx.setTransform(px/600,0,0,px/600,0,0)},
    start(){ctx.clearRect(0,0,600,600)},
    add(x,y,size,c){ctx.drawImage(tiles[c],x-size*.5,y-size*.53,size,size*52/48)},
    finish(){}
  }
}

export function graphics(canvas){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
  const view=gl?webgl(canvas,gl):flat(canvas)
  let effects=[],last=0
  function resize(){
    const size=Math.round(Math.min(1152,canvas.clientWidth*Math.min(2,devicePixelRatio*1.4)))
    if(size!==last)view.size(last=size)
  }
  function hit(game,c,i,time){
    const n=game.n,x=at(i%n,n),y=at(Math.floor(i/n),n)
    const p=track(time)
    const flight=.055+Math.hypot(p.x-x,p.y-y)/2800
    effects.push({x,y,p,c,flight,start:game.clock,angle:Math.random()*6.28})
  }
  function draw(game,entry=1){
    const {n,cells,clock}=game,s=stepFor(n)
    view.start()
    for(let i=0;i<cells.length;i++)if(cells[i]){
      const row=Math.floor(i/n)
      let size=s
      if(entry<1){
        const t=Math.min(1,Math.max(0,entry*1.75-row/n*.75))
        size*=.80+.20*t+.09*Math.sin(Math.PI*t)
      }
      view.add(at(i%n,n),at(row,n),size,cells[i],0)
    }
    for(let j=effects.length-1;j>=0;j--){
      const {x,y,c,p,flight,start,angle}=effects[j]
      const t=(clock-start)/flight
      if(t<1){
        view.add(x,y,s,c,0)
        for(let k=2;k>=0;k--){
          const u=Math.max(0,t-k*.045)
          view.add(p.x+(x-p.x)*u,p.y+(y-p.y)*u,11-3*k,c,8-k)
        }
      }else{
        const u=(clock-start-flight)/.25
        if(u>=1){effects.splice(j,1);continue}
        if(u<.32)view.add(x,y,s*(1.28-3.85*u),'w',5)
        for(let a=0;a<4;a++){
          const d=(1-(1-u)**2)*(a%2?22:31),r=angle+Math.PI*.5*a
          view.add(x+Math.sin(r)*d,y+Math.cos(r)*d+25*u*u,7*(1-u),c,9)
        }
      }
    }
    view.finish()
  }
  return {resize,hit,draw,clear(){effects=[]},busy(){return effects.length>0}}
}
