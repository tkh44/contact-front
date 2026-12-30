// Civil traffic stays out of the combat roster. Each vehicle follows the
// same marked approach as far as the shelter. At that pocket the driver
// checks the selected road again. A committed leg runs to its next shelter.
export const lines={
  approach:[[323,0],[118,0]],
  J:[[118,0],[0,0],[0,62]],
  R:[[118,0],[118,205],[0,205],[0,62]]
};
export const roadName={J:'Junction',R:'rear road'};
const plates=['Ward 4','Ward 7','District Six'];
const separation=23;
export function convoy(announce){
  const cars=plates.map((name,i)=>({
    name,x:323+separation*i,z:0,heading:Math.PI,stage:'waiting',
    lane:'',path:[],distance:0
  }));
  let entering=null;
  function roll(count){
    for(const [i,c] of cars.entries()){
      if(c.stage!=='waiting'||(count===2?i===2:i!==2))continue;
      c.stage='approach';
      c.path=[lines.approach[1]];
    }
  }
  function tick(lane,clear,onArrival){
    for(const [i,c] of cars.entries()){
      if(c.stage==='waiting'||c.stage==='in')continue;
      if(c.stage==='shelter'){
        if(!clear)continue;
        c.lane=lane;
        c.path=lines[lane].slice(1);
        c.stage='rolling';
        announce(c.name+' takes the '+roadName[lane]+'.');
      }
      const [x,z]=c.path[0];
      // If the split routes converge from opposite sides, only one vehicle
      // may enter the final stretch. Either ambulance can get there first.
      if(c.stage==='rolling'&&Math.hypot(c.x,c.z-62)<separation+1){
        if(entering&&entering!==c)continue;
        entering=c;
      }
      const gap=Math.hypot(x-c.x,z-c.z);
      const distance=Math.min(gap,(i===2?6.8:7.6)/30);
      const yaw=Math.atan2(z-c.z,x-c.x);
      const px=gap===distance?x:c.x+distance*Math.cos(yaw);
      const pz=gap===distance?z:c.z+distance*Math.sin(yaw);
      // Check the bend itself, not just the distance along the centerline.
      if(cars.slice(0,i).some(b=>b.stage!=='in'&&Math.hypot(b.x-px,b.z-pz)<separation-1e-5))continue;
      c.heading=yaw;c.x=px;c.z=pz;c.distance+=distance;
      if(distance===gap){
        c.path.shift();
        if(c.path.length)continue;
        if(c.stage==='approach'){
          c.stage='shelter';
          if(!clear)announce(c.name+' waits under the loading roof. Reopen the lane or switch roads.');
        }else{
          c.stage='in';entering=null;onArrival(c,i);
        }
      }
    }
  }
  return {cars,roll,tick};
}
