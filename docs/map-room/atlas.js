import {operations} from './operations.js';

const $ = s => document.querySelector(s);
const number = n => String(n+1).padStart(2,'0');
const stages = ['Opening', 'Contact', 'Regroup'];
const colors = ['#ffdc61','#9fffee','#ff8f79'];

function route(id, d, c, index, past=false) {
  const marker = id + '-arrow-' + index;
  return `<g stroke-linejoin="round" fill="none" opacity="${past ? .52 : 1}">
    <defs><marker id="${marker}" viewBox="0 0 28 28" refX="24" refY="14" markerWidth="4.5" markerHeight="4.5" orient="auto">
      <path d="M2 1L27 14 2 27 8 14Z" fill="${c}" stroke="#191d17" stroke-width="1.6"/>
    </marker></defs>
    <path d="${d}" stroke="#131811ca" stroke-width="11"/>
    <path d="${d}" stroke="${c}" stroke-width="6" stroke-dasharray="${index===2?'none':'14 6'}" marker-end="url(#${marker})"/>
  </g>`;
}
const km = m => (m/1000).toFixed(1);
const size = op => km(op.width)+' × '+km(op.width*2/3)+' km';

// Project the existing 960 × 640 m Siversk bounds onto the proposed extent.
function comparison(op) {
  const w = 768 * 960 / op.width, h = w * 2/3;
  const x = op.focus[0] - w/2, y = op.focus[1] - h/2;
  return `<g class="comparison">
    <path d="M0 0H768V512H0Z M${x} ${y}h${w}v${h}h-${w}Z" fill="#061615" fill-opacity=".56" fill-rule="evenodd"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#ffcf59" stroke-width="4"/>
    <g transform="translate(${op.focus[0]} ${y>50 ? y-20 : y+h+21})">
      <rect x="-106" y="-15" width="212" height="30" fill="#ffcf59"/>
      <text y="6" text-anchor="middle" fill="#141c1b">Siversk · 960 × 640 m</text>
    </g>
  </g>`;
}
function map(i, choice, stage=0) {
  const op = operations[i], full = choice !== undefined;
  const id = (full?'detail':'overview') + i;
  const positions = op.places.map(([x,y,label])=>{
    const below = y<84 || (i===2 && label==='Old town');
    const w = 10.6*label.length+18;
    const shift = Math.max(w/2+6,Math.min(762-w/2,x))-x;
    return `<g transform="translate(${x} ${y})">
      <circle r="9" fill="#182120" stroke="#fff7e3" stroke-width="3.2"/>
      <circle r="3" fill="#fff7e3"/>
      ${full?`<g transform="translate(${shift} ${below?30:-30})">
        <rect x="${-w/2}" y="-14" width="${w}" height="28" fill="#101816ed" rx="2"/>
        <text y="6" text-anchor="middle" fill="#fff8e6">${label}</text></g>`:''}
    </g>`;
  }).join('');
  const plan = op.plans[choice];
  const lines = full
    ? route(id,plan.open[1],colors[choice],choice,stage>0)
      + (stage>=1?route(id,plan.contact[1],colors[2],2,stage===2):'')
      + (stage===2?route(id,plan.adapt[1],colors[choice],3):'')
    : op.plans.map((p,n)=>route(id,p.open[1],colors[n],n)).join('');
  return `<svg class="regional" viewBox="2 2 764 508" role="img" aria-label="${op.name}. ${op.places.map(p=>p[2]).join(', ')}.">
    <image href="districts.webp" x="${-768*(i%2)}" y="${i>=2?-512:0}" width="1536" height="1024"/>
    <g class="overlay">
      <rect width="768" height="512" fill="#071716" opacity=".13"/>
      ${lines}${positions}
    </g>
    ${full ? comparison(op) : ''}
  </svg>`;
}

$('#regions').innerHTML = operations.map((op,i)=>`
  <button class="region" data-region="${i}" aria-haspopup="dialog" aria-label="Explore ${op.name}. ${op.hook}">
    <span class="cover">${map(i)}</span>
    <span class="summary">
      <span class="kicker">${number(i)} &nbsp; / &nbsp; ${size(op)}</span>
      <span class="title">${op.name}</span>
      <span class="mission">${op.mode}</span>
      <span class="blurb">${op.hook}</span>
      <span class="cta">Explore region <span>↗</span></span>
    </span>
  </button>`).join('');

