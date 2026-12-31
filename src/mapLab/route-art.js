// District sheet, drawn once on parchment. The selected leg is traced in ink.
// Coordinates are diagrammatic. The individual battlefields have metric grids.
let districtSurvey;
const outgoing=[
  [[90,337],[80,297],[103,274],[115,223],[141,195]],
  [[141,195],[146,229],[184,262],[226,266],[256,299]],
  [[256,299],[276,248],[266,201],[300,174],[309,128]],
  [[309,128],[369,108],[394,139],[453,139],[471,174]],
  [[471,174],[468,234],[504,236],[531,268],[568,301]],
  [[568,301],[621,267],[600,234],[648,215],[621,181],[647,127],[626,78]],
  [[626,78],[558,95],[521,123],[490,121],[471,174]]
];
function districtPlate(){
  const sheet=document.createElement('canvas');sheet.width=1440;sheet.height=832;
  const p=sheet.getContext('2d');p.scale(2,2);
  let seed=837;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  rect(p,0,0,720,416,'#e0d6ad');
  const hill=(x,y,u,v,turn)=>{
    p.save();p.translate(x,y);p.rotate(turn);
    for(let j=14;j>=1;j--){
      const pts=[];
      for(let i=0;i<=100;i++){
        const t=Math.PI*i/50,r=(.89+.07*Math.cos(4*t+j/16)+.05*Math.sin(7*t+j/9)+.04*Math.sin(13*t))*j/14;
        pts.push([r*u*Math.cos(t),r*v*Math.sin(t)]);
      }
      stroke(p,pts,'#7f57384d',j%4===0?1.6:.65);
      p.fillStyle='#7945280b';p.fill();
    }
    p.restore();
  };
  hill(-16,38,165,170,.2);hill(576,32,256,112,-.15);hill(706,202,112,166,.26);
  hill(463,319,108,156,-.4);hill(621,447,295,104,.4);
  for(let j=0;j<5;j++){
    p.save();p.translate(100+rand()*51,199+35*j);p.rotate(.42);
    for(let k=0;k<12;k++)rect(p,rand()*116-80,rand()*68-47,20+rand()*16,rand()*15+8,['#90844437','#9659331e','#f4e6ae85'][k%3]);
    p.restore();
  }
  const woods=[[140,78,97,47],[270,338,86,47],[34,216,43,116],[544,180,46,77],[365,268,41,96],[387,44,76,55],[622,380,148,42]];
  for(const [x,y,w,h] of woods)for(let i=0;i<w*4;i++){
    const u=rand()*2-1,v=rand()*2-1;if(u*u+v*v>1)continue;
    const a=x+w*u,b=y+h*v;
    dot(p,a,b,rand()*6+3,'#3b5d3930');
    if(i%3===0)stroke(p,[[a-3,b+3],[a,b-3],[a+3,b+3]],'#37543f9c',1.2);
  }
  for(let k=0;k<14;k++){
    const [x,y]=towns[k%towns.length],a=rand()*710,b=rand()*410;
    const path=[[x,y],[(x+a)/2+rand()*75-38,(y+b)/2+rand()*70-35],[a,b]];
    stroke(p,path,'#946c497a',1.5,[6,3]);
  }
  const river=[[-12,123],[53,121],[94,146],[199,134],[233,109],[288,127],[326,139],[355,176],[340,219],[369,263],[356,314],[396,356],[386,417]];
  stroke(p,river,'#536e6f',12);stroke(p,river,'#86a6a1',10);
  stroke(p,river,'#c7d1c15c',2,[12,7]);
  const railway=[[298,-12],[321,63],[347,102],[396,121],[441,122],[464,160],[470,200],[509,212],[540,202],[556,174]];
  stroke(p,railway,'#4a4035',6,[1,4]);stroke(p,railway,'#4a4035',1.2);
  for(const [x,y] of towns){
    for(let i=0;i<21;i++){
      const u=x+rand()*62-31,v=y+rand()*43-21;
      rect(p,u,v,rand()*9+3,rand()*5+4,i%5===0?'#8f4632':'#6f6146');
    }
  }
  p.save();p.translate(215,322);p.rotate(.36);
  p.beginPath();p.ellipse(0,0,22,41,0,0,Math.PI*2);p.strokeStyle='#64472d';p.lineWidth=5;p.stroke();
  p.strokeStyle='#e8dbae';p.lineWidth=2;p.stroke();p.restore();
  p.strokeStyle='#47392c';p.lineWidth=5;p.strokeRect(535,271,66,60);p.strokeRect(557,290,21,21);
  for(const x of [535,601])for(const y of [271,331])dot(p,x,y,6,'#493829');
  for(const road of outgoing){stroke(p,road,'#6c5944',7);stroke(p,road,'#f4e1ba',5)}
  for(let i=0;i<720;i+=45)rect(p,i,0,1,416,'#7756302b');
  for(let i=5;i<416;i+=45)rect(p,0,i,720,1,'#7756302b');
  for(let j=0;j<19000;j++){
    const x=rand()*720,y=rand()*416;
    rect(p,x,y,rand()*2+.8,1,j%2?'#452b2314':'#ffffde38');
  }
  for(const x of [239,478]){rect(p,x,0,3,416,'#3b2d1920');rect(p,x+3,0,3,416,'#fff7cb4d')}
  rect(p,0,207,720,2,'#43371b24');
  p.strokeStyle='#59442b';p.lineWidth=1;p.strokeRect(9,9,702,398);
  rect(p,18,18,144,32,'#e1d6b5f2');
  p.fillStyle='#34372a';p.font='bold 14px monospace';
  p.fillText('DISTRICT   /   6',26,39);
  p.fillText('N',680,32);
  stroke(p,[[675,61],[684,39],[693,61],[684,54],[675,61]],'#3b3527',2);
  p.fillStyle='#3b3527';p.fill();
  return sheet;
}
function drawRoute(selected,passed){
  const p=$('#routeArt').getContext('2d');
  districtSurvey??=districtPlate();
  p.setTransform(1,0,0,1,0,0);p.drawImage(districtSurvey,0,0);
  p.scale(2,2);p.lineJoin='round';
  const roads=outgoing.slice(0,6);
  const home=outgoing[6].concat(roads.slice(0,4).flat().reverse());
  const legs=[[],...roads,outgoing[6],outgoing[6].slice().reverse(),home];
  for(const road of legs.slice(0,passed))if(road.length)stroke(p,road,'#1b594f',3);
  const active=legs[selected];
  if(active.length){
    stroke(p,active,'#f9e6be',8);
    stroke(p,active,'#a23422',4,[9,4]);
  }
  for(const [x,y,visits] of towns){
    const chosen=visits.includes(selected);
    if(chosen)dot(p,x,y,46,'#b132201c','#9c3222',2);
  }
}
