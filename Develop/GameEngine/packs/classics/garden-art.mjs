const gardenModes={
 water:['彩虹倒水','颜色归瓶','#a5daff','先选一瓶，再点空瓶或同色顶层。每瓶装满一种颜色。'],
 flowers:['花园串串','花束分类','#ffceda','拖动或点选花串，把最右边的同色花移到另一串。集齐四朵就收花。'],
 cats:['猫咪领地','逻辑排除','#ffd68e','每行、每列、每色区各一只猫。猫之间不能相邻，斜角也不行。'],
 mahjong:['竹林对对碰','麻将配对','#a4e7be','配对相同的牌。上方无遮挡且至少一侧空着才能选。'],
 room:['暖屋收纳','寻物整理','#ffd7aa','按收纳篮找物品。暂时用不到的会放在下方，别占满四格。'],
 sled:['雪山冲刺','滑行跳跃','#b7e9fd','左右换道，点击跳跃。躲开松树，踩跳台加速。']
}
const dyes=['#f96278','#36bddb','#ffbb2c','#9167df','#60cc70','#ff8d41','#4981f0','#f4a8d3']
const regionPaint=['#f9aeaa','#a1deff','#ffdc89','#c8b6fc','#93e1b1','#ffb880','#99d8d4','#f4badf']
const svgPic=(art,view='0 0 64 64')=>`<svg aria-hidden="true" viewBox="${view}" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`
function petArt(){
 return svgPic(`<path d="M7 29L8 6 25 16Q32 14 40 16L56 6 57 29C68 62 0 62 7 29Z" fill="#ffa14a" stroke="#4a3541" stroke-width="3"/>
 <path d="M13 21V13L21 18M50 21V13L44 18" fill="#ffc0c1" stroke="#c66145" stroke-width="1.5"/>
 <path d="M26 18l1 6M33 18v7M40 18l-2 5" stroke="#c66727" stroke-width="3"/>
 <ellipse cx="32" cy="41" rx="17" ry="10" fill="#fff5d8"/>
 <path d="M20 31v4m24-4v4" stroke="#4a3541" stroke-width="5"/>
 <path d="M28 39q2 5 4 1 4 4 5-1M29 37h6l-3 3zM11 36L3 34m9 7-8 2m48-7 9-2m-9 7 8 2" stroke="#543442" stroke-width="2.3" fill="none"/>`)
}
function blossom(c){
 const petals=seq(5+c%3)
 return svgPic(petals.map(i=>`<ellipse cx="32" cy="16" rx="12" ry="14" fill="${dyes[c]}" stroke="#50364b" stroke-width="2.5" transform="rotate(${i*360/petals.length} 32 32)"/>`).join('')+
 '<circle cx="32" cy="32" r="11" stroke="#6f4327" stroke-width="2.3" fill="#fff182"/><circle cx="29" cy="28" r="3" fill="white"/>')
}
const tokenSigns=['●','✦','◆','▲','✚','■','♥']
function flask(row){
 const fluid=row.map((k,i)=>`<g transform="translate(0 ${119-27*i})"><rect x="11" y="0" width="48" height="27.5" fill="${dyes[k]}"/>
 <text x="35" y="19" font-size="15" fill="#1c304a" text-anchor="middle" opacity=".75">${tokenSigns[k]}</text></g>`).join('')
 return svgPic(`<path d="M14 12v17Q14 32 8 38V137Q8 150 21 150H49Q62 150 62 137V38Q56 32 56 29V12" fill="#ebfeff" stroke="#2c4262" stroke-width="4"/>
 ${fluid}<path d="M18 41V128" stroke="white" stroke-width="6" opacity=".5"/><rect x="9" y="4" width="52" height="10" rx="5" stroke="#293c59" stroke-width="4" fill="#b3edff"/>`,'0 0 70 155')
}
function bamboo(k){
 const c=['#19699c','#c44148','#168866'][Math.floor(k/4)]
 const points=[[[32,32]],[[22,20],[42,44]],[[17,17],[32,32],[47,47]],[[20,20],[44,20],[20,44],[44,44]]][k%4]
 if(k>=8)return svgPic(`<text x="32" y="49" text-anchor="middle" font-size="47" font-family="KaiTi,serif" font-weight="900" fill="${k===9?'#c44148':c}">${'東中發南'[k-8]}</text>`)
 return svgPic(points.map(([x,y])=>k>=4?`<g transform="translate(${x} ${y}) rotate(22)"><rect x="-5" y="-11" width="10" height="22" rx="4" fill="#198968"/><path d="M-6 0H6" stroke="#10493c" stroke-width="4"/></g>`:`<circle cx="${x}" cy="${y}" r="${points.length===1?19:9}" fill="none" stroke="${c}" stroke-width="4"/><circle cx="${x}" cy="${y}" r="4" fill="#ea5a50"/>`).join(''))
}
const thingsArt=[
 '<path fill="#63bbff" d="M7 19H45V50Q26 59 7 50ZM45 24C65 21 64 48 45 44"/><path fill="#73432b" d="M7 19C7 11 45 11 45 19S7 27 7 19"/><path stroke="white" d="M13 29V41"/>',
 '<path fill="#ffcb40" d="M12 25Q-1 5 17 5Q27 4 28 19Q29 22 40 20Q59 12 58 31C60 65 5 61 5 42L18 42Z"/><path d="M4 16L14 12L15 21Z" fill="#fe7e36"/><circle cx="21" cy="12" r="1"/><path d="M27 35Q37 29 47 36Q38 50 27 35" fill="#ffe882"/>',
 '<rect x="11" y="9" width="42" height="48" rx="6" fill="#ff7171"/><path fill="#fff2df" d="M17 8H50V16H16Q10 12 17 8Z"/><path d="M20 18V55M28 27H45M28 34H39"/>',
 '<path fill="#b88df0" d="M17 34Q10 4 24 4Q32 4 30 22H35Q34 3 42 4Q58 3 46 32Q60 56 32 57Q5 55 17 34Z"/><path d="M24 37v3M39 37v3M30 44h4l-2 2Z"/>',
 '<circle cx="32" cy="32" r="25" fill="#fc9763"/><path d="M8 31H56M32 8V56M15 15Q38 29 15 49M49 15Q26 30 49 49"/>',
 '<path fill="#79d988" d="M7 25H57V54H7Z M5 15H59V27H5Z"/><path d="M28 15Q7-4 14 15M36 15Q57-4 51 15M29 16V54H36V16Z" fill="#ffdb56"/>',
 '<path fill="#ffc945" d="M32 5L40 23L59 25L45 39L48 57L32 48L15 57L19 38L5 25L24 22Z"/><path d="M25 31v3m14-3v3m-9 4q2 3 4 0"/>',
 '<path fill="#62cfca" d="M6 19H21L26 12H40L44 19H58V52H6Z"/><circle cx="32" cy="35" r="12" fill="#fff"/><circle cx="32" cy="35" r="7" fill="#586686"/>',
 '<path d="M30 51h5V27H30Z" fill="#a36b40"/><path fill="#8dd36b" d="M31 31Q7 33 8 10Q32 8 31 31M34 37Q32 12 55 15Q58 37 34 37Z"/><path d="M16 38H48L43 57H21Z" fill="#ee8556"/>'
]
const objectName=['茶杯','小鸭','书本','兔子','篮球','礼物','星星','相机','盆栽']
function household(k){
 return svgPic('<g fill="none" stroke="#473747" stroke-width="3.1">'+thingsArt[k]+'</g>')
}
function winterRider(){
 return svgPic('<path d="M10 53L54 44M13 60L58 51M16 52L20 59M47 46L51 51" fill="none" stroke="#263654" stroke-width="4"/><path fill="#ef594e" stroke="#372e42" stroke-width="2" d="M12 50L19 30L38 26L52 43Z"/><circle cx="28" cy="23" r="17" fill="#ffce8d" stroke="#263654" stroke-width="3"/><path d="M10 24Q9 2 30 5Q47 6 46 24Z" fill="#ff625e" stroke="#263654" stroke-width="3"/><rect x="20" y="20" width="29" height="12" rx="6" fill="#75dafa" stroke="#263654" stroke-width="3"/><path d="M28 24h8" stroke="white" stroke-width="3"/>')
}
function gardenPoster(id){
 const img=(pic,x,y,w,h=w,deg=0)=>`<g transform="rotate(${deg} ${x+w/2} ${y+h/2})">${pic.replace('<svg ',`<svg x="${x}" y="${y}" width="${w}" height="${h}" `)}</g>`
 const tile=(k,x,deg)=>`<g transform="rotate(${deg} ${x+28} 55)"><rect x="${x}" y="21" width="59" height="79" rx="10" fill="#209773" stroke="#293b55" stroke-width="3"/><rect x="${x}" y="14" width="59" height="76" rx="10" fill="#fffce9" stroke="#293b55" stroke-width="3"/>${img(bamboo(k),x+3,23,53)}</g>`
 const pic={
 water:img(flask([0,2,1]),29,7,46,99,-12)+img(flask([2,1,0,2]),82,3,46,99)+img(flask([1,0,1]),135,7,46,99,12),
 flowers:'<path d="M56 48L103 95L153 38M101 88L100 26" stroke="#30784e" stroke-width="8" fill="none"/>'+img(blossom(1),21,25,67)+img(blossom(2),115,19,73)+img(blossom(0),66,1,76)+'<path d="M89 78H118L112 100H98Z" fill="#cc6b4d" stroke="#74393b" stroke-width="3"/>',
 cats:seq(12).map(i=>`<rect x="${41+i%4*33}" y="${4+Math.floor(i/4)*34}" width="31" height="32" rx="5" fill="${regionPaint[[2,1,1,3,2,4,1,3,4,4,3,3][i]]}" stroke="#36485a"/>`).join('')+img(petArt(),49,0,110,110,8),
 mahjong:tile(3,13,-11)+tile(6,137,11)+tile(9,76,0),
 room:img(household(3),17,13,75,75,-14)+img(household(2),119,7,74,74,12)+img(household(1),67,29,79),
 sled:'<path fill="#81a9e3" d="M0 102L58 9L104 79L141 19L210 103Z"/><path fill="#fff" d="M35 43L58 9L80 43L59 31ZM113 56L141 19L171 55L142 42ZM0 106Q131 51 210 89V110H0Z"/>'+img(winterRider(),64,0,100,100,-10)
 }
 return `<svg class="illustration" viewBox="0 0 210 110" aria-hidden="true">${pic[id]}</svg>`
}