const dialog = $('dialog');
let current = 0, choice = 0, stage = 0;
function showStep(n) {
  stage = n;
  const op = operations[current], plan = op.plans[choice];
  $('#operation').dataset.phase = n;
  $('#operation').dataset.plan = choice;
  $('#plot').innerHTML = map(current,choice,stage);
  for (const group of ['choice','step']) {
    const index = group==='step'?stage:choice;
    document.querySelectorAll('[data-'+group+']').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset[group]===index)));
  }
  $('#situation').textContent = [plan.open,plan.contact,plan.adapt][n][0];
  const meters = $('#plot path[marker-end]').getTotalLength() * op.width / 768;
  $('#distance').textContent = 'Opening route ≈ '+km(meters)+' km';
  $('#legend').textContent = n===1?'Enemy move':n===2?'New route':'Your route';
}
function openRegion(index) {
  current = index;
  choice = 0;
  const op = operations[index];
  $('#count').textContent = number(index)+' / '+number(operations.length-1);
  $('#operation').innerHTML = `
    <div class="dossier">
      <div class="identity">
        <div class="kicker">${op.mode}</div>
        <h2 id="region-name">${op.name}</h2>
        <p class="size">Proposed area &nbsp; ${size(op)}</p>
      </div>
      <div class="background">
        <p>${op.story}</p>
        <h3>How to win</h3><p>${op.win}</p>
        <h3>Starting positions</h3><p>${op.deployment}</p>
      </div>
      <div class="playbook">
        <h3>Choose a plan</h3>
        <div class="choices" role="group" aria-label="Route">
          ${op.plans.map((p,j)=>`<button data-choice="${j}"><span>${j?'B':'A'}</span>${p.name}</button>`).join('')}
        </div>
        <p id="distance" class="size"></p>
        ${index===0 ? '<a class="play-axle" href="../../?map=axle">Play the Saint Anne sector ↗<small>960 × 640 m · Single player</small></a>' : ''}
      </div>
    </div>
    <div class="theater">
      <div class="sheet">
        <div id="plot"></div>
        <div class="layers"><button id="scale" aria-pressed="false">Compare Siversk</button>
          <button id="terrain" aria-pressed="false">Terrain only</button></div>
      </div>
      <div class="sequence" role="group" aria-label="Mission phase">
        ${stages.map((s,j)=>`<button data-step="${j}"><span>0${j+1}</span> ${s}</button>`).join('')}
      </div>
      <div class="situation" aria-live="polite"><span id="legend" class="kicker"></span><p id="situation"></p></div>
    </div>`;
  showStep(0);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
$('#routes').onclick = e=>{
  const on = $('#regions').classList.toggle('bare');
  e.currentTarget.setAttribute('aria-pressed',String(!on));
};
$('#regions').addEventListener('click',e=>{
  const card = e.target.closest('[data-region]');
  if (card) openRegion(+card.dataset.region);
});
$('#operation').addEventListener('click',e=>{
  const button = e.target.closest('button');
  if (!button) return;
  const plot = $('#plot');
  const scale = button.id==='scale' && !plot.classList.contains('scaled');
  const bare = button.id==='terrain' && !plot.classList.contains('bare');
  plot.classList.toggle('scaled', scale);
  plot.classList.toggle('bare', bare);
  $('#scale').setAttribute('aria-pressed',String(scale));
  $('#terrain').setAttribute('aria-pressed',String(bare));
  if (button.id==='terrain' || button.id==='scale') return;
  if (button.hasAttribute('data-choice')) {
    choice = +button.dataset.choice;
    showStep(0);
  } else if (button.hasAttribute('data-step')) showStep(+button.dataset.step);
});
$('#back').onclick = ()=>dialog.close();
$('#next').onclick = ()=>openRegion((current+1)%operations.length);
dialog.onclick = e=>{if(e.target===dialog) dialog.close()};
