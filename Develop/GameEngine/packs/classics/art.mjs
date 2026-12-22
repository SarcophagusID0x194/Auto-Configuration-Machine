// Source palette: Pixel Flow Like / src/levels.js. All fruit silhouettes drawn for this pack.
const fruitNames=['蓝莓','草莓','橘子','青梨','葡萄','桃子','菠萝','西瓜','樱桃','皇冠瓜']
const shades=['#484bba','#c23155','#df5b24','#4ba641','#7545b3','#d45778','#ee9131','#159377','#ad2848','#daa326']
const skins=[colors.b,colors.p,colors.o,colors.g,colors.v,'#ff99a2',colors.y,colors.t,'#f24763','#ffc526']
const shapes=[
'M13 40Q10 18 30 16Q55 12 56 38Q55 56 33 57Q15 57 13 40Z',
'M8 28Q9 12 34 16Q63 15 53 35Q43 58 32 58Q19 57 8 28Z',
'M8 36Q8 14 32 15Q56 14 56 36Q56 58 32 58Q8 58 8 36Z',
'M22 19Q31 7 42 19C46 24 43 28 51 35C62 51 46 60 32 59C11 59 6 46 14 35Q20 29 22 19Z',
'M12 26C11 15 23 11 31 16C48 8 60 21 51 32C57 40 48 49 43 48Q32 68 21 48Q9 48 12 36Q7 31 12 26Z',
'M32 19C12 6 2 28 12 42Q18 53 32 59Q56 48 56 32C56 17 43 11 32 19Z',
'M13 37Q13 18 32 18Q51 18 51 37L51 44Q50 59 32 59Q13 59 13 43Z',
'M6 35Q8 14 34 14Q59 15 58 37Q57 57 32 58Q6 57 6 35Z',
'M32 28C53 11 70 40 50 53Q39 59 32 51Q20 59 10 50C-3 32 16 15 32 28Z',
'M7 36Q8 14 32 14Q57 14 57 36Q57 58 32 58Q7 58 7 36Z']
const details=[
'<path fill="#5145a4" d="M20 17l6 1 5-6 3 6 8 1-6 5 1 6-7-4-7 3 2-6z"/>',
'<path fill="#6dca59" stroke="#347052" stroke-width="2" d="M31 15Q16 6 11 15L22 18 18 26 32 21 44 27 42 19 53 15Q45 8 34 15L31 6 27 7Z"/><path d="M16 31l1 2m29 9-1 2M27 49l1 1m13-23 1 1" stroke-width="3" stroke="#ffe798"/>',
'<path d="M32 17l-2-7" stroke="#864326" stroke-width="4"/>',
'<path d="M29 16q0-5 5-11" stroke="#774224" stroke-width="4"/>',
'<path d="M13 30q8 4 13-5 7 10 14 1 4 6 12 3M19 45q4 5 8 3m10 0q6 0 9-4" stroke="#9262d4" stroke-width="3" fill="none"/>',
'<path d="M32 20q6 6 3 11" stroke="#e75a7b" stroke-width="3" fill="none"/>',
'<path d="M26 20L15 6 27 10 33 1 38 11 50 6 40 21Z" fill="#68c752" stroke="#276358" stroke-width="2.5"/><path d="M16 31l26 23m-20 0 26-23M23 22l27 23m-36 0 27-23" stroke="#d89421" opacity=".5" stroke-width="2" fill="none"/>',
'<path d="M22 17q-16 17-3 36M32 15q-6 8-6 15m16-13q17 20 3 36M31 54l-1-6" fill="none" stroke="#0a9d77" stroke-width="5"/>',
'<path d="M17 26Q28 22 35 8Q37 22 47 25" fill="none" stroke="#3c6f49" stroke-width="4"/>',
'<path d="M17 18L10 4 26 10 32 1 40 11 54 4 48 19Z" fill="#ffe360" stroke="#bd7622" stroke-width="2"/>']
function fruitDefs(){
 return '<svg class="defs" aria-hidden="true"><defs>'+shapes.map((d,i)=>`
 <linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="${skins[i]}"/><stop offset=".6" stop-color="${skins[i]}"/><stop offset="1" stop-color="${shades[i]}"/></linearGradient>
 <symbol id="f${i}" viewBox="0 0 64 64" stroke-linecap="round" stroke-linejoin="round">
 <path d="${d}" fill="url(#g${i})" stroke="#253852" stroke-width="2.6"/>
 ${[0,2,3,4,5,7,8].includes(i)?'<path d="M32 15Q32 3 50 5Q48 17 32 15Z" fill="#80d853" stroke="#286650" stroke-width="2.4"/>':''}
 ${details[i]}
 <ellipse cx="19" cy="26" rx="4.3" ry="2.5" transform="rotate(-45 19 26)" fill="white" opacity=".62"/>
 <g fill="#37293e"><ellipse cx="23" cy="36" rx="2.7" ry="3.6"/><ellipse cx="41" cy="36" rx="2.7" ry="3.6"/></g>
 <path d="M29 39q3 4 6 0" fill="none" stroke="#37293e" stroke-width="2.1"/>
 <path d="M18 41h2m24 0h2" stroke="#ff9a92" stroke-width="4"/>
 </symbol>`).join('')+'</defs></svg>'
}
function fruit(k){return k<0?'':`<svg class="fruit" viewBox="0 0 64 64" aria-label="${fruitNames[k]}"><use href="#f${k}"/></svg>`}
const paths={
 home:'M3 11 12 3 21 11V21H15V14H9V21H3Z',
 sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 4Q26 12 19 20',
 silent:'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15',
 restart:'M4 4V10H10M4 10A8.5 8.5 0 1 1 5 17',
 undo:'M9 4 3 10 9 16M3 10H14Q22 10 21 20',
 hint:'M9 18V16C9 13 5 13 5 9A7 7 0 0 1 19 9C19 13 15 13 15 16V18ZM10 21H14',
 go:'M5 12H19M13 5 20 12 13 19',play:'M7 4 20 12 7 20Z'
}
function icon(name){return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`}
function illustration(id){
 if(id==='cooler')return coolerPoster()
 if(gardenModes[id])return gardenPoster(id)
 if(additions[id])return posterPack(id)
 const item=(k,x,y,w,r=0)=>`<use href="#f${k}" x="${x}" y="${y}" width="${w}" height="${w}" transform="rotate(${r} ${x+w/2} ${y+w/2})"/>`
 const tile=(x,y,k)=>`<rect x="${x}" y="${y+4}" width="45" height="45" rx="10" fill="#b27944" stroke="#374659" stroke-width="2"/><rect x="${x}" y="${y}" width="45" height="45" rx="10" fill="#fffbea" stroke="#374659" stroke-width="2"/>`+item(k,x+2,y+1,41)
 const art={
 merge:item(1,5,45,56,-12)+item(1,49,45,56,9)+item(2,112,6,96,14)+'<path d="M76 14h14V4l22 18-22 17v-9H76Z" fill="white" stroke="#354464" stroke-width="3"/>',
 match:[2,0,2,3,1,1,1,0].map((k,i)=>item(k,6+i%4*50,3+Math.floor(i/4)*48,51)).join('')+'<rect x="5" y="52" width="150" height="50" rx="17" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="6 5"/>',
 stack:tile(35,8,1)+tile(82,8,0)+tile(129,8,1)+tile(35,55,2)+tile(82,55,3)+tile(129,55,2)+tile(58,30,4)+tile(106,30,4),
 arrows:'<g stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="#7450ba" d="M35 82V24H97M81 10 98 24 81 38"/><path stroke="#008f8a" d="M171 27V81H103M119 66 102 81 119 96"/><path stroke="#f47944" d="M66 84V54H140V19M124 36 140 18 156 36"/></g>'}
 return `<svg class="illustration" viewBox="0 0 210 110" aria-hidden="true">${art[id]}</svg>`
}
