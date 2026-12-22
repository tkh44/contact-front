// Concept diagrams in normalized drawing coordinates. North is up throughout.
const path = (d, fill, stroke = 'none', w = 0, extra = '') =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;
const line = (d, color, w, extra) => path(d, 'none', color, w, extra);
const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const box = (x,y,w,h,c,a=0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" transform="rotate(${a} ${x+w/2} ${y+h/2})"/>`;
const road = (d,w=11) => line(d,'#42372899',w+4) + line(d,'#dfcba6',w) + line(d,'#f7ebce',1.6);
const trail = d => line(d,'#3a332c80',6) + line(d,'#e7d9b5',3.5,'stroke-dasharray="7 3"');
function shed(x,y,a=0,w=32,h=17,c='#d2cdb9') {
  return `<g transform="translate(${x} ${y}) rotate(${a})">`+
    box(-w/2-2,-h/2+2,w+5,h+4,'#1b201dda')+box(-w/2,-h/2,w,h,c)+
    box(-w/2,0,w,h/2,'#272e375f')+box(-w/2,-1,w,1,'#ffffff99')+'</g>';
}
function grove(x,y,w,h,n=65) {
  let seed = x*103 + y;
  const rand = () => (seed = seed*16807%2147483647)/2147483647;
  const trees = Array.from({length:n},()=>{
    const a = rand()*2*Math.PI, r = Math.sqrt(rand());
    return [Math.round(x+Math.cos(a)*w*r),Math.round(y+Math.sin(a)*h*r),4+Math.floor(rand()*8)];
  }).sort((a,b)=>a[1]-b[1]);
  return trees.map(([u,v,r])=>dot(u+2,v+4,r+1,'#12231e80')+
    dot(u,v,r,['#364b3a','#425238','#223e36','#435944'][r%4])+
    dot(u-2,v-2,r*.66,'#94a96050')).join('');
}
function quarry() {
  const pit = 'M461 149 C398 111 299 100 247 135 Q180 178 204 262 Q231 334 312 339 Q389 345 454 306';
  const pool = 'M414 197 Q439 227 412 264 L354 291 Q311 298 271 270 L251 231 L274 183 Q323 145 393 181Z';
  let s = box(0,0,600,460,'#777b57') + path('M110 -20L421 0 562 104 580 321 427 476 98 419 19 278 37 96Z','#ad9f7e');
  for (const w of [176,137,101,67,33]) {
    s += line(pit,'#655849',w+4)+line(pit,'#958268',w)+line(pit,'#d8c6a3',w-13)+line(pit,'#f3e4c6',w-21);
  }
  s += path(pool,'#338e8e','#a8e1c9',9)+path('M401 214L380 260 316 277 268 242 290 200 349 173Z','#227b81')+
    road('M329 -20 Q317 61 407 76 Q533 100 510 209 Q496 251 515 303 Q524 384 377 398 Q320 401 320 490',16)+
    road('M338 26 Q292 58 189 76 Q68 103 94 254 Q111 366 226 379 L328 430',12)+
    road('M460 94L427 141 475 225 430 319 476 368',8)+
    trail('M170 104 L213 146 170 211 208 307 160 356 M100 223L170 211 233 222 M201 311L329 360 436 323 M205 146L348 100 427 141');
  for (const [x,y,w,h,n] of [[30,55,90,55,90],[8,217,51,115,100],[62,416,96,57,100],[525,25,116,46,90],[587,181,39,90,40],[551,418,115,58,88],[364,35,27,18,9],[400,427,50,20,17]]) s+=grove(x,y,w,h,n);
  for(const [x,y,a] of [[164,104,-26],[161,344,24],[472,229,83]]) {
    s+=`<g transform="translate(${x} ${y}) rotate(${a})">`+box(-47,-26,94,55,'#766e5f')+shed(-15,-12,0,49,16)+shed(28,-5,90,30,15,'#b8573b')+shed(-22,12,0,24,12)+dot(4,12,10,'#413f3e')+dot(3,10,8,'#ded4c4')+'</g>';
  }
  const belt = 'M183 332L128 222 188 116';
  return s + line(belt,'#40382788',16)+line(belt,'#98452e',10)+line(belt,'#f59c69',7,'stroke-dasharray="2 8"');
}
function yard() {
  let s = box(0,0,600,460,'#495858') + path('M-35 37L619 35 620 125 361 396 244 394 -11 105Z','#707674');
  for(let j=-5;j<=5;j++) {
    const t = 300+72*j;
    const d = `M300 363 Q${300+j*61} 208 ${t} 106 L${t} -20`;
    s += line(d,'#343837',16) + line(d,'#82776a',15,'stroke-dasharray="4 4"') + line(d,'#d1c9af',10)+line(d,'#474949',6);
  }
  s += road('M-10 124H610 M-10 268H610 M69 0L70 268 185 416H415L530 268V0 M300 420V480',14);
  for (let i=0;i<2;i++) {
    s+=grove(i*540+25,363,65,100,88)+grove(i*461+66,16,62,22,25);
    for(let k=0;k<3;k++) s+=shed(i*337+113+36*k,62,90,77,29,k===2?'#b67a5b':'#909fa2');
  }
  for(const [x,y,a,n] of [[97,160,-39,3],[169,156,-29,2],[231,166,-15,3],[300,214,0,2],[370,157,15,2],[418,172,29,3],[505,162,39,2],[211,296,-46,2],[382,302,44,2],[300,20,0,3]]) {
    s += `<g transform="translate(${x} ${y}) rotate(${a})">`;
    for(let i=0;i<n;i++) s+=shed(0,i*31,90,27,13,i===1?'#a1a996':'#c36043');
    s+='</g>';
  }
  s+=shed(44,184,90,94,32)+shed(557,185,90,94,33)+shed(276,97,0,32,21)+shed(136,321,52,75,26)+shed(459,323,-52,75,26);
  for(const [r,c] of [[54,'#363e3f'],[51,'#b7ad96'],[46,'#586260'],[41,'#272d30'],[38,'#727979']]) s+=dot(300,357,r,c);
  return s+line('M260 377L340 337','#252d32',14)+line('M260 377L340 337','#bab8a9',8)+dot(300,357,6,'#252d32');
}
function oval() {
  const lap = 'M204 103H396A128 128 0 0 1 396 359H204A128 128 0 0 1 204 103Z';
  let s = box(0,0,600,460,'#738357');
  for(let j=0;j<8;j++) s+=box(j*84,0,41,460,'#bfc08015');
  for(const x of [40,555]) for (const y of [35,425]) s+=grove(x,y,100,60);
  s+=road('M300 -10V109 M300 360V470 M0 230H86 M525 230H615')+
    line(lap,'#303b30',74)+line(lap,'#c5b9a4',68)+line(lap,'#a15238',61)+
    line(lap,'#c17651',45)+line(lap,'#edc39099',33)+line(lap,'#bd724b',29)+line(lap,'#f2d59c',2,'stroke-dasharray="12 12"');
  for (const y of [44,418]) {
    for (const x of [207,392]) {
      s+=shed(x,y,0,124,32,'#a7aaa2');
      for(let i=-2;i<=2;i++)s+=box(x-60,y+5*i,120,2,'#383d42');
    }
  }
  s+=trail('M129 133L218 208 381 258 476 326 M128 327L218 255 381 209 471 131 M300 99L310 174 282 284 300 359');
  for(const [x,y,w,h,n] of [[307,229,39,27,19],[234,166,60,20,32],[379,298,63,19,28],[157,229,34,39,33],[443,227,34,43,34],[238,301,39,16,18],[384,163,47,19,19]]) s+=grove(x,y,w,h,n);
  for (const x of [25,576]) for(const y of [174,284]) s+=shed(x,y,90,59,22);
  return s+shed(195,232,90,36,14)+shed(403,234,90,37,14)+line('M295 75V130 M295 332V385','#f3ece1',9,'stroke-dasharray="4 4"');
}
function fork() {
  let s=box(0,0,600,460,'#8d8a52');
  for(let j=0;j<5;j++) for(let i=0;i<7;i++) {
    const x=i*110-53,y=j*108-55;
    s+=`<g transform="rotate(${i<3?-14:19} ${x} ${y})">`+box(x,y,107,103,['#bb983d','#807e4a','#ba8544','#9fa04d','#dbb757'][(i*3+j)%5]);
    for(let k=0;k<14;k++)s+=box(x+k*7.5,y,2,103,'#3e311835');
    s+='</g>';
  }
  s+=road('M-20 73L146 81 309 47 582 86H610',8);
  for(const [x,y,w,h,n] of [[11,312,50,155,77],[591,355,56,119,62],[551,34,48,52,34],[53,30,44,32,26],[189,404,69,37,43],[403,437,65,44,39],[302,183,122,121,320],[244,238,70,53,62],[428,103,20,39,20],[409,281,54,28,23]]) s+=grove(x,y,w,h,n);
  for(let r=0;r<5;r++)s+=`<ellipse cx="298" cy="185" rx="${115-r*18}" ry="${125-r*20}" fill="none" stroke="#cddd9e55" stroke-width="2" transform="rotate(26 298 185)"/>`;
  s+=road('M300 480V353 Q298 334 266 322 L155 260 Q111 235 110 189 L108 -10 M295 365 Q295 339 351 325 Q526 280 491 215 C429 122 534 183 493 61 L482 -10',16)+
    trail('M107 176 L204 170 273 210 342 185 441 213 493 204 M224 301L273 210 285 108 309 52');
  for(const [x,y,a] of [[65,200,4],[176,302,28],[526,240,-12],[434,178,12],[407,341,-18],[358,126,17]]) {
    s+=shed(x,y,a,37,18,'#c8bca2')+shed(x+12,y+24,a,24,13,'#9e5536');
  }
  for (const [x,y] of [[218,129],[281,157],[346,230]]) s+=line(`M${x} ${y}l22 33`,'#111c1c99',4)+line(`M${x} ${y}l-22 3m22 -3l12 17m-12 -17l7 -21`,'#f8f3db',4)+dot(x,y,5,'#dedccc');
  return s;
}
export const drawings = [quarry, yard, oval, fork].map(draw=>draw());
