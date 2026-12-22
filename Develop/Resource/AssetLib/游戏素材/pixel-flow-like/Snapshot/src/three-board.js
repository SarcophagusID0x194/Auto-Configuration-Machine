import {
  Scene, WebGLRenderer, PerspectiveCamera, OrthographicCamera, Matrix4, Quaternion,
  Euler, Vector3, Color, PlaneGeometry, ShaderMaterial, InstancedMesh, DynamicDrawUsage
} from 'three'
import {launcher,block,consoleBody,batch} from './solids.js'
import {colors} from './levels.js'
import {track,at,stepFor} from './game.js'

const deg=Math.PI/180
const palette={...colors,k:'#364162',o:'#ff9221',p:'#ff435e',w:'#fff6dc',y:'#ffd329'}
const tints=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,new Color(v).convertLinearToSRGB()]))
const mat=new Matrix4(),q=new Quaternion(),e=new Euler(),pos=new Vector3(),sz=new Vector3()
function modelMatrix(x,y,z,s,yaw,tilt,roll){
  q.setFromEuler(e.set(tilt,yaw,roll,'YXZ'))
  return mat.compose(pos.set(x,y,z),q,sz.setScalar(s))
}
function flush(mesh,n){
  mesh.count=n
  mesh.instanceMatrix.needsUpdate=true
  mesh.instanceColor.needsUpdate=true
}

// Capture all nine queue portraits at once using the same geometry and lighting as the race.
function portraits(renderer,geometry){
  const scene=new Scene(),camera=new OrthographicCamera(-2.32,2.32,2.32,-2.32,.1,20)
  camera.position.z=6
  const mesh=batch(scene,geometry,9)
  const keys=Object.keys(tints)
  keys.forEach((c,i)=>{
    mesh.setMatrixAt(i,modelMatrix((i%3-1)*1.545,(1-Math.floor(i/3))*1.545+.045,0,.985,-.17,.19,0))
    mesh.setColorAt(i,tints[c])
  })
  renderer.setSize(480,480,false)
  renderer.render(scene,camera)
  const atlas=renderer.domElement.toDataURL()
  mesh.dispose()
  document.documentElement.style.setProperty('--portraits','url('+atlas+')')
  return ({c,ammo})=>{
    const i=keys.indexOf(c)
    return '<span class="bot toy" aria-hidden="true" style="background-position:'+i%3*50+'% '+Math.floor(i/3)*50+'%"><b>'+ammo+'</b></span>'
  }
}

