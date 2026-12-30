// From the lodge down the parkway and over the town bridge. The shelter
// stands just east of the stone bridge. The stripe is at the town turn.
export const mailPath=[[365,26],[292,14],[155,12],[77,7],[61,6],[27,6],[-28,6],[-190,10],
  [-335,12],[-365,12],[-365,125],[-368,178],[-365,196],[-361,214],[-310,228]];
export const trunkPath=[[-190,10],[-335,12],[-365,12],[-442,10]];
const gap=24;
const stride=(car,target,speed)=>{
  const [x,z]=target,dx=x-car.x,dz=z-car.z,d=Math.hypot(dx,dz);
  const distance=Math.min(speed/30,d);
  const heading=Math.atan2(dz,dx);
  return {x:d===distance?x:car.x+distance*Math.cos(heading),z:d===distance?z:car.z+distance*Math.sin(heading),
    heading,arrived:distance===d};
};
export function vehicles(){
  const cars=['Ward 4','Ward 7','District Six'].map((name,i)=>({
    name,x:365+gap*i,z:26+gap*i*4/115,heading:Math.PI,index:0,stage:'waiting'
  }));
  function roll(bus){
    for(const [i,c] of cars.entries())if(c.stage==='waiting'&&(i===2)===bus)c.stage='road';
  }
  function run(clear,onStripe,onPark){
    for(const [i,c] of cars.entries()){
      if(c.stage==='waiting'||c.stage==='in')continue;
      if(c.stage==='shelter'){
        if(!clear)continue;
        c.stage='crossing';
      }
      const next=stride(c,mailPath[c.index],i===2?6.8:7.6);
      if(cars.slice(0,i).some(b=>b.stage!=='in'&&Math.hypot(b.x-next.x,b.z-next.z)<gap-1e-5))continue;
      Object.assign(c,next);
      if(!next.arrived)continue;
      c.index++;
      if(c.index===4)c.stage='shelter';
      if(c.index===10){c.stage='cut';onStripe(c)}
      if(c.index===mailPath.length){c.stage='in';onPark(c,i)}
    }
  }
  return {cars,roll,run};
}
export function transport(){
  const lorry={name:'Tailboard',x:-190,z:10,heading:Math.PI,index:1,stage:'waiting'};
  function drive(){
    if(lorry.stage!=='road')return;
    const next=stride(lorry,trunkPath[lorry.index],7.2);
    Object.assign(lorry,next);
    if(next.arrived&&++lorry.index===trunkPath.length)lorry.stage='in';
  }
  return {lorry,drive};
}
