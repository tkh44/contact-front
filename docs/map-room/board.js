import { drawings } from './terrain.js';

const studies = [
  {
    name: 'White Scar', shape: 'Horseshoe', mode: 'Area control', tag: 'First pick',
    hook: 'Hold both kilns to beat the pump house. The quarry walls screen your approach.',
    story: 'The quarry is the last source of stone for a washed-out supply road. Take the two kilns or control the pumps that keep the pit dry.',
    win: 'Each kiln is worth 10 points. The pump house is worth 15. Hold the lead to drain enemy tickets. Dig in at the buildings around each site.',
    test: 'Can a squad switch sides behind the benches after losing the first fight? Keep the rim broken up so one tank can’t cover all three sites.',
    scope: 'Existing mode · New terrain',
    sites: [[161,344,'South kiln'],[164,104,'North kiln'],[472,229,'Pumps']],
    moves: [
      ['Take the kilns','Send rifles under the conveyor from A to B. The pit blocks fire from C, but a machine gun at the upper bend can stop the climb. Keep a reserve at A.',
        'M275 414Q192 396 161 344L108 232Q100 169 145 136'],
      ['Race to the pumps','Rush a carrier around the east rim. Dismount into the pump house at C and leave a squad at A. Pull the carrier back if B sends armor down the service road.',
        'M319 414Q517 397 509 311L491 261']
    ]
  },
  {
    name: 'Last Train', shape: 'Rail fan', mode: 'Evacuation',
    hook: 'Hold any two rail facilities long enough to send a train out. Two departures win.',
    story: 'Three evacuation trains are waiting in the sidings. The yard crews need a safe working window before each departure.',
    win: 'After a 45-second approach, trains leave every two minutes. Hold two sites for 60 seconds per departure. A contest pauses your progress. Only departures reset it. Send two of three trains to win.',
    test: 'Sound a whistle with 30 seconds left. Can you tell when you’ve secured this departure and can start moving toward the next one?',
    scope: 'New mode · Timed departures',
    sites: [[132,184,'Freight'],[300,112,'Signals'],[470,184,'Works']],
    moves: [
      ['Hold the signals','Take freight at A, then slip between the wagons to B. The signal box is close to the enemy entry. Use the parked cars to break sightlines as the counterattack arrives.',
        'M278 410Q195 333 138 268L132 184L213 128L264 118'],
      ['Skip the center','Secure A with infantry. Send the carrier across the lower service street to C. You bypass the signal box, but the long drive leaves each wing fighting alone.',
        'M325 411L417 410L529 266L492 215']
    ]
  },
  {
    name: 'Bell Lap', shape: 'Oval', mode: 'Rotating bonus',
    hook: 'One corner pays triple. Chase the bonus around the track or hold the other three.',
    story: 'A patrol is circling the old speedway. As it moves, a different observation post becomes the best place to relay its signal.',
    win: 'Each corner is worth 5 points. One is worth 15, starting at A and moving clockwise every 75 seconds. The next post lights up 25 seconds early. Keep the lead to drain enemy tickets.',
    test: 'Three regular posts tie the bonus post. Can a slower infantry force anticipate a fast patrol and get there first?',
    scope: 'Scoring variant · Moving bonus',
    sites: [[117,324,'Pits'],[117,138,'West gate'],[483,138,'Tower'],[483,324,'East gate']],
    moves: [
      ['Run the oval','Take the pits at A with a scout truck and follow the banked track to B. The fast lane is exposed. Stop short if a gun is already covering the bend.',
        'M278 414L269 359H203Q76 355 76 230Q73 181 82 151'],
      ['Cut the infield','Leave rifles at A. Cross the wooded infield on foot to set up at C a full rotation ahead. That gives the other side time to take B and score early.',
        'M319 414L297 335L231 257L381 209L452 159']
    ]
  },
  {
    name: 'Broken Axle', shape: 'Wishbone', mode: 'Convoy escort',
    hook: 'Get two of three fuel trucks through either exit. You choose when each truck rolls.',
    story: 'The fuel from First Light is finally moving. A patrol has spotted an ambush on the far side of the wind farm. You don’t know which road is covered.',
    win: 'Deliver two trucks in eight minutes. Pick an exit and release each truck when ready. It follows the road automatically. You can hold it or reroute it up to the fork.',
    test: 'Can you change the plan after losing the lead truck? Keep the exits separate and leave enough time for two more runs. A later ambush version could swap player roles.',
    scope: 'New mode · Convoy orders',
    sites: [[108,72,'West exit'],[493,72,'East exit']],
    moves: [
      ['Push west','Scout the short, open road to A. Hold the first truck at the fork until the verge looks clear. If defenders appear on the ridge, switch the next run east.',
        'M289 410L289 358Q286 346 254 328L151 264Q106 232 108 192V111'],
      ['Screen east','Send scouts over the saddle and dismount rifles at the sheds. Release a truck toward B under their cover. The bends hide it, but a delay here eats into your final run.',
        'M312 410V365Q312 347 359 333Q534 285 496 215C456 153 505 164 500 110']
    ]
  }
];

