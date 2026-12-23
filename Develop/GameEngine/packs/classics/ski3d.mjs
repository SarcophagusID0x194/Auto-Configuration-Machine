// World axes match the board renderer. The trail runs along positive world Y.
function skiScene(T,{box,orb,disc,group,rod,star,shade},scene){
 const camera=new T.PerspectiveCamera(56,1,.1,160)
 camera.up.set(0,0,1)
 scene.background=new T.Color('#7dc8fa')
 scene.fog=new T.Fog('#dcf6ff',22,87)
 const snow='#fcfdff',ice='#a3dafa',navy='#243e65',red='#fc3d4d'
 box(scene,ice,0,-38,-.3,120,120,.47)
 box(scene,snow,0,-38,-.08,6.9,110,.16)
 for(const d of [-1,1]){
  box(scene,'#cce6ff',d*1.1,-38,.005,.078,108,.01)
  box(scene,ice,d*3.32,-38,.065,.17,108,.14)
 }
 for(let j=-4;j<=4;j++){
  const h=13+Math.cos(j*5)*6
  disc(scene,'#618fc5',j*10,-54,h*.5,12,h,0,7)
  disc(scene,snow,j*10,-54,h*.84,4.45,h*.366,0,7)
 }
 orb(scene,'#fff6b4',14,-49,15,3.64)
 function pine(p,x,y,w){
  const g=group(p,x,y,0,w)
  shade(g,.11,0,.028,.619,.46)
  disc(g,'#844a32',0,0,.266,.125,.53,.11,9)
  for(let i=0;i<3;i++){
   const r=.72-i*.129,z=.87+i*.49
   disc(g,i?'#0b776f':'#0b5561',0,0,z,r,1.23,.025,9)
   disc(g,snow,0,0,z+.178,r*.764,.942,.026,9)
  }
 }
 const border=group(scene)
 for(let i=0;i<15;i++)for(const d of [-1,1]){
  pine(border,d*(4.72+i%2),i*-5,1+(i%3)*.21)
  disc(border,red,d*3.43,i*-5,.31,.071,.62)
  disc(border,snow,d*3.43,i*-5,.387,.075,.16)
 }
 const player=group(scene)
 const spot=shade(scene,0,0,.041,.66,.82)
 for(const d of [-1,1]){
  box(player,navy,d*.363,0,-.473,.089,1.62,.114,.042)
  box(player,red,d*.363,-.76,-.379,.092,.306,.097,.032).rotation.x=.65
  rod(player,navy,d*.253,.06,.024,d*.51,-.341,-.059,.102)
  orb(player,'#fb7054',d*.492,-.361,-.066,.123)
  orb(player,navy,d*.26,-.422,-.196,.127,.296,.14)
 }
 box(player,red,0,0,-.331,.996,1.45,.19,.091)
 orb(player,'#168fc3',0,.038,-.019,.368,.30,.386)
 disc(player,red,0,0,.186,.359,.119)
 box(player,red,-.126,.379,.056,.172,.405,.139,.062).rotation.x=.298
 orb(player,'#ffb67e',0,-.045,.405,.377,.35,.318)
 orb(player,'#ff7934',0,.019,.522,.432,.407,.342)
 box(player,navy,0,0,.475,.886,.343,.12,.055)
 orb(player,'#ffe777',0,.019,.877,.136)
 const course=group(scene),coins=[],rows=[]
 for(const row of s.rows){
  const gate=group(course,0,-row.z,0)
  rows.push([gate,row])
  row.row.forEach((kind,i)=>{
   const x=(i-1)*2.2
   if(kind==='tree')pine(gate,x,0,.914)
   if(kind==='star'){
    const coin=group(gate,x,0,.954)
    star(coin,'#ffac12',0,0,0,.59).rotation.x=Math.PI/2
    orb(coin,'#ffef67',0,.185,0,.184,.066,.184)
    shade(gate,x,0,.022,.46,.27)
    coins.push(coin)
   }
   if(kind==='ramp'){
    const ramp=group(gate,x,0,.294);ramp.rotation.x=.273
    box(ramp,'#ff6539',0,0,0,1.79,2.45,.178,.077)
    for(const a of [-.421,.31])for(const d of [-1,1])
     rod(ramp,snow,0,a-.38,.102,d*.53,a+.038,.102,.086)
   }
  })
 }
 for(let i=0;i<12;i++)for(let j=0;j<2;j++)
  box(course,(i+j)%2?navy:snow,(i-5.5)*.55,-s.goal+j*.55,.029,.55,.55,.054)
 function update(game){
  const x=(game.x-1)*2.2
  camera.position.set(x*.176,-6.52,4.11+game.height*.23)
  camera.lookAt(x*.117,11,1.16+game.height*.12)
  border.position.y=-(game.score%10)
  player.position.set(x,0,.55+game.height)
  player.rotation.y=(game.lane-game.x)*.31
  player.rotation.x=game.spin*Math.PI*2/.81
  spot.position.x=x
  course.position.y=-game.score
  for(const [g,row] of rows)g.visible=!row.done&&row.z-game.score<70
  for(const coin of coins)coin.rotation.z=Math.sin(game.time*3.6)*.877
 }
 return {update,camera}
}
