// This is a trial roster. Do not expand the shipping 14-slot service record.
export const sizes=[14,18,24];

export function roster(id,base,split,size){
  const blue=base.slice(0,split),red=base.slice(split);
  const add=(force,i,units)=>{
    force[i]=force[i].slice();
    force[i][1]+=' '+units;
  };
  if(size){
    if(!sizes.includes(size)||!['veyra','plain'].includes(id))throw Error('Unknown force size');
    if(id==='veyra'){
      add(red,2,'scout');
      if(size>=18){
        blue.push(['Reserve','rifle rifle ifv scout',-57,192]);
        red.push(['Relief','rifle rifle ifv support',158,-210]);
      }
      if(size===24){
        blue.push(['Mobile','tank ifv rifle rifle breach scout',-34,111]);
        red.push(['Guard','tank ifv rifle rifle support scout',27,-223]);
      }
    }else{
      add(blue,0,'rifle engineer');
      add(red,0,'rifle support');
      if(size>=18){
        blue.push(['Mobile','tank rifle ifv scout',141,207]);
        red.push(['Relief','ifv rifle rifle support',-150,-221]);
      }
      if(size===24){
        blue.push(['Reserve','rifle rifle tank support scout ifv',-137,259]);
        red.push(['Guard','tank ifv rifle rifle support scout',197,-243]);
      }
    }
  }
  return {rows:[...blue,...red],split:blue.length};
}