// Analytic rounded contact shadows. No shadow-map pass or full-screen blur.
function shadows(scene,count,radius,feather,alpha){
  const plane=new PlaneGeometry(2,2)
  plane.rotateX(-Math.PI/2)
  const m=new ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{fade:{value:[radius,feather,alpha]}},
    vertexShader:`varying vec2 local;
    void main(){
      local=position.xz;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
    fragmentShader:`uniform vec3 fade;varying vec2 local;
    void main(){
      vec2 d=abs(local)-fade.x;
      float s=length(max(d,0.))+min(0.,max(d.x,d.y));
      gl_FragColor=vec4(.045,.106,.23,fade.z*(1.-smoothstep(fade.y,1.-fade.x,s)));
    }`
  })
  const mesh=new InstancedMesh(plane,m,count)
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  scene.add(mesh)
  return mesh
}

export function board3d(canvas,context,invalidate){
  const renderer=new WebGLRenderer({canvas,context,antialias:true,alpha:true})
  const scene=new Scene(),camera=new PerspectiveCamera(23,1,50,4000)
  const botShape=launcher()
  const robot=portraits(renderer,botShape)
  const bots=batch(scene,botShape,8),cubes=batch(scene,block(),1360)
  batch(scene,consoleBody(),1)
  const floor=shadows(scene,1,.61,.035,.32)
  floor.setMatrixAt(0,mat.makeScale(346,1,346).setPosition(5,-42,10))
  const base=shadows(scene,1,.715,.055,.38)
  base.setMatrixAt(0,mat.makeScale(311,1,311).setPosition(0,-41,4))
  const ao=shadows(scene,1000,.3,-.01,.28)
  const contact=shadows(scene,8,.13,-.2,.6)
  const presets=[[8,31],[0,0],[37,48]]
  let preset=0,yaw=8,tilt=31,turn,grab,botCount=0,shadeCount=0,cubeCount=0
  const effects=[]
  const cameraButton=document.querySelector('#angle')
  const project=(x,y,z)=>pos.set(x,y,z).project(camera)
  function fit(){
    const a=deg*yaw,b=deg*tilt,dist=1830
    camera.up.set(-Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b))
    camera.position.set(dist*Math.sin(a)*Math.sin(b),dist*Math.cos(b),dist*Math.cos(a)*Math.sin(b))
    camera.lookAt(0,0,0)
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    // Measure the rounded footprint in view space, including space for robot heads.
    let l=2,r=-2,t=-2,d=2
    for(const y of [-42,10,54])for(let i=0;i<4;i++)for(let j=0;j<=6;j++){
      const angle=deg*(90*i+j*15),radius=y===54?66:81
      const p=project((i===0||i===3?228:-228)+radius*Math.cos(angle),y,
        (i<2?228:-228)+radius*Math.sin(angle))
      l=Math.min(l,p.x);r=Math.max(r,p.x);t=Math.max(t,p.y);d=Math.min(d,p.y)
    }
    const k=Math.min(1.897/(r-l),1.84/(t-d))
    const m=camera.projectionMatrix.elements
    m[0]*=k;m[5]*=k;m[8]=(l+r)*.5*k;m[9]=(t+d)*.5*k-.018
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    const factor=Math.min(1.4*devicePixelRatio,1.85,1110/Math.max(w,h))
    renderer.setSize(Math.round(w*factor),Math.round(h*factor),false)
    camera.aspect=w/h
    fit()
  }
  function nextView(){
    preset=(preset+1)%presets.length
    const [y,t]=presets[preset]
    const a=(yaw-y+540)%360-180
    turn={fromY:y+a,fromT:tilt,y,t,elapsed:0}
    cameraButton.title=['切换为俯视','切换为斜视','恢复默认视角'][preset]
    invalidate()
  }
  cameraButton.onclick=nextView
  canvas.title='拖动旋转棋盘，双击恢复默认视角'
  canvas.onpointerdown=ev=>{
    if(grab||ev.button!==0)return
    canvas.setPointerCapture(ev.pointerId)
    grab={id:ev.pointerId,x:ev.clientX,y:ev.clientY,yaw,tilt}
    turn=null
  }
  canvas.onpointermove=ev=>{
    if(grab?.id!==ev.pointerId)return
    const s=160/canvas.clientWidth
    yaw=(grab.yaw-(ev.clientX-grab.x)*s+720)%360
    tilt=Math.max(0,Math.min(63,grab.tilt+(ev.clientY-grab.y)*s*.68))
    preset=-1;cameraButton.title='恢复默认视角'
    fit();invalidate()
  }
  canvas.onlostpointercapture=()=>{grab=null}
  canvas.ondblclick=()=>{preset=-1;nextView()}
  function prepare(dt){
    botCount=0
    if(!turn)return
    turn.elapsed+=dt
    const t=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,turn.elapsed/.4)
    const k=t*t*(3-2*t)
    yaw=turn.fromY*(1-k)+turn.y*k
    tilt=turn.fromT*(1-k)+turn.t*k
    fit()
    if(t===1)turn=null
  }
  function screen(x,z,y=25){
    const v=project(x-300,y,z-300)
    return {x:300+v.x*300,y:300-v.y*300}
  }
  function ride(bot,p,kick,time){
    const x=p.x-300,z=p.y-300,height=34+kick*5+1.3*Math.sin(time*9)
    const size=42+kick*3
    bots.setMatrixAt(botCount,modelMatrix(x,height,z,size,yaw*deg,-(90-tilt)*deg*.79,
      .059*Math.sin(time*8)))
    bots.setColorAt(botCount,tints[bot.c])
    contact.setMatrixAt(botCount,mat.makeScale(36,1,31).setPosition(x,Math.abs(x)<50&&z>240?9:1,z))
    botCount++
    return screen(p.x,p.y,height)
  }
  function cube(x,y,z,size,c,spin=0){
    if(cubeCount>=1360)return
    const m=spin?modelMatrix(x,y,z,size,spin,spin*.61,spin*.33):mat.makeScale(size,size,size).setPosition(x,y,z)
    cubes.setMatrixAt(cubeCount,m)
    cubes.setColorAt(cubeCount++,tints[c])
  }
  function pixel(x,z,size,c){
    cube(x,.2,z,size,c)
    ao.setMatrixAt(shadeCount++,mat.makeScale(size*.87,1,size*.87).setPosition(x+size*.075,.47,z+size*.105))
  }
  function hit(game,c,i,time){
    const n=game.n,x=at(i%n,n)-300,z=at(Math.floor(i/n),n)-300
    const p=track(time),px=p.x-300,pz=p.y-300
    const flight=.048+Math.hypot(px-x,pz-z)/2750
    effects.push({x,z,px,pz,c,flight,start:game.clock,angle:Math.random()*6.28})
  }
  function draw(game,entry=1){
    const {n,cells,clock}=game,s=stepFor(n)
    cubeCount=shadeCount=0
    for(let i=0;i<cells.length;i++)if(cells[i]){
      const row=Math.floor(i/n)
      let size=s
      if(entry<1){
        const t=Math.min(1,Math.max(0,entry*1.75-row/n*.75))
        size*=.77+.23*t+.105*Math.sin(Math.PI*t)
      }
      pixel(at(i%n,n)-300,at(row,n)-300,size,cells[i])
    }
    for(let j=effects.length-1;j>=0;j--){
      const {x,z,c,px,pz,flight,start,angle}=effects[j]
      const elapsed=clock-start
      if(elapsed<flight){
        pixel(x,z,s,c)
        for(let k=0;k<3;k++){
          const u=Math.max(0,elapsed/flight-k*.055)
          cube(px+(x-px)*u,31*(1-u)+s*u+Math.sin(Math.PI*u)*13,pz+(z-pz)*u,10-3*k,c,angle+u*5)
        }
      }else{
        const u=(elapsed-flight)/.32
        if(u>=1){effects.splice(j,1);continue}
        if(u<.2)cube(x,s*u,z,s*(1.22-5*u),'w')
        for(let a=0;a<4;a++){
          const r=angle+Math.PI*.5*a,d=u*(a%2?28:46)
          const h=s+u*((a%2?108:143)-156*u)
          if(h>0)cube(x+Math.sin(r)*d,h,z+Math.cos(r)*d,7*(1-u),c,r+u*6)
        }
      }
    }
    flush(cubes,cubeCount);flush(bots,botCount)
    ao.count=shadeCount;contact.count=botCount
    ao.instanceMatrix.needsUpdate=contact.instanceMatrix.needsUpdate=true
    renderer.render(scene,camera)
  }
  return {resize,hit,draw,robot,ride,screen,prepare,clear(){effects.length=0;botCount=0},
    busy(){return !!turn||effects.length>0}}
}
