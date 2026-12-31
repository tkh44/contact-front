// Seven views on the way out. The same paper, registration and speckle
// as the plates in the fare box. Each page is printed directly at 2×.
function printValley(plate,t,scene){
  const {c,box,dot,rule,path,rect,print,rand,fig,bus,poplar,ink,cream,paper,orange,red,oak,green,blue,mist,dust,coal}=t;
  function wheel(x,y,r){
    dot(x,y,r+1,r+1,coal);dot(x,y,r*.68,r*.68,ink);dot(x,y,r*.34,r*.34,cream);
  }
  function cable(x,y,a,b,d,color,w){
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+a)/2,(y+b)/2+d,a,b);
    c.lineWidth=w;c.strokeStyle=color;c.stroke();
  }
  function telegraph(x,y,h){
    box(x-2,y-h,6,h,ink);
    for(const dy of [4,14]){
      box(x-13,y-h+dy,27,4,ink);
      for(const dx of [-11,9])box(x+dx,y-h+dy-4,3,5,ink);
    }
  }
  function windowPane(x,y,w,h,lit=false){
    box(x-2,y-3,w+4,h+5,cream);
    box(x,y,w,h,ink);box(x+1,y+2,w-2,h-3,lit?paper:blue);
    box(x+w*.5-1,y,2,h,ink);box(x,y+h*.29,w,2,ink);
    box(x-4,y+h,w+8,3,green);
  }
  function lorry(oil){
    dot(116,95,128,7,green);box(4,73,213,13,ink);
    box(8,47,193,28,green);rect(164,13,46,64,4,ink);
    path([194,17,209,17,217,49,196,49],green);
    box(170,19,24,26,blue);path([196,19,207,19,213,44,196,44],mist);
    path([172,43,188,20,192,20,176,43],cream);
    box(208,47,27,33,green);box(230,52,5,22,ink);box(216,76,25,7,ink);
    box(174,50,34,22,green);box(175,53,8,3,cream);
    for(const x of [38,76,197])wheel(x,80,18);
    if(oil){
      rect(6,3,152,63,25,ink);rect(9,4,146,56,26,orange);
      rect(10,5,143,29,15,dust);rect(18,8,128,7,3,cream);
      for(const x of [30,131])box(x,4,6,60,green);
      for(const x of [44,122])box(x,-1,11,6,ink);
      box(54,27,57,22,ink);print(66,43,'FUEL',cream,14);
      rule(196,13,209,1,ink,3);box(209,-1,7,12,blue);
    }else{
      box(5,0,155,70,ink);box(7,2,151,63,cream);box(7,56,151,10,green);
      box(7,6,12,50,dust);box(87,7,33,16,blue);
      dot(60,30,22,22,green);box(44,25,32,10,paper);box(55,14,10,32,paper);
      for(const x of [8,153])box(x,2,4,62,green);
    }
  }
  function cottage(x,y,scale){
    fig(x,y,scale,()=>{
      box(0,0,86,48,cream);box(59,0,27,48,oak);
      path([-8,3,18,-24,69,-24,92,3],red);path([44,3,69,-24,92,3],green);
      for(const x of [8,25])box(x,12,9,13,ink);
      box(42,14,11,34,green);box(15,-25,6,17,ink);
    });
  }
  if(plate==='tankers'){
    for(let i=0;i<15;i++)cottage(10+i*44,109+rand()*11,.49);
    box(89,47,38,82,cream);box(115,47,12,82,oak);
    path([83,47,107,0,133,47],ink);box(86,47,44,4,green);
    dot(106,67,14,14,paper);dot(106,67,13,13,ink);dot(106,67,11,11,cream);
    rule(106,67,101,63,ink,2);rule(106,67,110,58,ink,1.7);
    for(const x of [94,105])box(x,93,6,20,green);
    for(const x of [41,62,154,550,578,670])poplar(x,137,92+rand()*23,ink);
    path([-6,170,720,123,720,163,-6,224],green);path([-4,171,724,125,724,151,-4,217],cream);
    for(let i=0;i<79;i++){
      const x=rand()*717;
      box(x,165-x*.068+rand()*38,rand()*25,1.4,i%2?dust:oak);
    }
    fig(454,100,.46,()=>lorry(true));fig(568,92,.49,()=>lorry(true));
    c.save();c.translate(170,71);c.rotate(.089);c.scale(1.3,1.3);lorry(true);c.restore();
    path([-2,205,151,194,336,204,441,178,635,181,720,177,720,241,-2,241],ink);
    for(let i=0;i<280;i++){
      const x=rand()*732,y=193-x*.032;
      rule(x,y+19,x+rand()*16,y+rand()*27-11,i%2?ink:green,2);
    }
    for(const x of [31,566,673])box(x,169-x*.032,8,59,ink);
    rule(0,186,724,158,green,4);rule(0,202,724,172,green,4);
  }
  if(plate==='race'){
    box(0,139,720,103,green);
    path([0,171,720,136,720,205,0,239],dust);
    for(let i=0;i<320;i++){
      const x=rand()*720,y=177+rand()*47-x*.046;box(x,y,rand()*19,1.2,i%2?oak:cream);
    }
    path([432,118,457,78,686,78,695,121],ink);
    for(let y=81;y<121;y+=6)box(460-(y-81)*.48,y,205+(y-81)*.5,1.5,cream);
    for(let x=454;x<692;x+=38)box(x,52,3,69,ink);
    box(439,48,263,7,red);box(437,55,267,4,ink);
    box(527,61,82,14,ink);print(533,72,'OWNERS’ CUP',paper,10);
    for(const x of [464,576,673]){
      box(x,19,2,29,ink);path([x,19,x+28,24,x,30],red);
    }
    for(let i=0;i<9;i++)poplar(i*33,133,44+rand()*51,green);
    fig(242,98,.39,bus);
    for(let x=-40;x<749;x+=71){
      const y=112-x*.024;
      box(x,y,9,57,ink);box(x+1,y-1,6,56,cream);
      box(x+2,y,5,10,red);
      for(const m of [11,31]){
        rule(x,y+m+2,x+72,y+m+1,ink,7);rule(x,y+m,x+72,y+m-2,paper,5);
      }
    }
    box(63,45,7,169,ink);box(12,43,130,34,ink);box(15,46,124,28,red);print(23,66,'DISTRICT 6',cream,18);
    // A drop-frame bicycle left in the rye.
    fig(204,139,1.02,()=>{
      for(const x of [0,121]){
        for(let i=0;i<20;i++)rule(x,47,x+34*Math.cos(i*.314),47+34*Math.sin(i*.314),ink,.8);
        c.beginPath();c.arc(x,47,35,0,7);c.lineWidth=5;c.strokeStyle=ink;c.stroke();
        dot(x,47,4,4,cream);
      }
      path([0,47,41,-4,62,49,0,47],ink,5);
      path([41,-4,105,-4,62,49,41,-4],ink,5);
      rule(121,47,99,-28,ink,5);rule(99,-28,119,-34,ink,5);rule(119,-34,122,-24,ink,5);
      rule(41,-4,37,-16,ink,5);rect(21,-20,34,7,3,ink);box(24,-13,14,15,paper);
      dot(62,49,9,9,ink);rule(62,49,72,60,green,3);
    });
    path([0,229,171,206,352,217,523,196,720,200,720,242,0,242],ink);
    for(let i=0;i<140;i++){
      const x=rand()*720;rule(x,235,x-9,204+rand()*35-x*.044,i%3?ink:green,3);
    }
  }
  if(plate==='flats'){
    for(let j=0;j<21;j++){
      const x=220+j*24,y=69+rand()*45;
      box(x,y,23,145-y,oak);box(x,y,17,145-y,j%2?cream:dust);
      box(x,y-5,24,6,red);
      for(let k=y+4;k<130;k+=10)for(let m=0;m<2;m++)box(x+3+7*m,k,4,7,green);
    }
    for(let i=0;i<3;i++)poplar(424+i*98,143,65,green);
    box(0,138,720,102,blue);
    for(let i=0;i<385;i++){
      const x=rand()*720,y=141+rand()*97;
      box(x,y,rand()*51,1+rand()*2,i%3===0?mist:i%3===1?cream:green);
    }
    const steel=scene[3]==='S';
    for(let x=214;x<720;x+=86){
      box(x,165,21,35,ink);box(x,167,13,32,oak);
      path([x,167,x+43,steel?118:145,x+86,167],ink,6);
      if(steel)rule(x+43,119,x+129,119,ink,3);
      rule(x+43,134,x+43,166,ink,3);
    }
    box(204,164,520,8,ink);box(204,164,520,1,cream);
    box(0,0,188,243,ink);box(187,33,88,204,red);
    box(14,40,158,183,blue);
    for(let j=0;j<2;j++){
      const x=200+34*j;
      windowPane(x,52,23,43);windowPane(x,121,23,49,j===0);
    }
    box(0,0,275,38,green);box(0,3,270,28,dust);
    print(20,24,'S I V E R S K',ink,21);box(277,46,149,29,ink);
    rule(271,47,428,47,green,4);print(288,66,'EXCHANGE',cream,18);
    path([60,71,92,71,100,108,157,184,84,195,16,179,55,110],paper);
    path([74,82,76,110,31,182,73,174],cream);rule(55,112,98,112,red,3);
    box(111,41,5,180,ink);box(12,199,165,4,ink);
    telegraph(634,213,184);
    for(let i=0;i<3;i++){
      cable(274,i*7+15,623,29+i*7,63,ink,1.5);
      cable(623,29+i*7,720,21+i*7,8,ink,1.5);
    }
    path([158,185,393,208,468,238,720,212,720,245,157,245],ink);
  }
  if(plate==='incline'){
    box(0,0,720,240,blue);dot(129,53,37,37,cream);
    for(let i=0;i<59;i++)box(rand()*720,rand()*70,rand()*93,1,mist);
    for(let j=0;j<3;j++){
      const ridge=[0,240];
      for(let x=0;x<=720;x+=5)ridge.push(x,75+26*j+Math.sin(x/84+.5*j)*33+Math.sin(x/26+j)*8+rand()*6);
      path(ridge.concat([720,240]),[mist,green,ink][j]);
    }
    for(let i=0;i<17;i++)cottage(16+i*35,156+rand()*21,.4);
    path([0,221,168,190,277,161,398,125,700,50,720,52,720,240,0,240],coal);
    for(let i=0;i<82;i++){
      const x=rand()*728;box(x,227-x*.223+rand()*28,rand()*33,rand()*5,green);
    }
    for(let x=-2;x<641;x+=18){
      const y=203-x*.28;
      rule(x,y,x,y+53,ink,5);rule(x,y+50,x+18,y-3,ink,2);
      box(x-2,y,10,3,oak);
    }
    rule(-10,205,644,22,cream,5);rule(-10,210,644,27,red,4);
    rule(0,190,644,9,ink,3);
    box(571,16,150,88,green);box(580,22,120,77,ink);
    box(574,9,147,11,ink);box(593,52,133,34,dust);
    for(let j=0;j<8;j++)box(596+16*j,55,13,25,j%3===0?cream:blue);
    // Switchback landing and the two signal bells.
    for(let x=451;x<558;x+=11)box(x,112-(x-451)*.28,12,5,oak);
    box(543,49,9,87,ink);rule(519,40,565,40,ink,4);rule(543,42,543,79,ink,5);
    for(const x of [527,555]){
      dot(x,55,9,9,cream);box(x-9,54,18,10,dust);box(x-12,63,24,3,cream);
      dot(x,68,2,2,ink);
    }
    c.save();c.translate(219,70);c.rotate(-.27);
    for(const x of [22,61,144])wheel(x,67,8);
    path([0,0,161,0,172,64,7,64],red);
    box(4,4,155,35,cream);box(6,40,159,15,orange);
    for(let i=0;i<6;i++){
      const x=10+25*i;
      box(x,8,21,27,blue);dot(x+10,22,5,6,ink);dot(x+11,34,9,5,ink);
    }
    rect(-5,-5,170,8,4,ink);print(58,52,'BELL YARD',paper,10);c.restore();
    for(const x of [30,71,672,700])poplar(x,238,100+rand()*76,coal);
    for(let i=0;i<2;i++)cable(0,38+i*10,580,-51+i*10,78,ink,1.6);
    telegraph(93,225,183);
    box(117,189,116,34,oak);box(114,186,114,36,ink);
    print(125,210,'2:05 PM',cream,19);
  }
  if(plate==='keep'){
    // The keep collapsed into its cellars. Cut daylight through the few
    // remaining walls and leave the open arcade on the right edge.
    for(let j=0;j<90;j++){
      const a=j/90;
      dot(428-103*a+rand()*28,93-77*a,7+rand()*17,9+rand()*9,a>.72?dust:oak);
    }
    const fort=(x,y,w,h,wall,side)=>{
      box(x,y,w,h,wall);box(x+w*.7,y,w*.3,h,side);
      for(let i=0;i<5;i++)box(x+w*i*.2,y-8,w*.135,9,i<4?wall:side);
      box(x,y+6,w,3,ink);
      for(let i=0;i<12;i++){
        const a=x+rand()*(w-10),b=y+rand()*h;
        box(a,b,9,2,i%2?'#41291e52':'#ffdfb553');
      }
      for(let i=0;i<3;i++)box(x+10+i*w*.2,y+19,3,15,ink);
    };
    fort(103,54,104,94,dust,green);
    fort(313,61,109,80,red,ink);
    fort(199,77,99,62,oak,green);
    fort(408,90,127,71,oak,green);
    path([289,86,299,75,304,46,314,42,325,15,351,24,342,29,345,52,351,53,361,80],ink);
    for(let x=489;x<719;x+=54){
      c.beginPath();c.arc(x+27,121,28,Math.PI,Math.PI*2);
      c.lineWidth=12;c.strokeStyle=ink;c.stroke();
      box(x-5,121,12,59,ink);box(x-8,118,18,6,dust);
    }
    path([0,137,173,153,323,134,468,115,523,141,723,158,720,240,0,240],green);
    path([720,122,578,138,331,240,594,240,602,164,720,136],cream);
    for(let i=0;i<155;i++){
      const x=rand()*495,y=139+rand()*91;
      box(x,y,rand()*24,rand()*9,i%3?oak:dust);
    }
    // Bronze hoof with two anchor bolts. The shadow stops at the break.
    path([36,134,211,104,388,130,239,178,37,156],cream);
    path([36,134,239,161,239,240,36,240],oak);
    path([239,161,388,130,377,180,415,212,411,240,239,240],ink);
    path([64,160,212,182,212,239,63,228],green);
    print(87,205,'V E Y R A',cream,17);
    path([151,117,233,110,326,134,244,148],oak);
    path([144,115,159,91,202,86,215,65,267,62,258,81,262,113,238,127,154,126],ink);
    path([153,113,169,96,210,91,221,72,244,71,233,94,194,104,189,117],green);
    path([217,66,229,45,243,59,253,42,269,66,254,72,239,65,227,77],ink);
    rule(159,120,226,123,blue,4);
    for(const x of [142,242]){dot(x,133,8,4,ink);box(x-3,125,6,8,green);box(x-2,125,4,2,cream)}
    for(let j=0;j<46;j++)box(rand()*263+338,185+rand()*62,21,8+rand()*11,j%2?ink:green);
    path([0,15,46,0,81,0,52,18,71,44,53,64,61,133,0,202],ink);
    path([683,0,715,0,721,203,654,201,672,137,649,128,671,78,659,76],ink);
  }
  if(plate==='lodge'){
    for(let j=0;j<25;j++)poplar((j*83)%724,146,35+(j*47)%91,green);
    const ok=scene[2];
    box(206,67,487,98,dust);box(543,67,146,98,oak);
    path([184,70,251,17,604,17,689,70],ink);path([537,70,608,17,699,70],green);
    box(221,68,435,9,green);
    for(let x=226;x<561;x+=46)for(const y of [82,122])windowPane(x,y,21,28,y===122&&ok);
    box(577,93,55,77,ink);box(586,101,39,64,red);
    box(515,54,64,15,ink);print(522,65,'LAUREL',cream,11);
    box(402,5,14,35,red);box(399,5,20,5,ink);
    if(!ok){
      path([243,13,278,4,344,18,337,51,305,94,276,78],cream);
      path([451,76,467,94,441,127,513,165,453,177,400,111,417,76],ink);
      for(let i=0;i<18;i++)box(300+rand()*110,59+rand()*60,17,7,coal);
    }
    path([0,189,723,144,724,241,0,241],green);
    path([0,205,720,156,720,188,0,240],cream);
    fig(466,124,.56,()=>lorry(false));fig(330,133,.49,()=>lorry(false));
    fig(11,113,.98,bus);
    for(const x of [10,185,642,701])poplar(x,165,131+rand()*37,ink);
    box(305,22,5,177,ink);path([310,25,340,19,372,24,379,52,348,50,310,57],red);
    box(325,29,27,7,cream);box(333,24,7,21,cream);
    for(let x=370;x<=722;x+=45){
      const y=208-(x-370)*.067;
      box(x,y,7,48,coal);rule(x,y+3,x+46,y,ink,5);
    }
  }
  if(plate==='arch'){
    for(const x of [74,153,515,593])poplar(x,142,rand()*90+43,green);
    path([-4,166,720,135,720,240,0,240],green);
    path([0,174,720,145,720,207,0,235],dust);
    for(let i=0;i<75;i++){
      const x=rand()*720,y=178+rand()*42-x*.045;
      box(x,y,rand()*19,1.5,y<200?cream:oak);
    }
    fig(27,112,.64,bus);
    fig(282,108,.84,()=>lorry(false));fig(492,103,.82,()=>lorry(false));
    // Cut the mountains out with the contour of the arch.
    c.beginPath();c.moveTo(0,0);c.lineTo(720,0);c.lineTo(720,240);c.lineTo(612,240);
    c.lineTo(612,149);c.bezierCurveTo(553,12,187,-43,112,149);
    c.lineTo(112,240);c.lineTo(0,240);c.closePath();c.fillStyle=ink;c.fill();
    c.beginPath();c.moveTo(607,155);c.bezierCurveTo(552,24,198,-40,116,147);
    c.lineWidth=8;c.strokeStyle=green;c.stroke();
    for(let x=4;x<90;x+=26)for(let y=8;y<240;y+=18){
      box(x,y,24,16,rand()>.55?coal:green);box(697-x,y,20,16,rand()>.66?coal:green);
    }
    for(const x of [97,592]){box(x,150,31,10,coal);box(x-9,142,50,8,oak)}
    path([314,0,385,0,370,51,327,51],green);
    rule(205,234,616,187,cream,9);rule(205,234,616,187,red,4);
    box(184,166,9,74,ink);box(160,162,61,20,red);print(168,176,'MAIL',cream,14);
  }
}
