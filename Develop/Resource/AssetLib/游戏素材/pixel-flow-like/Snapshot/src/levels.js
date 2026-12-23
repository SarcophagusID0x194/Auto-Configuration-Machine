export const colors = {
  k:'#373950', o:'#ff962e', w:'#fff8df', p:'#ff596e', y:'#ffda3b',
  t:'#28d5bf', b:'#56adff', v:'#af83fb', g:'#91dd4b'
}

// Pixel drawings use inclusive grid coordinates. Outlines only grow into empty cells.
function drawing(n, paint) {
  const cells = Array(n*n).fill('')
  function box(c,x,y,r=x,b=y){
    for(let j=y;j<=b;j++) for(let i=x;i<=r;i++)
      if(j>=0&&i>=0&&j<n&&i<n) cells[j*n+i]=c
  }
  function spans(c,y,...pairs){
    for(let i=0;i<pairs.length;i+=2) box(c,pairs[i],y++,pairs[i+1])
  }
  function stamp(x,y,...rows){
    rows.forEach((row,j)=>[...row].forEach((c,i)=>{if(c!=='.') box(c,x+i,y+j)}))
  }
  function oval(c,x,y,a,b){
    for(let j=-b;j<=b;j++){
      const d=Math.round(a*Math.sqrt(1-(j/(b+.35))**2))
      box(c,x-d,y+j,x+d)
    }
  }
  function outline(){
    cells.slice().forEach((c,i)=>{
      if(!c) return
      const x=i%n,y=Math.floor(i/n)
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])
        if(!cells[i+dy*n+dx]) box('k',x+dx,y+dy)
    })
  }
  function glow(x,y,c='y'){box(c,x-1,y,x+1);box(c,x,y-2,x,y+2)}
  function face(x,y,s){
    for(const a of [x-s,x+s-1]){
      box('k',a,y,a+1,y+2); box('w',a,y)
    }
    box('p',x-s-1,y+3,x-s+1);box('p',x+s-1,y+3,x+s+1)
    box('k',x-1,y+3,x+1);box('k',x-2,y+2);box('k',x+2,y+2)
  }
  paint({box,spans,stamp,oval,outline,glow,face})
  return {n,cells}
}

const cat = drawing(29,({box,spans,stamp,glow,outline})=>{
  // Tail curls behind the paws
  spans('o',14,24,26,23,27,23,27,23,27,23,27,22,26,21,26,19,25,17,24,17,23,17,21)
  box('w',24,14,26,16);box('w',23,15,27,16);box('k',23,19,25);box('k',22,20,23)
  box('k',21,23,22);box('k',21,21,21,22)
  spans('o',16,7,17,7,17,6,18,6,18,6,19,5,19,5,20,5,20,5,20,6,19)
  box('k',18,18,18,19);box('k',19,20,19,21);box('k',20,22,20,24)
  box('w',9,18,15,25);box('w',7,24,17,25)
  box('k',8,22,8,23);box('k',12,23,12,25);box('k',16,22,16,23)
  box('p',7,18,17,18);box('k',8,19,16)
  stamp(10,18,'.kkk.','kyyyk','kywyk','.kkk.')
  // Ears, head and white muzzle
  spans('o',2,5,6,5,7,5,8,5,9)
  spans('o',2,18,19,17,19,16,19,15,19)
  box('o',5,6,19,8);box('o',9,5,15)
  spans('o',9,4,20,4,20,3,21,3,21,3,21,4,20,5,19,6,18,8,16)
  stamp(6,5,'p..','pp.','ppp');stamp(16,5,'..p','.pp','ppp')
  box('k',10,5,10,6);box('k',12,5,12,7);box('k',14,5,14,6)
  spans('w',10,12,12,11,13,10,14,8,16,5,19,5,19,6,18,8,16)
  for(const x of [7,16]) stamp(x,10,'wk','kk','kk')
  box('p',5,13,7);box('p',17,13,19)
  stamp(10,12,'..k..','k.k.k','.k.k.')
  box('k',3,11,4);box('k',20,11,21)
  outline()
  stamp(22,3,'.pp.pp.','pwppppp','ppppppp','.ppppp.','..ppp..','...p...')
  glow(1,8);stamp(24,10,'.y.','yyy','.y.');glow(2,21)
})

