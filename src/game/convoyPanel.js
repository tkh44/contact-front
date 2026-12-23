// Project the driver's next order without mutating the live simulation. The
// same queue feeds pause/undo, save/restore, and the next replay frame.
export function projectedDriver(truck, queued) {
  let status = truck.convoyStatus, route = truck.route, planned = false;
  if (truck.alive && !truck.arrivalTick) for (const c of queued) {
    if (c.cmd !== 'CONVOY' || c.unitId !== truck.id) continue;
    if (c.action === 'hold') status = 'held';
    else {
      if (c.action !== 'resume') route = c.action;
      status = 'moving';
    }
    planned = true;
  }
  return {status,route,planned};
}

export function pumpLabel(truck) {
  switch (truck.convoyStatus) {
    case 'staged': return 'Wait · '+truck.waitFor;
    case 'blocked': return 'Secure yard';
    case 'queued': return 'In line';
    case 'unloading': return 'Unload · '+truck.unloadLeft+'s';
    default: return '';
  }
}

export function convoyLocation(vl) {
  if (vl.contested) return 'Contested';
  if (vl.flankWarning) return 'Enemy inbound';
  if (vl.reserveWarning) return 'IFV inbound';
  if (vl.id==='vl1') return vl.owner==='orelia' && vl.report ? 'Heavy '+vl.report : 'Take first';
  if (vl.road) return vl.owner==='orelia' && !vl.attacked ? 'Road open' : 'Clear road';
  if (vl.owner==='orelia' && !vl.attacked) return 'Pump ready';
  return vl.owner==='severia' ? 'Enemy held' : 'Secure yard';
}

export function bindConvoyPanel(panel, order, locate) {
  panel.innerHTML = `
    <button class="drivers-heading" aria-expanded="true" aria-controls="drivers-list">
      <span>Fuel convoy</span><span class="dispatch-note"></span><b aria-hidden="true">−</b>
    </button>
    <div id="drivers-list">
    ${[1,2,3].map(n=>`<div class="driver" data-number="${n}">
      <button class="find-truck" title="Follow truck ${n}" data-driver="focus">
        <b>◆ &nbsp;Truck ${n}</b><span></span>
      </button>
      <button data-driver="west" aria-label="Send truck ${n} to West Depot">West</button>
      <button data-driver="east" aria-label="Send truck ${n} to East Silos">East</button>
      <button data-driver="hold">Hold</button>
    </div>`).join('')}
    </div>`;
  const heading = panel.querySelector('.drivers-heading');
  const list = panel.querySelector('#drivers-list');
  const note = panel.querySelector('.dispatch-note');
  const rows = Array.from(list.children);
  const toggle = open=>{
    heading.setAttribute('aria-expanded',String(open));
    heading.lastElementChild.textContent = open ? '−' : '+';
    list.hidden = !open;
  };
  heading.onclick = ()=>toggle(list.hidden);
  panel.addEventListener('click',e=>{
    const button = e.target.closest('[data-driver]');
    if (!button || button.disabled) return;
    const id = button.parentElement.dataset.id;
    const action = button.dataset.driver;
    if (action==='focus') locate(id);
    else order({cmd:'CONVOY',faction:'orelia',unitId:id,action});
  });
  function render(state, queued, readOnly, paused) {
    if (!state.convoy) return;
    const trucks = state.units.filter(t=>t.isConvoy);
    let hasPlan = false, hasRoute = false;
    for (const t of trucks) {
      const row = rows[t.truckNumber-1];
      const {route,status,planned} = projectedDriver(t, queued);
      const [focus,west,east,halt] = row.children;
      hasPlan ||= planned;
      hasRoute ||= !!route;
      const hp = Math.max(0,Math.round(t.hp/t.maxHp*100));
      const key = [t.id,route,status,planned,t.committed,t.waitFor,t.unloadLeft,hp,readOnly,t.immobilized].join('|');
      if (row.dataset.key===key) continue;
      row.dataset.key = key;
      row.dataset.id = t.id;
      row.dataset.status = status;
      const direction = route === 'west' ? 'West' : 'East';
      const label = (!planned && pumpLabel(t)) || {waiting:'At farm',moving:direction+(t.committed?' · locked':''),held:'Held · '+direction,
        lost:'Lost',delivered:'Delivered'}[status];
      focus.lastElementChild.textContent = t.immobilized && t.alive && !t.arrivalTick ? 'Disabled' : planned ? 'Plan · '+(status==='held'?'hold':direction) : label;
      focus.title = (t.alive ? 'Follow truck ' : 'View truck ')+t.truckNumber+' · '+label+' · '+hp+'% hull';
      focus.style.setProperty('--hull',hp+'%');
      for (const b of [west,east]) {
        b.setAttribute('aria-pressed',String(route===b.dataset.driver));
        b.disabled = readOnly || !t.alive || t.committed || route===b.dataset.driver;
        b.title = t.committed ? 'Past the fork · Route locked' : b.getAttribute('aria-label');
      }
      halt.dataset.driver = status==='held' ? 'resume' : 'hold';
      halt.textContent = status==='held' ? 'Go' : 'Hold';
      halt.setAttribute('aria-label',(status==='held'?'Resume':'Hold')+' truck '+t.truckNumber);
      halt.disabled = readOnly || !t.alive || !route || !!t.arrivalTick;
    }
    note.textContent = readOnly ? 'Dispatch log' : paused && hasPlan ? 'Space to roll' :
      trucks.some(t=>t.convoyStatus==='blocked') ? 'Pump stopped' :
      trucks.some(t=>t.convoyStatus==='staged') ? 'Road closed' : !hasRoute ? 'Pick a road' : state.convoy.delivered+' of 2 through';
  }
  return {render,expand:()=>toggle(true)};
}