// Illustrative responses to each opening, not predictions from the simulation.
const reactions = [
  [
    ['M310 46Q95 28 113 188', 'Their armor doubles back from the pumps to block the conveyor. Keep it busy with rifles in cover. Your reserve can take C by the rim road for a 25–10 lead.'],
    ['M275 46Q82 51 93 245L134 313', 'They leave you C and rush the kilns. Both kilns would beat your 15 points. Leave infantry in the pump house and send the empty carrier to reinforce A.']
  ],
  [
    ['M336 40L386 64 332 104', 'They contest B with 42 seconds banked and 30 left until departure. Retake it within 12 seconds or secure C to finish the remaining 18.'],
    ['M340 40L528 77V239', 'Their armor cuts the eastern street. Keep your crew at A and move infantry from the west into B. Any pair continues the same clock.']
  ],
  [
    ['M271 43L190 54 148 102', 'They reach B as the bonus leaves A. Give them the 15 points and race past to C. Holding A, C and D ties the score until the bonus catches up.'],
    ['M331 47Q503 43 535 216L500 289', 'They send armor around the outside to take D. Resist the chase. When the bonus reaches C, holding A and C beats B and D by 20–10.']
  ],
  [
    ['M273 45L192 85 140 161', 'Their scouts reveal a gun on the west road. Hold the first truck before the fork. Screen the east sheds and redirect the convoy to B.'],
    ['M325 46L421 88 464 187', 'The lead truck is lost at the bends. The ambush gives away their position. Take the short route to A with both remaining trucks while they’re committed east.']
  ]
];

const $ = selector => document.querySelector(selector);
const num = i => String(i+1).padStart(2,'0');
const art = i => `<svg class="art" aria-hidden="true" viewBox="0 0 768 512" preserveAspectRatio="xMidYMid slice">
  <image href="landscapes.webp" x="${i%2*-768}" y="${i>1?-512:0}" width="1536" height="1024"/></svg>`;
const letters = 'ABCD';
function chart(i, large=false) {
  const m = studies[i], id = (large?'study':'card')+i;
  const sites = m.sites.map(([x,y,name],j)=>{
    const above = i===1 || i===3 || (i===0 && j===2);
    const bonus = i===2 ? `<circle data-bonus="${j}" r="36" stroke="#ffd058" stroke-width="5" fill="none" stroke-dasharray="6 4" opacity="${j===0?1:0}"/>` : '';
    return `
    <g transform="translate(${x} ${y})">
      ${bonus}
      <circle r="26" fill="#162524" stroke="#fff7d9" stroke-width="4"/>
      <text y="10" font-size="31" fill="#fff7df">${letters[j]}</text>
      ${large ? `<rect x="${-name.length*5.7-9}" y="${above ? -60 : 32}" width="${name.length*11.4+18}" height="29" fill="#102020e8"/>
      <text y="${above ? -39 : 53}" font-size="19" fill="#fff9e7">${name}</text>` : ''}
    </g>`;
  }).join('');
  const moves = m.moves.map(([, ,d],j)=>`
    <g class="route route-${j}">
      <path d="${d}" fill="none" stroke="#131911b0" stroke-width="12"/>
      <path d="${d}" fill="none" stroke="${j?'#aaffed':'#ffdc61'}" stroke-width="7" stroke-dasharray="15 8" marker-end="url(#${id}-arrow${j})"/>
    </g>`).join('');
  return `<svg class="chart" preserveAspectRatio="none" viewBox="0 0 600 460" role="img" aria-label="${m.shape} map of ${m.name}. ${m.sites.map((s,k)=>letters[k]+' '+s[2]).join(', ')}.">
    <defs>
      <pattern id="${id}-grid" width="60" height="46" patternUnits="userSpaceOnUse"><path d="M0 46V0H60" stroke="#fcfae4" opacity=".3" fill="none" stroke-width="1.6"/></pattern>
      ${['#ffdc61','#aaffed','#ff8d77'].map((color,j)=>`<marker id="${id}-arrow${j}" viewBox="0 0 30 30" refX="24" refY="15" markerWidth="5" markerHeight="5" orient="auto"><path d="M2 2L28 15 2 28 9 15Z" fill="${color}" stroke="#2c291d" stroke-width="1.5"/></marker>`).join('')}
    </defs>
    <g stroke-linejoin="round">${drawings[i]}</g>
    <path d="M0 0H600V460H0Z" fill="#0c181a" opacity=".18"/>
    <rect width="600" height="460" fill="url(#${id}-grid)"/>
    <g class="plans">${moves}</g>
    ${large ? `<g id="counter">
      <path id="response-path" fill="none"/>
      <use href="#response-path" stroke="#361914" stroke-width="13"/>
      <use href="#response-path" stroke="#ff8d77" stroke-width="8" marker-end="url(#${id}-arrow2)"/>
    </g>` : ''}
    ${sites}
    <path d="M238 -3H362L332 33H268Z" fill="#632d25" stroke="#ff9080" stroke-width="4"/>
    <path d="M283 8L300 19 317 8" fill="none" stroke="#ff9b88" stroke-width="7"/>
    <path d="M238 463H362L332 427H268Z" fill="#5d471e" stroke="#ffcf59" stroke-width="4"/>
    <path d="M283 452L300 441 317 452" fill="none" stroke="#ffdc71" stroke-width="7"/>
  </svg>`;
}

