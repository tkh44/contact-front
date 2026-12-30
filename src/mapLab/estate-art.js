// Overhead survey. Static pigment, trees, breaches and craters are baked once.
// Roofs, smoke, live shells, route previews and the formations draw over it.
function courtGround({c,tree,rand}){
  rect(c,-720,-720,1440,1440,'#463e36');
  for(let i=0;i<12000;i++){
    const x=rand()*1440-720,z=rand()*1440-720;
    if(Math.max(Math.abs(x),Math.abs(z))<612)continue;
    stroke(c,[[x,z],[x-18,z+23]],rand()>.5?'#bca47822':'#281d1b57',1+rand()*4);
  }
  rect(c,-686,-686,1372,1372,'#241f1cee');
  rect(c,-670,-670,1340,1340,'#746247');
  rect(c,-631,-631,1262,1262,'#b7b584');
  rect(c,-625,-625,1250,407,'#ac967a');
  rect(c,21,-621,598,548,'#a29b79');
  rect(c,-616,-105,529,717,'#b39f75');
  rect(c,22,62,596,538,'#959d64');
  // Large worn zones and stone paving.
  for(let i=0;i<1700;i++){
    const x=rand()*1200-600,z=rand()*1200-600;
    dot(c,x,z,rand()*47,rand()>.44?'#5546380b':'#f4dcac16');
  }
  for(let i=-620;i<615;i+=17)for(let j=-620;j<-221;j+=14){
    if(i>60&&i<570&&j>-381)continue;
    rect(c,i,j,16,13,rand()>.25?'#ebd4ab58':'#765f4528');
  }
  // The artillery park and the tiled horse court.
  for(let i=0;i<10;i++)for(let j=0;j<3;j++){
    const x=98+i*27,z=-574+j*19;
    rect(c,x,z,17,9,'#524536');rect(c,x-2,z-3,17,9,'#897054');
    stroke(c,[[x-1,z],[x+15,z]],'#cfa771',2);
  }
  for(const radius of [126,113,71,58,19])dot(c,-412,-409,radius,'#eedabc18','#6f5942ad',5);
  for(const z of [-562,-260])for(let x=-287;x<=181;x+=35){
    dot(c,x+4,z+6,9,'#554835');dot(c,x,z,8,'#e3d1a8','#867558',3)
  }
  // Lime garden. Two parterres flank a fountain walk.
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const x=90+i*99,z=126+j*122;
    rect(c,x,z,91,113,'#637941');
    for(let k=0;k<90;k+=11){
      tree(x+k,z,7);tree(x+k,z+110,6)
    }
    stroke(c,[[x+4,z+8],[x+84,z+104]],'#d9bd8d',6);
    stroke(c,[[x+84,z+8],[x+4,z+104]],'#d9bd8d',6);
    dot(c,x+44,z+54,17,'#4e693d','#dbcda4',4);
  }
  for(let z=-176;z<470;z+=27)for(const x of [363,449])tree(x+rand()*3,z,8+rand()*4);
  // The stable pens are open at the south ends. Fences are cover markings.
  for(const x of [-590,-288])for(const z of [224,340,479]){
    stroke(c,[[x,z+94],[x,z],[x+54,z],[x+54,z+94]],'#67553e',4);
    for(let k=0;k<=90;k+=15)for(const dx of [0,54])rect(c,x+dx-2,z+k,6,6,'#e0ca99');
  }
  for(let z=-347;z<=370;z+=29)tree(-596,z,8+rand()*8);
  for(let i=0;i<60;i++)tree(-602+rand()*110,557+rand()*50,5+rand()*8);
}
function curtain({c,tree,wall,tower,scatter,crater,rand}){
  // Bombed stretches end at debris in the dry ditch.
  const gaps=[-372,163,-116,344];
  for(let side=0;side<4;side++){
    c.save();c.rotate(side*Math.PI/2);
    const gap=gaps[side];
    wall(-586,-643,gap-42,-643,41);wall(gap+42,-643,586,-643,41);
    for(const x of [-582,-235,0,235])if(Math.abs(x-gap)>70)tower(x,-641,x===-582?43:31);
    wall(-645,-567,-568,-645,42);tower(-592,-589,43);
    scatter(gap,-645,69,620);crater(gap-9,-653,36);scatter(gap,-623,53,235);
    for(let j=0;j<7;j++){
      const x=rand()*1180-590;
      scatter(x,-615,23,34);
      if(j<2)crater(x,-590,16+rand()*17);
    }
    c.restore();
  }
  // The keep dropped into its vaulted cellars.
  rect(c,-200,-200,400,400,'#41382f');
  for(let r=185;r>65;r-=53){
    for(const i of [-1,1]){
      wall(-r,i*r,r,i*r,25);wall(i*r,-r,i*r,r,25);
      for(const j of [-1,1])tower(i*(r-9),j*(r-9),r===185?35:22);
    }
  }
  scatter(0,0,158,2480);
  for(const [x,z,r] of [[-123,92,31],[125,-86,49],[-57,-96,39],[25,37,51],
    [-291,-290,18],[72,-448,21],[550,-499,17],[179,-239,24],[200,147,28],
    [287,345,17],[-548,248,21],[-347,-5,23],[-222,523,15],[-471,-297,12]]){
    scatter(x,z,r*1.9,100);crater(x,z,r)
  }
  for(const i of [-1,1]){
    stroke(c,[[0,i*617],[0,i*203]],'#2a2b1fa8',3,[13,8]);
    stroke(c,[[i*617,0],[i*203,0]],'#2a2b1fa8',3,[13,8]);
  }
  // Four field landmarks. They sit off the vehicle centerline.
  rect(c,-380,-450,32,29,'#64513f');rect(c,-384,-456,32,29,'#eddaab');
  dot(c,-369,-444,8,'#596342','#2f3728',3);stroke(c,[[-370,-444],[-378,-454]],'#343e38',8);
  for(const z of [342,376,411,450]){
    rect(c,-513,z,33,11,'#6b5e45');rect(c,-511,z+2,29,7,'#88a295');
  }
  dot(c,473,252,28,'#7f9d90','#e6d6ad',7);dot(c,473,252,10,'#efe4bd','#5a6244',3);
  for(let x=315;x<475;x+=33){
    rect(c,x,-563,18,27,'#564b3c');rect(c,x-2,-567,18,27,'#847053');
    stroke(c,[[x+4,-564],[x-26,-564]],'#4e4237',6);
  }
}
