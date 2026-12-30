// The fare box, the aisle and the road are printed at twice display scale.
// All coordinates are on a 720 by 240 drawing board.
function printFare(canvas,plate){
  const c=canvas.getContext('2d');
  let rng=1927;
  const rand=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296);
  const ink='#192f2b',green='#355242',blue='#69817a',mist='#99a795',oak='#947349',dust='#c3aa74',
    cream='#f4dfad',paper='#fff0c6',orange='#c46136',red='#963a23',coal='#192625';
  const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const dot=(x,y,w,h,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill()};
  const path=(pts,color,w)=>{
    c.beginPath();for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    if(w){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  };
  const rule=(x,y,a,b,color,w=1)=>path([x,y,a,b],color,w);
  const rect=(x,y,w,h,r,color)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()};
  const print=(x,y,txt,color,size)=>{
    c.font='bold '+size+'px monospace';c.fillStyle=color;c.fillText(txt,x,y);
  };
  const fig=(x,y,k,fn)=>{c.save();c.translate(x,y);c.scale(k,k);fn();c.restore()};
  function poplar(x,y,h,leaf){
    rule(x,y,x+1,y-h*.79,ink,h*.036);
    for(let j=0;j<58;j++){
      const f=.04+rand()*.82,r=(.018+.042*rand())*h;
      const u=x+(rand()-.52)*h*(.035+.12*Math.sin(Math.PI*f));
      dot(u,y-h+f*h,r*.68,r*1.36,u<x-.025*h&&rand()<.7?blue:leaf);
    }
    rule(x,y-h*.28,x-.8,y-h*.9,ink,.6);
  }
  function skyline(){
    box(0,0,720,240,cream);
    dot(508,51,27,27,paper);
    for(let i=0;i<50;i++){
      const x=rand()*750-60,y=rand()*88;
      box(x,y,10+rand()*68,rand()*1.8,paper);
    }
    for(let j=0;j<3;j++){
      const points=[-4,153];
      for(let x=-2;x<733;x+=8)points.push(x,72+j*20+14*Math.sin(x/91+j*2)+10*Math.sin(x/43+j)+rand()*4);
      path(points.concat([735,165]),[mist,blue,green][j]);
    }
    box(0,132,720,120,dust);
    for(let i=0;i<1100;i++){
      const x=rand()*720,y=134+rand()*107;
      box(x,y,rand()*13,.3+rand(),rand()<.35?cream:oak);
    }
    for(let i=0;i<16;i++)poplar(rand()*720,138,10+rand()*38,green);
    for(let i=0;i<4;i++){
      const x=380+i*16,y=36-Math.sin(i*2)*7;
      path([x-5,y-2,x,y,x+4,y-3],green,.9);
    }
  }
  function bus(){
    dot(167,104,180,8,oak);dot(144,103,156,5,ink);
    for(const x of [54,246]){
      dot(x,86,22,22,coal);
    }
    rect(5,3,291,85,16,ink);rect(7,5,287,80,14,cream);
    box(7,37,287,45,cream);box(6,54,290,29,green);
    rule(4,15,297,15,oak,3);rule(4,13,297,13,paper,2);
    for(let i=0;i<10;i++){
      const x=13+i*24;
      rect(x,20,21,27,2,ink);box(x+2,22,17,22,i%4===1?blue:green);
      box(x+1,21,18,5,coal);
      path([x+3,43,x+14,27,x+20,27,x+10,43],blue);
      rule(x,29,x+22,29,ink,1);
      if(i%3===0)rule(x+2,21,x+2,44,paper,1);
    }
    rect(254,18,35,60,3,ink);box(257,21,28,23,blue);
    path([257,42,278,21,285,21,265,43],mist);
    box(257,47,28,29,green);rule(271,18,271,79,ink,3);
    rule(7,51,251,51,red,2);rule(7,57,251,57,orange,1);
    box(8,75,244,5,ink);box(8,79,280,5,green);
    for(const x of [54,246]){
      c.beginPath();c.arc(x,86,23,Math.PI,2*Math.PI);
      c.lineWidth=5;c.strokeStyle=coal;c.stroke();
      c.beginPath();c.arc(x,86,21,Math.PI,2*Math.PI);c.fillStyle=coal;c.fill();
      dot(x,86,12,12,oak);dot(x,86,10,10,ink);
      dot(x,86,5,5,mist);dot(x,86,3,3,blue);
      for(let i=0;i<8;i++)dot(x+7*Math.cos(i*.785),86+7*Math.sin(i*.785),1,1,cream);
      if(x===246)rule(265,82,295,82,ink,3);
    }
    rect(89,59,120,15,1,ink);
    print(103,70,'6   ORCHARD VALE',cream,10);
    box(7,65,5,5,red);box(289,64,5,8,paper);
    box(0,81,24,5,coal);box(272,81,29,6,coal);
    box(121,3,66,4,oak);rule(287,23,302,25,coal,2);box(299,24,4,8,coal);
    for(let i=0;i<5;i++)rule(18,61+i*3,29,61+i*3,ink,1.5);
  }
  function house(){
    box(-5,44,154,146,dust);box(148,44,51,146,oak);
    path([-5,46,-5,1,134,1,158,46],red);
    path([132,1,181,1,209,46,157,46],ink);
    for(let i=0;i<8;i++)rule(-2,i*6,129+i*3,i*6,oak,1.5);
    box(-1,44,206,7,ink);box(106,-2,13,20,green);
    for(let i=0;i<3;i++){
      const x=9+47*i;
      box(x,62,34,40,cream);box(x+3,65,28,34,ink);
      box(x+4,68,23,25,blue);rule(x+16,62,x+16,97,ink,3);rule(x,78,x+32,78,ink,3);
      box(x-3,98,40,5,green);
      box(x,124,35,63,ink);box(x+5,129,25,55,green);
      box(x+7,132,21,18,blue);box(x+8,132,3,17,cream);
    }
    box(6,108,133,13,ink);print(31,118,'POST  OFFICE',paper,10);
    for(let x=155;x<200;x+=23)box(x,66,13,34,coal);
    box(-1,183,202,10,green);
    path([-3,46,152,60,152,47],oak);
  }
  c.save();c.scale(2,2);
  skyline();
  if(plate==='gate'){
    house();
    for(let j=0;j<5;j++)poplar(191+j*25,160,97+rand()*78,green);
    for(let i=0;i<3;i++){
      const x=310+i*130;box(x,65+i*11,3,98-i*11,ink);box(x-8,69+i*11,20,2,ink);
      rule(x-130,54+i*11,x,65+i*11,ink);
    }
    box(176,143,550,15,green);
    for(let i=0;i<3;i++)poplar(639+i*39,176,164+rand()*40,ink);
    fig(189,77,1.2,bus);
    for(const x of [-6,582]){
      for(let j=0;j<18;j++)box(x+9*j,163,8,52,red);
      for(const y of [170,202])box(x,y,165,5,orange);
      rule(x,205,x+162,173,orange,5);
    }
    for(const x of [148,575]){
      box(x,143,23,78,ink);box(x,143,11,78,red);
      box(x-3,140,29,6,orange);box(x-4,138,30,2,ink);
    }
    path([0,214,162,219,204,240,0,240],ink);
    path([720,212,582,220,621,240,720,240],ink);
  }else if(plate==='road'){
    path([0,231,250,174,436,149,495,135,516,135,452,161,358,181,220,240,0,240],cream);
    for(let i=11;i>=0;i--){
      const t=i/11;
      poplar(288-201*t,151+t*t*73,48+t*157,green);
      poplar(525+178*t,153+t*t*80,50+t*172,ink);
    }
    fig(314,112,.46,bus);
    for(let x=421;x<=730;x+=29){
      const y=177+(x-421)*.153;
      box(x,y,5,27,ink);rule(x,y+6,x+33,y+11,green,3);
      rule(x,y+16,x+33,y+21,green,3);
    }
    box(245,128,3,59,ink);box(216,128,62,13,red);print(221,137,'RACECOURSE',paper,8);
  }else{
    // Look forward down the aisle. The same road now belongs to the driver.
    path([0,0,720,0,451,64,269,64],oak);
    path([0,240,281,131,439,131,720,240],green);
    path([298,240,348,139,372,139,422,240],dust);
    box(264,60,192,78,ink);box(272,70,176,54,cream);
    path([272,98,308,87,357,106,423,81,448,89,448,124,272,124],mist);
    path([272,110,310,101,397,115,448,105,448,124,272,124],green);
    path([322,124,357,110,376,110,392,124],cream);
    box(358,70,4,54,ink);box(325,66,72,15,coal);box(328,69,66,9,blue);
    for(const flip of [false,true]){
      c.save();if(flip){c.translate(720,0);c.scale(-1,1)}
      path([0,128,269,113,269,164,0,240],ink);
      for(const x of [36,142,204,244]){
        rule(x,x*.24,x,146,green,8);
        const y=12+x*.21;
        rule(x,y-12,x,y+18,ink,1.7);
        dot(x,y+20,6,7,ink);dot(x,y+20,4,5,cream);
      }
      for(let i=0;i<6;i++){
        const k=1.48**i,x=339-k*18,y=104+k*12,w=62*k,h=32*k;
        rect(x-w,y,w,h,6,coal);rect(x-w+4,y+4,w-9,h-10,4,red);
        rule(x-w+7,y+8,x-8,y+8,orange,3);
        rule(x-11,y+6,x-11,y+h-5,oak,2);
      }
      rule(36,0,273,67,ink,6);rule(107,0,292,65,cream,2);
      rule(221,0,317,60,ink,2);rule(267,0,330,61,cream,3);
      c.restore();
    }
    rule(681,-1,540,86,red,2);
    dot(541,87,9,9,red);dot(541,87,5,5,cream);
  }
  // The irregular edges and dark flecks are part of the printed paper.
  c.globalAlpha=.15;
  for(let i=0;i<16500;i++)box(rand()*720,rand()*240,rand()*1.8,.45+rand(),i%2?coal:paper);
  c.restore();
}