$('#gallery').innerHTML = studies.map((m,i)=>`
  <button class="card" data-index="${i}" aria-haspopup="dialog" aria-label="Explore ${m.name}, ${m.shape}. ${m.hook}">
    <span class="info">
      <span class="scene">${art(i)}<span class="serial kicker">${num(i)} / ${m.shape}</span>
        <span class="name">${m.name}</span>
      </span>
      <span class="caption">
        <span class="kicker">${m.mode}</span>
        <span class="hook">${m.hook}</span>
        <span class="open">Explore map <span>↗</span></span>
      </span>
    </span>
    <span class="diagram">${chart(i)}${m.tag?`<span class="pick kicker">${m.tag}</span>`:''}</span>
  </button>`).join('');

const dialog = $('dialog');
let current = 0;
function showCounter(active) {
  const choice = Number($('#study').dataset.move);
  const [d,reply] = reactions[current][choice];
  const btn = $('#reaction');
  btn.setAttribute('aria-pressed',String(active));
  btn.textContent = active ? '← Opening move' : 'Show countermove';
  document.querySelectorAll('#study [data-bonus]').forEach(ring=>{
    ring.setAttribute('opacity', Number(Number(ring.dataset.bonus)===(active ? choice+1 : 0)));
  });
  $('#response-path').setAttribute('d', active ? d : '');
  $('#plan').textContent = active ? reply : studies[current].moves[choice][1];
}
function showMove(choice) {
  $('#study').dataset.move = choice;
  document.querySelectorAll('[data-choice]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.choice==choice));
  showCounter(false);
}
function openMap(i) {
  current = i;
  const m = studies[i];
  $('#count').textContent = num(i)+' / 04';
  $('#study').innerHTML = `
    <div class="brief">
      <div class="scene">${art(i)}<span class="serial kicker">${m.shape} / ${m.mode}</span><h2 id="study-title" class="name">${m.name}</h2></div>
      <div class="notes"><p>${m.story}</p>
        <h3>How to win</h3><p>${m.win}</p>
        <h3>Playtest question</h3><p>${m.test}</p>
        <span class="scope kicker">${m.scope}</span>
      </div>
    </div>
    <div class="tactics">
      <div class="battle">${chart(i,true)}<button id="reaction" aria-pressed="false"></button></div>
      <div class="switches" role="group" aria-label="Compare openings">
        ${m.moves.map(([title],j)=>`<button data-choice="${j}">${title}</button>`).join('')}
      </div>
      <p id="plan" aria-live="polite"></p>
    </div>`;
  showMove(0);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
$('#gallery').addEventListener('click',e=>{
  const card = e.target.closest('.card');
  if (card) openMap(Number(card.dataset.index));
});
$('#routes').onclick = e=>{
  const hidden = $('#gallery').classList.toggle('hide-routes');
  e.currentTarget.setAttribute('aria-pressed',String(!hidden));
};
$('#study').addEventListener('click',e=>{
  if (e.target.id==='reaction') showCounter(e.target.getAttribute('aria-pressed')!=='true');
  const btn = e.target.closest('[data-choice]');
  if (btn) showMove(Number(btn.dataset.choice));
});
$('#next').onclick = ()=>openMap((current+1)%studies.length);
$('#back').onclick = ()=>dialog.close();
dialog.onclick = e=>{
  if (e.target===dialog) dialog.close();
};
