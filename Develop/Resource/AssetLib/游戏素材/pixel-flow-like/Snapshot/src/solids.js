import {BufferGeometry,Float32BufferAttribute,ShaderMaterial,InstancedMesh,DynamicDrawUsage,Color,Matrix4} from 'three'
import packed from '../model/mesh.js'
import {track} from './game.js'

const PI=Math.PI
const tint=n=>[(n>>16)/255,((n>>8)&255)/255,(n&255)/255]
const shell=[-1,0,0]
const channels=[shell,tint(0x28344d),tint(0x182641),tint(0xf1ffff),tint(0xff7794),[-.74,0,0],tint(0xffcb97)]
export function launcher(){
  const bytes=Int8Array.from(atob(packed),s=>s.charCodeAt(0))
  const data=new DataView(bytes.buffer),n=data.getUint16(0,true)
  const g=new Solid()
  let i=2
  for(let k=0;k<n;k++){
    for(let j=0;j<3;j++)g.points.push(bytes[i++]/127)
    for(let j=0;j<3;j++)g.normals.push(bytes[i++]/127)
    g.paint.push(...channels[bytes[i++]])
  }
  while(i<bytes.length){
    g.tris.push(data.getUint16(i,true))
    i+=2
  }
  return g.geometry()
}

// Profiles proceed up the outside wall, across the top and down the inside.
// Each ring supplies its own normal angle so hard seams do not need extra meshes.
class Solid{
  points=[]; normals=[]; paint=[]; tris=[]
  profile(rows,segments=12,ox=0,oz=0){
    const count=4*(segments+1)
    for(let i=0;i<rows.length;i++){
      const [half,r,height,angle,color,depth=half]=rows[i]
      const c=typeof color==='number'?tint(color):color
      const start=this.points.length/3
      const up=Math.sin(angle*PI/180),slope=Math.cos(angle*PI/180)
      for(let corner=0;corner<4;corner++)for(let a=0;a<=segments;a++){
        const rad=(corner+a/segments)*PI*.5,dx=Math.cos(rad),dz=Math.sin(rad)
        this.points.push(ox+(corner===0||corner===3?1:-1)*(half-r)+dx*r,height,oz+(corner<2?1:-1)*(depth-r)+dz*r)
        this.normals.push(slope*dx,up,slope*dz)
        this.paint.push(...c)
      }
      if(i)for(let k=0;k<count;k++){
        const p=start+k,q=start+(k+1)%count
        this.tris.push(p-count,p,q,q,q-count,p-count)
      }
    }
    const base=this.points.length/3-count
    if(rows.at(-1)[0]<.01)for(let i=1;i<count-1;i++)this.tris.push(base,base+i+1,base+i)
    return this
  }
  patch(cx,cz,h,angle,color,points){
    const i=this.points.length/3,c=tint(color)
    for(const [x,z] of points){
      this.points.push(cx+x*Math.cos(angle)-z*Math.sin(angle),h,cz+z*Math.cos(angle)+x*Math.sin(angle))
      this.normals.push(0,1,0)
      this.paint.push(...c)
    }
    this.tris.push(i,i+2,i+1,i,i+3,i+2)
  }
  geometry(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.points,3))
    g.setAttribute('normal',new Float32BufferAttribute(this.normals,3))
    g.setAttribute('paint',new Float32BufferAttribute(this.paint,3))
    g.setIndex(this.tris)
    return g
  }
}

export function block(){
  return new Solid().profile([
    [.46,.12,0,0,[-.65,0,0]],[.49,.14,.09,0,[-.84,0,0]],
    [.49,.14,.83,0,shell],[.454,.11,.947,46,shell],[.38,.055,.985,87,shell],
    [.001,0,1,90,shell]
  ],2).geometry()
}

