// Local coordinates use screen-right X, down-board Y and height Z.
// One unit is the nominal width of a playing piece.
function toyModels(T,{box,orb,rod,ring,group,label,star,disc}){
 const ink='#20273f',cream='#fff3ce',leaf='#45b858',pink='#ff8fa9'
 function eyes(p,y,z,w=.14){
  for(const side of [-1,1]){
   orb(p,ink,side*w,y,z,.039,.057,.031)
   orb(p,'white',side*w-.009,y-.018,z+.026,.013)
   orb(p,pink,side*(w+.077),y+.058,z-.025,.048,.024,.014)
  }
  orb(p,ink,0,y+.054,z,.038,.022,.018)
 }
 function sprout(p){
  rod(p,'#714834',0,-.21,.36,-.035,-.397,.38,.027)
  orb(p,leaf,.10,-.33,.39,.146,.062,.046).rotation.z=.5
  orb(p,'#98d943',-.113,-.33,.38,.106,.053,.041).rotation.z=-.55
 }
 function fruitModel(p,k){
  const c=skins[k]
  if(k===4){
   for(const [x,y] of [[0,.26],[-.14,.075],[.14,.075],[-.24,-.12],[0,-.12],[.24,-.12]])
    orb(p,c,x,y,.24,.159,.155,.15)
   orb(p,'#aa78ef',0,-.02,.35,.16)
   sprout(p)
  }else if(k===8){
   for(const i of [-1,1]){
    rod(p,leaf,.02,-.31,.26,.19*i,.1,.2,.027)
    orb(p,c,i*.19,.135,.22,.205)
    orb(p,'#fff1dc',i*.19-.059,.07,.41,.041)
   }
   sprout(p)
  }else{
   const r=k===3?.31:.376
   if(k===3)orb(p,c,0,-.1,.32,.218,.221,.21)
   orb(p,c,0,k===3?.12:.047,r,r,k===1?.337:r*.95,r)
   if(k===1){
    for(let a=-1;a<=1;a++)orb(p,'#57ba50',a*.119,-.225,.518,.065,.132,.045).rotation.z=a*.78
    for(let i=-1;i<2;i++)orb(p,cream,.119*i,.247-Math.abs(i)*.04,.666,.019,.031,.022)
   }else if(k===0){
    for(let i=0;i<5;i++)orb(p,'#3569c1',Math.cos(i*1.257)*.054,-.207+Math.sin(i*1.257)*.044,.64,.052,.042,.035)
   }else if(k===6||k===9){
    for(let i=-1;i<=1;i++)orb(p,k===9?'#fc8041':leaf,i*.11,-.282,.415,.067,.175,.048).rotation.z=i*.44
   }else if(k===7){
    for(const i of [-1,1])orb(p,'#149578',i*.235,.028,.56,.039,.234,.084)
   }else sprout(p)
   eyes(p,.036,2*r-.011,k===3?.1:.128)
   orb(p,'#fffbe2',-.183,-.093,1.76*r,.046,.069,.03).rotation.z=-.52
  }
 }
 function flower(p,c){
  const count=5+c%3
  for(let i=0;i<count;i++){
    const a=i*Math.PI*2/count
    orb(p,dyes[c],Math.cos(a)*.238,Math.sin(a)*.238,.19,.22,.146,.13).rotation.z=-a
  }
  orb(p,'#ffdb4a',0,0,.32,.182,.182,.113)
  orb(p,cream,-.066,-.043,.42,.039)
 }
 function pet(p,rabbit=false){
  const c=rabbit?'#b38bf8':'#ff9738'
  for(const i of [-1,1]){
   if(rabbit){
    orb(p,c,i*.156,-.22,.227,.104,.247,.122).rotation.z=i*.13
    orb(p,'#ffa5be',i*.16,-.253,.329,.055,.17,.04).rotation.z=i*.13
   }else{
    const ear=box(p,c,i*.24,-.171,.238,.25,.252,.216,.052)
    ear.rotation.z=.66*i
    orb(p,pink,i*.248,-.209,.353,.065,.094,.034)
   }
  }
  orb(p,c,0,.05,.265,.407,.323,.26)
  orb(p,cream,0,.177,.472,.202,.127,.05)
  eyes(p,.081,.513,.149)
  if(!rabbit)for(let i=-1;i<2;i++)orb(p,'#a6542d',i*.093,-.153,.458,.023,.065,.018)
 }
 function jade(p,k){
  if(k>=8)return label(p,'東中發南'[k-8],0,0,.023,.86,k===9?'#ce2935':'#007b5b')
  const pts=[[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[1,-1],[-1,1],[1,1]]][k%4]
  for(const [a,b] of pts){
   const x=a*.197,y=b*.233
   if(k<4){
    ring(p,'#165a89',x,y,.02,k===0?.248:.108,.032)
    disc(p,'#e74938',x,y,.026,k===0?.127:.048,.04)
   }else{
    const bamboo=group(p,x,y,.035);bamboo.rotation.z=-.25
    box(bamboo,'#139358',0,0,0,.124,.31,.061,.027)
    box(bamboo,'#155e48',0,0,.024,.15,.06,.045,.014)
   }
  }
 }
 function bus(p,c){
  for(const x of [-.61,.61])for(const y of [-.4,.4])box(p,ink,x,y,.137,.325,.117,.234,.047)
  box(p,swatches[c],0,0,.296,1.858,.826,.487,.14)
  box(p,'#213756',0,0,.451,1.627,.836,.218,.075)
  box(p,'#8fddff',.623,0,.56,.272,.623,.048,.023)
  for(const x of [-.44,-.09,.26])for(const y of [-.415,.415])box(p,'#6cbdeb',x,y,.43,.256,.04,.165,.02)
  box(p,swatches[c],-.134,0,.593,1.234,.77,.173,.083)
  for(const y of [-.245,.245]){
   orb(p,'#ffffaf',.9,y,.31,.065,.095,.07)
   rod(p,ink,.115,y*.73,.694,.32,0,.694,.046)
  }
  rod(p,ink,-.141,0,.694,.315,0,.694,.046)
  label(p,marks[c],-.443,0,.699,.45,ink)
 }
 function object(p,k){
  switch(k){
   case 0:
    ring(p,'#52baff',.235,.02,.234,.15,.061)
    disc(p,'#52baff',-.068,0,.242,.307,.46)
    ring(p,'#a1e1ff',-.068,0,.472,.283,.029)
    disc(p,'#793f22',-.068,0,.477,.257,.011)
    break
   case 1:
    orb(p,'#ffcc23',.038,.095,.205,.366,.27,.2)
    orb(p,'#ffe437',-.169,-.137,.366,.218)
    orb(p,'#f57417',-.36,-.117,.397,.11,.059,.056)
    orb(p,ink,-.214,-.121,.58,.036)
    orb(p,'#ffeb74',.117,.099,.368,.195,.113,.055).rotation.z=.21
    break
   case 2:
    box(p,'#ec4545',0,0,.07,.646,.785,.121,.052)
    box(p,cream,0,0,.183,.6,.736,.15,.05)
    box(p,'#ff6161',0,0,.285,.646,.785,.082,.034)
    box(p,'#bd3244',-.226,0,.215,.082,.789,.235,.021)
    for(const y of [-.144,-.022])box(p,cream,.06,y,.339,.286,.032,.035)
    break
   case 3:pet(p,true);break
   case 4:
    orb(p,'#ff823b',0,0,.357,.361)
    for(const r of [0,.86,-.86])ring(p,'#653424',0,0,.357,.36,.014).rotation.y=r+Math.PI/2
    ring(p,'#653424',0,0,.357,.36,.014).rotation.x=Math.PI/2
    break
   case 5:
    box(p,'#52c77a',0,0,.197,.645,.62,.395,.058)
    box(p,'#7fea82',0,0,.408,.71,.681,.132,.032)
    for(const d of [0,1])box(p,'#ffd92e',0,0,.451,.12,.689,.08).rotation.z=d*Math.PI/2
    for(const j of [-1,1])ring(p,'#ffd92e',j*.109,0,.557,.108,.038).rotation.x=.72
    break
   case 6:star(p,'#ffcd2d',0,0,.06,.426);eyes(p,0,.221,.112);break
   case 7:
    box(p,'#34c8c5',0,0,.16,.794,.55,.321,.078)
    box(p,'#31567a',0,-.279,.148,.303,.166,.23,.046)
    disc(p,cream,.06,0,.36,.227,.105)
    disc(p,'#3e4c77',.06,0,.435,.159,.067)
    orb(p,'#d6faff',.012,-.06,.472,.038)
    break
   case 8:
    box(p,'#e6804b',0,.246,.172,.488,.266,.312,.055)
    box(p,'#ffaa72',0,.11,.208,.56,.079,.348,.031)
    rod(p,'#688c41',0,.113,.216,0,-.25,.24,.027)
    for(const i of [-1,1])orb(p,'#72cc39',i*.148,-.15+i*.057,.217,.12,.249,.101).rotation.z=i*.72
  }
 }
 return {fruitModel,pet,flower,jade,bus,object}
}
