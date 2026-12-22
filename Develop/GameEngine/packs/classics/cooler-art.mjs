// The order tickets, flying tokens and modeled packages use the same visual key.
const drinkStyle=[
 ['#fa2441','#ff8377','#960b36','can','M0 8C-18-3-5-12 0-5C5-12 18-3 0 8Z'],
 ['#ff8314','#ffe35c','#c43a06','bottle','M0-9 2-5 7-7 5-2 10 0 5 2 7 7 2 5 0 9-2 5-7 7-5 2-10 0-5-2-7-7-2-5Z'],
 ['#1b9efa','#86edff','#1a44be','carton','M0-10Q-13 5 0 9Q13 5 0-10Z'],
 ['#32c631','#d2fc5e','#008345','bottle','M-6 6Q-10-5 8-8Q10 7-4 7L4-4Z'],
 ['#9b36ee','#f596ff','#51139f','can','M-9-4a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M1-4a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M-4 4a4 4 0 1 0 8 0a4 4 0 1 0-8 0'],
 ['#b95a2a','#ffbf66','#693322','cup','M4-9Q-8-10-6 5Q0 3 0-2Z M-4 9Q8 10 6-5Q0-3 0 2Z'],
 ['#ff58a2','#ffccdf','#d71977','carton','M0-5C5-14 8-5 5-3C15-4 10 6 5 4C9 12-1 12 0 6C-7 13-11 5-6 2C-15-1-6-9 0-5Z'],
 ['#ffd411','#ffff8b','#e68209','bottle','M1-10-8 2-1 2-3 11 9-3 2-3 5-10Z'],
 ['#00cebe','#74ffed','#007392','can','M0-10 3-3 10 0 3 3 0 10-3 3-10 0-3-3Z']
]
function storeSymbols(){
 return '<svg class="defs" xmlns="http://www.w3.org/2000/svg"><defs>'+drinkStyle.map(([c,hi,lo,type,mark],i)=>{
  const bottle=type==='bottle',can=type==='can',cup=type==='cup'
  const path=bottle?'M17 11H31V17C31 22 40 23 40 31V61Q40 68 34 68H14Q8 68 8 61V31C8 23 17 22 17 17Z':can?'M9 14H39L42 21V60L38 67H10L6 60V21Z':cup?'M4 21H44L38 63Q38 68 33 68H15Q10 68 10 64Z':'M6 21L14 10H34L42 21V63Q42 68 37 68H11Q6 68 6 63Z'
  const top=bottle?'<rect x="14" y="4" width="20" height="10" rx="3" fill="'+lo+'"/><rect x="16" y="5" width="16" height="5" rx="2" fill="'+hi+'"/>':can?'<rect x="7" y="11" width="34" height="5" rx="2" fill="#f5fbff"/><rect x="8" y="64" width="32" height="4" rx="2" fill="#cfdbef"/>':cup?'<path fill="#fff5da" d="M7 18L10 9H38L41 18Z"/><rect x="2" y="15" width="44" height="8" rx="3" fill="#fffbea"/>':'<path d="M6 22L14 9H34L42 22Z" fill="#fff7ee"/><rect x="12" y="6" width="24" height="6" rx="2" fill="'+c+'"/>'
  return `<linearGradient id="sip${i}"><stop stop-color="${lo}"/><stop offset=".24" stop-color="${hi}"/><stop offset=".5" stop-color="${c}"/><stop offset=".78" stop-color="${c}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
  <symbol id="bev${i}" viewBox="0 0 48 72"><g stroke="#24134f" stroke-width="2" stroke-linejoin="round">
  <path d="${path}" fill="url(#sip${i})"/>${top}</g>
  <path d="M13 ${bottle?31:25}v13" stroke="#fff" stroke-opacity=".62" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M14 59q10 5 20-1" stroke="${lo}" fill="none" stroke-width="3"/>
  <circle cx="24" cy="43" r="12.5" fill="#ffffec"/><path d="${mark}" fill="${lo}" transform="translate(24 43)"/></symbol>`
 }).join('')+'</defs></svg>'
}
const sip=k=>`<svg viewBox="0 0 48 72" aria-hidden="true"><use href="#bev${k}"/></svg>`
function customer(id){
 const k=id%4,bunny=k===2,cat=k===1
 const fur=['#ffa43c','#ffc457','#f9f4fc','#cc7a42'][k]
 const ears=[-1,1].map(d=>`<g transform="translate(${40+d*21} 31) rotate(${d*13})">
 ${cat?'<path d="M-14 3L0-24 14 4" fill="'+fur+'" stroke="#622b35" stroke-width="3"/><path d="M-7 0L0-15 7 0" fill="#fe8d82"/>':
 '<ellipse cy="'+(bunny?-8:0)+'" rx="12" ry="'+(bunny?21:12)+'" fill="'+fur+'" stroke="#612443" stroke-width="3"/><ellipse cy="'+(bunny?-8:0)+'" rx="6" ry="'+(bunny?14:6)+'" fill="#ff9a9e"/>'}</g>`).join('')
 return `<svg viewBox="0 0 80 76" class="buyer" aria-hidden="true">${ears}
 <ellipse cx="40" cy="45" rx="32" ry="26" stroke="#5b2444" stroke-width="3" fill="${fur}"/>
 <ellipse cx="40" cy="56" rx="19" ry="13" fill="#fff4cb"/>
 ${[24,56].map(x=>`<ellipse cx="${x}" cy="44" rx="4.6" ry="6.7" fill="#3a1633"/><circle cx="${x-1}" cy="41" r="2" fill="white"/><ellipse cx="${x+(x<40?-4:4)}" cy="52" rx="5" ry="3" fill="#ff8891"/>`).join('')}
 <path d="M35 51Q40 48 45 51Q40 61 35 51" fill="#61213a"/><path d="M34 57q6 7 12 0" fill="none" stroke="#722038" stroke-width="2.5" stroke-linecap="round"/>
 ${k===0?'<path d="M28 24L23 9 34 15 40 4 47 15 58 9 52 24Z" fill="#ffdf2c" stroke="#973b05" stroke-width="2.5"/><circle cx="40" cy="17" r="4" fill="#fa3272"/>':k===3?'<path d="M13 30Q17 5 42 11Q60 12 62 25L73 29Q50 40 37 29Z" stroke="#432265" stroke-width="2.5" fill="#46afff"/>':''}</svg>`
}
function coolerPoster(){
 return '<svg class="illustration" viewBox="0 0 210 110" aria-hidden="true"><rect x="13" y="12" width="184" height="93" rx="18" fill="#2040a1" stroke="#592547" stroke-width="3"/><path d="M16 89H195" stroke="#83eeff" stroke-width="6"/>'+
 [0,1,2,3,4].map((k,i)=>`<use href="#bev${k}" x="${15+i*36}" y="26" width="36" height="61"/>`).join('')+
 range(10).map(i=>`<path d="M${5+i*20} 4h20v14a10 10 0 0 1-20 0Z" fill="${i%2?'#fff4de':'#ff504e'}" stroke="#9c4651" stroke-width="1.4"/>`).join('')+'</svg>'
}