const berry = drawing(25,({box,stamp,spans,outline,face,glow})=>{
  spans('p',6,6,18,4,20,3,21,3,21,2,22,2,22,2,22,3,21,3,21,4,20,4,20,5,19,6,18,7,17,8,16,9,15,11,13)
  stamp(5,1,'........ggg....','.......ggg.....','.gggg..ggg.ggg.','..ggggggggggg..','...ggggggggg...','ggggggggggggggg','.gggkkgggkkggg.','...k..ggg..k...','.......g.......')
  outline();face(12,11,5)
  for(const [x,y] of [[5,9],[10,10],[15,10],[19,9],[4,12],[20,12],[7,16],[11,17],[16,16],[13,20]])box('y',x,y,x,y+1)
  glow(2,4);glow(21,19)
})

const space = drawing(27,({box,stamp,spans,oval,outline,glow})=>{
  spans('p',13,7,19,6,20,5,21,4,22,4,22,4,22,4,22,5,21)
  spans('w',2,12,14,11,15,10,16,9,17,9,17,8,18)
  box('w',8,8,18,18);box('k',8,18,18);box('b',9,19,17,20)
  box('p',10,4,16,5);box('p',9,6,17);box('p',12,2,14);box('p',11,3,15)
  oval('k',13,12,4,4);oval('b',13,12,3,3);stamp(11,10,'.ww','ww.','w..')
  box('o',10,21,16,22);box('o',11,23,15);box('o',12,24,14);box('o',13,25)
  outline();box('y',12,21,14,22);box('y',13,23)
  glow(3,7);glow(22,4);glow(24,12);glow(6,23)
})

const frog = drawing(27,({box,stamp,oval,outline,glow})=>{
  oval('t',13,22,12,2);oval('g',13,17,8,6)
  oval('w',13,18,5,4)
  for(const x of [6,20]) {oval('g',x,19,3,3);box('k',x,20,x,22)}
  oval('k',13,12,11,5);oval('g',13,11,11,5)
  for(const x of [7,19]){
    oval('g',x,7,5,5);oval('w',x,7,4,4);oval('k',x,7,2,3)
    box('w',x-1,5,x,6);box('p',x-2,12,x+1)
  }
  stamp(10,11,'k.....k','.kkkkk.','..ppp..')
  outline();glow(2,3);glow(24,4)
})
const ghost = drawing(27,({oval,box,stamp,outline,glow})=>{
  oval('v',13,12,10,10);box('v',3,11,23,21)
  for(const x of [5,13,21]) oval('v',x,21,2,2)
  box('v',1,13,25,15);oval('w',13,12,8,8)
  for(const x of [9,17]){
    oval('k',x,11,2,3);box('w',x-1,9,x,10);box('p',x-2,15,x+1)
  }
  stamp(11,14,'kkkkk','kpppk','.ppp.')
  outline();glow(3,5);glow(22,3);glow(13,22)
})
const chick = drawing(29,({oval,stamp,box,outline,glow})=>{
  box('o',8,24,12,26);box('o',16,24,20,26)
  oval('y',14,15,11,10);oval('y',14,11,9,7);oval('y',12,3,2,2)
  oval('y',16,3,2,1);oval('w',14,20,7,4)
  for(const x of [9,19]){
    oval('k',x,11,1,2);box('w',x,10);box('p',x-2,14,x)
  }
  stamp(11,12,'.kkkkk.','koooook','.koook.','..kkk..')
  for(const x of [4,24]){oval('k',x,18,3,3);oval('y',x,17,3,3)}
  outline();glow(3,6,'t');glow(24,4,'t')
})
const planet = drawing(31,({oval,box,outline,glow,face})=>{
  oval('b',15,15,11,11);oval('t',15,15,10,10)
  for(const [x,y] of [[9,9],[12,7],[21,19],[7,14],[14,23]])oval('b',x,y,3,2)
  face(15,10,4)
  for(let x=1;x<=29;x++){
    const y=22-Math.floor(x*.3)-Math.round((x-15)**2*.028)
    box('k',x,y-1,x,y+2);box('y',x,y,x,y+1)
  }
  outline();glow(4,6,'p');glow(25,24,'p');glow(26,4)
})
const sweet = drawing(29,({oval,box,stamp,spans,outline,glow,face})=>{
  for(let i=0;i<11;i++){
    const d=Math.floor((11-i)*.62)
    box('o',14-d,16+i,14+d)
    for(let x=14-d;x<=14+d;x++) if((x+i)%4===0||(x-i)%4===0) box('y',x,16+i)
  }
  oval('v',14,13,9,6);oval('p',14,10,8,6)
  spans('p',2,14,16,13,16,11,17)
  for(const x of [6,10,14,18,22]) oval('w',x,16,2,2)
  face(14,9,4);outline()
  stamp(9,5,'ww','w.');glow(3,7,'t');glow(24,4);glow(21,22,'t')
})
export const levels = [cat,berry,space,frog,ghost,chick,planet,sweet]
