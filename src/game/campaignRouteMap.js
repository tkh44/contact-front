import { missionDefs } from './campaign.js';
import { campaignObjective } from './campaignBattle.js';

// Schematic of the operation. Coordinates are on the plate, not on a battlefield.
const stops = [
  ['Orchard Vale', 12, 68], ['Broken Axle', 32, 31], ['Siversk', 53, 59],
  ['Laurel Gate', 73, 24], ['Sugarlands', 88, 64]
];
const bearings = [
  'Clear the junction to release the three tankers waiting behind the orchard.',
  'Two deliveries unlock a choice between the bridge and trestle. With one, take the trestle.',
  'The two routes depend on the fuel that reaches Siversk.',
  'Damaged buildings and shell holes stay on the ground for the return journey.',
  'This is the return through Laurel Gate. Keep the road open for the wounded.'
];
function terrain(fuel) {
  const hills = [[60,42,170,80],[409,448,185,122],[805,24,262,108],[1010,300,230,192],[657,487,190,110]];
  const trunks = hills.map(([x,y,w,h]) => Array.from({length:17},(_,i) =>
    `<use href="#op-ridge" transform="translate(${x} ${y}) scale(${w*(1-i*.055)/100} ${h*(1-i*.055)/100})"/>`).join('')).join('');
  return `<svg viewBox="0 0 1000 440" aria-hidden="true" preserveAspectRatio="none">
    <defs>
      <pattern id="op-grid" width="100" height="88" patternUnits="userSpaceOnUse">
        <path d="M100 0H0V88" fill="none" stroke="#d1e6c2" opacity=".16"/>
        <path d="M6 0H0V6M94 0H100V6M0 82V88H6M94 88H100V82" fill="none" stroke="#d1e6c2" opacity=".42"/>
      </pattern>
      <pattern id="op-row" width="12" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(21)">
        <circle cx="4" cy="4" r="2.8" fill="#98a96b" opacity=".27"/>
      </pattern>
      <path id="op-ridge" d="M-91 48Q-74 16-89-18T-43-85Q-8-72 30-88T90-26Q104 14 76 18T51 50Q38 115-32 85T-91 48Z"/>
      <path id="op-river" d="M484-20C446 81 594 96 561 157S469 195 500 271S444 340 464 460"/>
    </defs>
    <rect width="1000" height="440" fill="#23362f"/>
    <g fill="url(#op-row)"><path d="M0 98L175 168 128 276 0 226ZM0 248L114 294 63 440H0ZM129 314L248 363 217 440H80Z"/></g>
    <g fill="#718261" fill-opacity=".055" stroke="#839169" stroke-opacity=".45" stroke-width=".85">${trunks}</g>
    <g stroke="#bca981" fill="none" opacity=".5" stroke-width="2">
      <path d="M44 440L235 73 341 0M63 0L261 119 402 37M310 440L377 311 354 236 407 162 374 0M640 440L689 251 838 141 916 0M414 425L605 314 806 441M570 0L652 127 601 223 806 332 1000 390"/>
      <path d="M-12 264L138 322 335 163 478 292 672 149 768 186 961 441" stroke-width="5" stroke-opacity=".45"/>
    </g>
    <use href="#op-river" fill="none" stroke="#85b9b4" stroke-width="29"/>
    <use href="#op-river" fill="none" stroke="#2c5559" stroke-width="25"/>
    <path fill="none" stroke="#77a8af" stroke-width="3" d="M572 440L559 361 488 327M609 0L589 116 565 146"/>
    <rect width="1000" height="440" fill="url(#op-grid)"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M-8 374L120 299 193 228 243 223 320 136 383 197" class="op-road"/>
      <path d="M383 197L431 255 530 260" class="op-road" opacity="${fuel === 1 ? .2 : 1}"/>
      <path d="M383 197L406 302 465 350 530 260" class="op-road" opacity="${fuel === 2 ? .2 : 1}"/>
      <path d="M530 260L620 203 663 129 730 106Q810 85 787 156T852 221L880 282 970 318 1000 310" class="op-road"/>
    </g>
  </svg>`;
}
export function attachRouteMap(el, campaign, checkpoint) {
  const root = el.querySelector('.campaign-hq');
  root.querySelector('.hq-header').insertAdjacentHTML('beforeend',
    '<button type="button" data-route-map aria-haspopup="dialog">Operation map</button>');
  // Append after the confirmation dialog. Only the existing HQ buttons can
  // launch or replace a battle. Examining a route never writes to the save.
  const map = el.ownerDocument.createElement('dialog');
  map.className = 'op-map';
  map.setAttribute('aria-labelledby','op-title');
  root.append(map);
  const fuel = campaign.fuel;
  const crossing = fuel === 1 ? 'Trestle on foot' : fuel === 2 ? 'Armored crossing' : 'Crossing undecided';
  map.innerHTML = `<header><h2 id="op-title">The Relief Column</h2>
    <button type="button" data-dismiss>Close</button></header>
    <section class="op-plate" aria-label="Campaign missions">
      ${terrain(fuel)}
      ${stops.map(([name,x,y],i)=>{
        const status = checkpoint?.chapter === i ? 'Saved' : i < campaign.chapter ? 'Cleared' :
          i === campaign.chapter ? 'Current' : 'Locked';
        return `<button type="button" data-stop="${i}" data-condition="${status}" style="left:${x}%;top:${y}%">
          <b>0${i+1}</b><span>${name}<small>${status}</small></span></button>`;
      }).join('')}
      <small class="op-fuel">${crossing}</small>
    </section>
    <section class="op-intel" aria-live="polite"></section>`;
  const buttons = Array.from(map.querySelectorAll('[data-stop]'));
  let chosen;
  function inspect(i) {
    chosen = i;
    buttons.forEach((button,index)=>button.setAttribute('aria-pressed',index===i));
    const past = campaign.history[i];
    const note = past ? `${past.losses} personnel lost · ${past.vehiclesLost} vehicles lost · +${past.earned} RP` : '';
    const choices = i===2 && !fuel ? 'Two deliveries · Steel span or rail trestle. One delivery · Rail Trestle. Both routes lead to Town Square Flats.' :
      campaignObjective(i,fuel,i===2 && (checkpoint?.chapter!==2 || !!checkpoint.checkpoint?.history?.initialOpts?.campaign?.relief));
    const story = i===2 && fuel ? (fuel===1?'One fuel load is allocated to the crossing. The spare carrier stays behind.':'Two loads arrived. An additional carrier joins your force.') : bearings[i];
    map.querySelector('.op-intel').innerHTML = `<section><h3>0${i+1} &nbsp; / &nbsp; ${missionDefs[i].title}</h3>
      <p>${story}</p><strong>${choices}</strong>${note?`<small>${note}</small>`:''}</section>
      <button class="hq-primary" type="button" data-orders>${i>campaign.chapter?'Preview orders':past?'Review chapter':'View orders'} →</button>`;
  }
  map.addEventListener('click',e=>{
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-dismiss')) return map.close();
    if (b.hasAttribute('data-stop')) return inspect(Number(b.dataset.stop));
    if (b.hasAttribute('data-orders')) {
      map.close();
      root.querySelector('[data-stage="'+chosen+'"]').click();
    }
  });
  root.querySelector('[data-route-map]').addEventListener('click',()=>{
    inspect(Number(root.querySelector('[data-stage][aria-pressed=true]').dataset.stage));
    map.showModal();
    buttons[chosen].focus({preventScroll:true});
  });
}