function arrows(g,x,z,h,angle,color){
  g.patch(x,z,h,angle,color,[[0,-12],[9,-12],[0,0],[-9,0]])
  g.patch(x,z,h,angle,color,[[-9,0],[0,0],[9,12],[0,12]])
}
export function consoleBody(){
  const g=new Solid()
  // The moulded housing, rubber bumper, two-tone lip and recessed drive belt.
  g.profile([
    [299,73,-42,0,0x20304d],[305,79,-40,0,0x20304d],[308,82,-36,0,0x25355c],
    [308,82,-23,0,0x274974],[308,82,-21,0,0x203458],[307,81,-20,0,0x183651],
    [307,81,-19,8,0x2983de],[309,83,-15,0,0x2586ed],[309,83,1,0,0x459dff],
    [308,82,5,28,0x56b5ff],[305,79,8,57,0x8edaff],[301,75,9.2,90,0x67c8ff],
    [295,69,9.2,90,0x51b4ff],[292,66,8,134,0x338cf5],[290,64,4,173,0x226cc8],
    [290,64,1,180,0x18325a],[289,63,0,90,0x1c2d45],[286,60,0,90,0x293755],
    [284,58,0,90,0x3c4b6b],[250,24,0,90,0x3c4b6b],[247,21,0,90,0x212e4c],
    [245,19,0,90,0x172d49],[244,18,5,0,0x547394],[243,17,8,35,0xb2cbde],
    [241,15,10,68,0xf5ffff],[237,11,10,90,0xffffff],[235,9,9,138,0xcbdaed],
    [234,8,6,180,0xa4b6ca],[234,8,1,180,0x90a4b6],[233,7,.1,90,0xa4b7c8],
    [230,5,.1,90,0xcad8e4],[224,4,.1,90,0xdce8ef],[.001,0,.1,90,0xe4edf3]
  ],16)
  for(let x=-220;x<=220;x+=20)for(let z=-220;z<=220;z+=20){
    g.patch(x,z,.18,.785,0xc8d7e1,[[-1,-1],[1,-1],[1,1],[-1,1]])
  }
  for(let i=0;i<80;i++){
    const f=(i+.5)/80,p=track(f),q=track(f+.0001)
    const angle=Math.atan2(p.y-q.y,p.x-q.x)
    const x=p.x-300,z=p.y-300
    g.patch(x,z,.32,angle,0x283856,[[-1,-20],[.8,-20],[.8,20],[-1,20]])
    g.patch(x,z,.36,angle,0x4d6180,[[.8,-19],[1.55,-19],[1.55,19],[.8,19]])
    if(i&&i%2===0){
      const t=i/80,a=track(t),b=track(t+.0001)
      arrows(g,a.x-300,a.y-300,.55,Math.atan2(a.y-b.y,a.x-b.x),0x8599b9)
    }
  }
  // Launch gate
  g.profile([[43,9,0,0,0x15264c,24],[43,9,4,0,0xf18a12,24],
    [42,8,7,45,0xffb120,23],[39,6,8,90,0xffe050,20],[.001,0,8,90,0xffc02b]],5,0,267)
  for(const x of [-15,0,15])arrows(g,x,267,8.5,0,0x794015)
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=277*a,z=277*b
    g.profile([[7,7,9,0,0x2779cd],[6.7,6.7,10,84,0x1b68bc],[5.7,5.7,10,90,0x5888ae],
      [5.7,5.7,11,0,0x92accd],[4.8,4.8,12,60,0xe6f3ff],[.001,0,12,90,0xe0ebfd]],5,x,z)
    g.patch(x,z,12.2,.8*a*b,0x778db2,[[-3.6,-1],[3.6,-1],[3.6,1],[-3.6,1]])
  }
  return g.geometry()
}

// One shader for the moulding, launcher and pixels. Instance colors are specified
// in display space to keep the same palette as the original pixel art.
export const plastic=new ShaderMaterial({
  vertexShader:`
    attribute vec3 paint;
    varying vec3 base,n,v;
    void main(){
      base=paint.x<0.?instanceColor*(-paint.x):paint;
      mat4 m=modelViewMatrix*instanceMatrix;
      vec4 p=m*vec4(position,1.);
      n=mat3(m)*normal;
      v=-p.xyz;
      gl_Position=projectionMatrix*p;
    }`,
  fragmentShader:`
    varying vec3 base,n,v;
    void main(){
      vec3 N=normalize(n), V=normalize(v);
      vec3 key=normalize(vec3(-.47,.79,.65));
      float lit=max(dot(N,key),0.);
      float edge=pow(1.-max(0.,dot(N,V)),3.);
      float glint=max(dot(N,normalize(key+V)),0.);
      vec3 rgb=base*(.68+.41*lit+.064*N.y);
      rgb+=vec3(.021,.03,.056)*(1.-lit);
      rgb+=.10*edge+.22*pow(glint,35.)+.34*pow(glint,112.);
      rgb+=.17*pow(max(0.,dot(N,normalize(vec3(.5,.78,-.09)))),12.);
      gl_FragColor=vec4(rgb,1.);
    }`
})
const white=new Color(1,1,1)
export function batch(scene,geometry,count){
  const mesh=new InstancedMesh(geometry,plastic,count)
  mesh.frustumCulled=false
  mesh.setColorAt(0,white)
  mesh.setMatrixAt(0,new Matrix4())
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.instanceColor.setUsage(DynamicDrawUsage)
  scene.add(mesh)
  return mesh
}
