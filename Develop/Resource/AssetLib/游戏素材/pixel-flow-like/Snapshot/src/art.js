import {colors} from './levels.js'
import {track} from './game.js'

const ink='#282739'
export function logo(){
  const letters={
    P:'M0 0H8V1H9V7H8V8H3V12H0ZM3 3V5H6V3Z',
    I:'M0 0H5V2H4V10H5V12H0V10H1V2H0Z',
    X:'M0 0H3V3H4V4H5V3H6V0H9V4H8V5H7V7H8V8H9V12H6V9H5V8H4V9H3V12H0V8H1V7H2V5H1V4H0Z',
    E:'M0 0H8V3H3V4.6H7V7.3H3V9H8V12H0Z',
    L:'M0 0H3V9H7V12H0Z',
    D:'M0 0H7V1H8V2H9V10H8V11H7V12H0ZM3 3V9H6V3Z',
    A:'M0 12V2H1V1H2V0H7V1H8V2H9V12H6V8H3V12ZM3 3V5H6V3Z',
    S:'M1 0H9V3H3V4.5H8V5.5H9V11H8V12H0V9H6V7.5H1V6.5H0V1H1Z',
    H:'M0 0H3V4.5H6V0H9V12H6V7.5H3V12H0Z'
  }
  let x=0
  const word=[...'PIXELDASH'].map((c,i)=>{
    const path='<path transform="translate('+x+' 0)" d="'+letters[c]+'"/>'
    x+=({I:5,E:8,L:7}[c]||9)+(i===4?4:1.35)
    return path
  })
  const shapes=word.join('')
  return `<svg viewBox="0 0 333 66">
    <g stroke="${ink}" stroke-linejoin="round" stroke-linecap="round" stroke-width="4">
     <path d="M3 27h10M1 38h8M7 49h8"/>
     <g transform="rotate(-8 40 32)">
      <rect x="18" y="9" width="48" height="50" rx="12" fill="#149d98"/>
      <rect x="18" y="7" width="48" height="44" rx="11" fill="#47e5c1"/>
      <path d="M25 20q0-6 7-6h6" stroke="white" fill="none"/>
      <path d="M32 26v6m19-6v6m-13 4q4 5 8 0" fill="none"/>
      <path d="M27 36h3m23 0h3" stroke="#ff7783"/>
     </g>
    </g>
    <g transform="translate(85 11) skewX(-8) scale(2.95 3.35)" fill-rule="evenodd" stroke-linejoin="round">
     <g fill="${ink}" stroke="${ink}" stroke-width="2.1"><g transform="translate(0 .95)">${shapes}</g>${shapes}</g>
     <g fill="#fffdf5">${word.slice(0,5).join('')}</g><g fill="#ffcf31">${word.slice(5).join('')}</g>
    </g></svg>`
}

export function belt(){
  const rect=(inset,r,color)=>`<rect x="${inset}" y="${inset}" width="${600-2*inset}" height="${600-2*inset}" rx="${r}" fill="${color}"/>`
  let marks=''
  for(let i=0;i<40;i++){
    if(i===0)continue
    const p=track(i/40),u=(i/10+.5)%4
    const turn=Math.max(-.5,Math.min(.5,(u-Math.round(u))*5))
    const deg=Math.abs(u-Math.round(u))<.1?(Math.round(u)-.5+turn)*90:Math.floor(u)*90
    marks+=`<path transform="translate(${p.x} ${p.y}) rotate(${deg})" d="M8-12H-1L-10 0-1 12H8L0 0Z"/>`
  }
  return `<svg viewBox="0 0 600 600">
    <defs><clipPath id="ring"><path clip-rule="evenodd" d="M0 0H600V600H0Z M60 80Q60 60 80 60H520Q540 60 540 80V520Q540 540 520 540H80Q60 540 60 520Z"/></clipPath></defs>
    <g clip-path="url(#ring)">
    ${rect(0,68,ink)}${rect(4,64,'#a2a7be')}${rect(6,62,'#e4e8f5')}
    ${rect(10,58,ink)}${rect(13,55,'#38394e')}${rect(16,52,'#52546b')}
    <g fill="#787a92">${marks}</g></g>
    <rect x="52" y="52" width="496" height="496" rx="22" fill="none" stroke="${ink}" stroke-width="6"/>
    <rect x="57" y="57" width="486" height="486" rx="18" fill="none" stroke="#c8cedd" stroke-width="8"/>
    <rect x="61" y="61" width="478" height="478" rx="15" fill="none" stroke="${ink}" stroke-width="3"/>
    <path fill="#282739" opacity=".1" d="M62 83Q62 62 80 62H520Q538 62 538 83Q534 70 520 70H80Q66 70 62 83"/>
    <g fill="${ink}" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round">
     <rect x="263" y="541" width="74" height="52" rx="12"/>
     <rect x="263" y="538" width="74" height="50" rx="12" fill="#ffcc31"/>
     <path d="M270 554v-3q0-6 6-6h47q7 0 7 6v3" fill="none" stroke="#ffe782" stroke-linecap="round"/>
     <path d="M296 554 285 563 296 572M312 554 301 563 312 572" fill="none" stroke-width="6" stroke-linecap="round"/>
    </g></svg>`
}

export function robot({c,ammo},id=''){
  const color=c==='k'?'#636786':colors[c]
  const eye=c==='k'?'#85f9ff':'#fff'
  return `<svg class="bot" viewBox="0 0 80 80" aria-hidden="true" ${id}>
    <g stroke="${ink}" stroke-width="3.4" stroke-linejoin="round" fill="${color}">
     <rect x="14" y="58" width="18" height="18" rx="6" fill="${ink}"/>
     <rect x="48" y="58" width="18" height="18" rx="6" fill="${ink}"/>
     <rect x="2" y="31" width="76" height="24" rx="7"/>
     <rect x="9" y="6" width="62" height="66" rx="17"/>
     <path d="M11 45Q11 62 27 62H53Q69 62 69 45V55Q69 70 53 70H27Q11 70 11 55Z" fill="#47213b" stroke="none" opacity=".22"/>
     <path d="M15 25Q15 12 29 12H51Q63 12 64 22" stroke="#fff" stroke-opacity=".48" fill="none" stroke-width="4" stroke-linecap="round"/>
     <rect x="17" y="18" width="46" height="24" rx="11" fill="${ink}" stroke="none"/>
     <path d="M31 27v6m18-6v6" stroke="${eye}" stroke-width="5.8" stroke-linecap="round"/>
     <path d="M19 44h5m32 0h5" stroke="${c==='p'?'#ffc9b3':'#ff7d75'}" stroke-linecap="round"/>
     <text x="40" y="65" fill="white" font-family="Arial Black,Arial,sans-serif" font-size="24" font-weight="1000" text-anchor="middle" stroke-width="5" paint-order="stroke">${ammo}</text>
    </g></svg>`
}
