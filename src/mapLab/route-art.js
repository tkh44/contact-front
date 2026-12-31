// The district sheet is diagrammatic. Keep these coordinates in sync with
// the seven interactive town positions in atlas.js (720 × 416 drawing units).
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
  const sheet=document.createElement('canvas');
  sheet.width=1440;sheet.height=832;
  const p=sheet.getContext('2d');
  p.scale(2,2);
  p.lineJoin='round';
  let seed=837;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const ground='#103764',ink='#09294e',light='#91ddff',chalk='#d3f4ff';
  const line=(points,color,width=1,dash)=>stroke(p,points,color,width,dash);
  const shape=(path,fill,color,width=1)=>{
    const d=new Path2D(path);
    if(fill){p.fillStyle=fill;p.fill(d)}
    if(color){p.strokeStyle=color;p.lineWidth=width;p.stroke(d)}
  };
  rect(p,0,0,720,416,ground);

  // The high ground around the railway and the mountain pass.
  function contours(x,y,u,v,turn){
    p.save();p.translate(x,y);p.rotate(turn);
    for(let j=14;j>=1;j--){
      const pts=[];
      for(let i=0;i<=100;i++){
        const t=Math.PI*i/50,r=(.89+.07*Math.cos(4*t+j/16)+.05*Math.sin(7*t+j/9)+.04*Math.sin(13*t))*j/14;
        pts.push([r*u*Math.cos(t),r*v*Math.sin(t)]);
      }
      line(pts,j%4===0?'#60ade072':'#5ba3d54d',j%4===0?1:.65);
      p.fillStyle='#4087b90a';p.fill();
    }
    p.restore();
  }
  contours(-16,38,165,170,.2);contours(530,22,237,102,-.25);
  contours(734,192,103,145,.35);contours(458,352,104,148,-.4);
  contours(642,463,280,112,.25);

  // Ploughed fields and orchard rows.
  for(const [x,y,w,h,turn] of [[76,245,116,66,.48],[184,224,61,44,-.39],
      [187,284,87,46,.48],[58,365,94,78,-.2],[272,336,100,70,.32],
      [237,169,62,84,.35],[492,257,53,30,.22],[607,350,132,52,-.31]]){
    p.save();p.translate(x,y);p.rotate(turn);
    for(let i=0;i<3;i++){
      const step=w/3;
      rect(p,i*step-w/2,-h/2,step-3,h,'#588db52a');
      for(let a=2;a<step-3;a+=3.5){
        line([[i*step-w/2+a,-h/2],[i*step-w/2+a,h/2]],'#88d3f147',.7);
      }
    }
    p.restore();
  }
  for(const [x,y,w,h] of [[138,78,95,42],[302,384,69,35],[22,228,38,125],
      [540,186,49,70],[375,262,38,84],[388,43,81,43],[678,338,92,36],[200,191,30,30]]){
    for(let i=0;i<w*1.8;i++){
      const u=rand()*2-1,v=rand()*2-1;
      if(u*u+v*v>1)continue;
      const a=x+w*u,b=y+h*v,r=2+rand()*2.3;
      dot(p,a,b,r+1,'#04244b7a');
      line([[a-r,b+r],[a,b-r],[a+r,b+r]],'#7cd1da88',.86);
      line([[a,b],[a,b+r*1.4]],'#7cd1da88',.75);
    }
  }
  for(const road of [
    [[-8,190],[74,195],[141,195],[180,180],[222,134],[238,106],[214,52],[275,-6]],
    [[-8,324],[51,315],[90,337],[166,362],[205,350],[256,299],[290,267],[367,262],[467,234]],
    [[91,337],[149,387],[144,425]],[[568,301],[638,334],[710,326],[758,362]],
    [[716,50],[647,50],[626,78],[573,54],[513,64],[472,113],[471,174]],
    [[306,123],[282,88],[303,31],[267,21],[222,35],[150,7]]
  ])line(road,'#83c9ec96',1,[4,2]);

  // River banks, current and tributary are separate strokes so that the
  // crossing stays legible when the whole sheet shrinks to phone width.
  const river='M-12 123 Q35 110 85 137 T214 119 Q242 104 282 123 C331 143 372 142 346 211 C333 250 384 245 361 309 C349 343 412 354 382 426';
  shape('M203 -4 Q169 40 207 69 Q231 92 215 122',null,'#66c0eb',3);
  shape(river,null,ink,17);shape(river,null,'#73d6ff',14);
  shape(river,null,'#238fc7',11);shape(river,null,'#4dbfe9',6);
  p.setLineDash([14,8]);shape(river,null,'#b5ebff',.8);p.setLineDash([]);
  const railway=[[298,-12],[321,63],[347,102],[396,121],[441,122],[464,160],[470,200],[509,212],[540,202],[556,174]];
  line(railway,ink,6,[1.8,3.1]);line(railway,'#70afcf',2.6);line(railway,ink,1);

  // Building footprints, racecourse, and the bastions of Fort Veyra.
  for(const [x,y] of towns){
    p.save();p.translate(x,y);p.rotate(rand()-.5);
    for(let i=-4;i<=4;i++)for(let j=-3;j<=3;j++){
      if(rand()<.36)continue;
      rect(p,10*i+rand()*3,9*j,4+rand()*5,3+rand()*3,'#85c0df88');
    }
    p.restore();
  }
  p.save();p.translate(207,338);p.rotate(.43);
  p.beginPath();p.ellipse(0,0,21,38,0,0,Math.PI*2);
  p.strokeStyle='#92d0e7';p.lineWidth=5;p.stroke();
  p.strokeStyle=ground;p.lineWidth=3;p.stroke();p.restore();
  p.strokeStyle=light;p.lineWidth=2;p.strokeRect(530,267,76,67);
  for(const x of [530,606])for(const y of [267,334]){
    rect(p,x-5,y-5,10,10,ink);p.strokeRect(x-5,y-5,10,10);
  }

  // Survey grid, major ticks and registration marks.
  for(let i=0;i<720;i+=15)line([[i,0],[i,416]],i%45?'#80d7fc16':'#80d7fc38',.7);
  for(let j=13;j<416;j+=15)line([[0,j],[720,j]],(j-13)%45?'#80d7fc16':'#80d7fc38',.7);
  for(let i=45;i<720;i+=90)for(let j=58;j<416;j+=90){
    line([[i-3,j],[i+3,j]],'#9fd5fa83',.75);
    line([[i,j-3],[i,j+3]],'#9fd5fa83',.75);
  }
  for(const road of outgoing){
    line(road,ink,6);
    line(road,'#8cdbff',2.4,[6,3]);
  }

  // Small elevations sit beside their pins. Local coordinates are measured
  // from the baseline of each landmark, with the roof painted last.
  function plate(x,y,draw){
    p.save();p.translate(x,y);
    const facade=d=>shape(d,ink,chalk,1.25);
    const detail=d=>shape(d,null,light,1);
    draw(facade,detail);
    p.restore();
  }
  plate(147,326,(wall,hatch)=>{
    wall('M-11 0L-7 -26H7L11 0ZM-9 -26L0 -36L9 -26Z');
    hatch('M-3 0V-7H2V0M-8 -12H8M-8 -10H8M0 -20V-16');
    p.translate(0,-25);p.rotate(.55);
    for(let i=0;i<4;i++){
      wall('M0 0V-25H5V-7H0');
      hatch('M0 -19H5M0 -13H5');
      p.rotate(Math.PI/2);
    }
    dot(p,0,0,2,chalk);
  });
  plate(88,183,(wall,hatch)=>{
    wall('M-18 0V-16H7V0ZM-21 -16L-13 -25H7V-16ZM5 0V-27H16V0ZM3 -27L10 -46L18 -27Z');
    hatch('M10 -46V-53M7 -50H13M10 -22V-16M-12 -11V-5M-6 -11V-5M0 -11V-5M9 0V-8H12V0');
  });
  plate(313,83,(wall,hatch)=>{
    wall('M-35 0L-23 -17H23L35 0V3H-35Z');
    hatch('M-35 0H35M-20 0V-17L-10 0L0 -17L10 0L20 -17V0M-24 3V10H-18V3M18 3V10H24V3');
  });
  plate(466,108,(wall,hatch)=>{
    wall('M-26 0V-15L-12 -23V-15L2 -23V-15L16 -23V0ZM18 0L19 -34H24L26 0Z');
    hatch('M-21 -9H12M-21 -5H12M-11 0V-11M1 0V-11M19 -29H24');
  });
  plate(572,53,(wall,hatch)=>{
    wall('M-25 0V-18H-17V-24H-10V-18H10V-24H17V-18H25V0H8V-7Q0 -22 -8 -7V0Z');
    hatch('M-19 -15V0M19 -15V0M-25 -4H-9M9 -4H25M-9 -15H9');
  });
  plate(595,243,(wall,hatch)=>{
    wall('M-25 0V-14L0 -26L25 -14V0ZM-28 -14L0 -29L28 -14Z');
    hatch('M-23 -14H23M-23 -10H23M-17 -10V0M-10 -10V0M-3 -10V0M3 -10V0M10 -10V0M17 -10V0');
  });
  p.strokeStyle='#87c7ed9e';p.lineWidth=1;p.strokeRect(9,9,702,398);
  for(const x of [9,711])for(const y of [9,407]){
    line([[x-6,y],[x+6,y]],chalk);line([[x,y-6],[x,y+6]],chalk);
  }
  rect(p,20,19,131,25,ink);p.fillStyle=chalk;p.font='bold 13px monospace';
  p.fillText('DISTRICT  /  06',27,36);
  p.fillText('N',675,32);
  shape('M679 37L668 69L679 61L690 69Z',ink,chalk);
  shape('M679 37L668 69L679 61Z',chalk);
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
  for(const road of legs.slice(0,passed))if(road.length)stroke(p,road,'#64edd9',3);
  const active=legs[selected],gold='#ffcf63';
  if(active.length){
    stroke(p,active,'#0b2344',7);
    stroke(p,active,gold,3.5);
  }
  for(const [x,y,visits] of towns){
    if(!visits.includes(selected))continue;
    dot(p,x,y,43,'#ffcf6318',gold,1.3);
    dot(p,x,y,37,'#ffcf630c','#ffcf6380',.9);
    for(let i=0;i<4;i++){
      p.save();p.translate(x,y);p.rotate(i*Math.PI/2);
      stroke(p,[[37,0],[49,0]],gold,1.7);
      p.restore();
    }
  }
}
