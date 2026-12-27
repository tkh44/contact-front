// The controller owns targeting, command shortcuts and all four .cmd-btn clicks.
// Keep the existing off-map nodes so their keyboard and charge hooks stay live.
export function mountSupportPanel(cmdBarEl, onAction) {
  const barrage = cmdBarEl.querySelector('[data-cmd="OFFMAP_HE"]');
  const screen = cmdBarEl.querySelector('[data-cmd="OFFMAP_SMOKE"]');
  cmdBarEl.insertAdjacentHTML('beforeend', `
    <button type="button" id="cmd-support" class="support-trigger" data-cmd="SUPPORT"
      aria-controls="fire-support-panel" aria-expanded="false" aria-keyshortcuts="Shift+B"
      title="Fire support [Shift+B] · Call mortars or off-map strikes without changing selection">
      <span aria-hidden="true" class="support-key">⇧B</span>
      <svg aria-hidden="true" viewBox="0 0 30 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
        <path d="M2 21H14M5 21 15 6 18 8 9 21M11 15 17 21M13 5 20 9M20 4Q26 5 27 13" />
        <path d="M24 12 27 15 29 11M20 21H29" />
      </svg>
      <span>Fire support</span>
    </button>
    <section id="fire-support-panel" class="support-panel hud-interactive" aria-label="Fire support" hidden>
      <header>
        <strong>Fire support</strong>
        <button type="button" class="support-close" aria-label="Close fire support" title="Close [Esc]">Esc <span aria-hidden="true">×</span></button>
      </header>
      <p></p>
      <button type="button" class="cmd-btn is-danger" data-cmd="MORTAR_HE"
        title="Fire up to two explosive rounds from one available mortar in range">
        <strong>Mortar HE</strong><span class="support-status"></span>
      </button>
      <button type="button" class="cmd-btn" data-cmd="MORTAR_SMOKE"
        title="Fire one smoke round from an available mortar in range">
        <strong>Mortar smoke</strong><span class="support-status"></span>
      </button>
    </section>`);
  const trigger = cmdBarEl.querySelector('#cmd-support');
  const mapTrigger = cmdBarEl.closest('.game-hud-layer')?.querySelector('#map-support');
  const panel = cmdBarEl.querySelector('#fire-support-panel');
  const help = panel.querySelector('p');
  const closeBtn = panel.querySelector('.support-close');
  const mortarHE = panel.querySelector('[data-cmd="MORTAR_HE"]');
  const mortarSmoke = panel.querySelector('[data-cmd="MORTAR_SMOKE"]');
  for (const [button, name, mortar] of [[barrage,'Off-map barrage',mortarHE],[screen,'Off-map screen',mortarSmoke]]) {
    const status = button.querySelector('[id^="cmd-label-"]');
    status.classList.add('support-status');
    status.insertAdjacentHTML('beforebegin','<strong>'+name+'</strong>');
    mortar.prepend(button.querySelector('svg').cloneNode(true));
    panel.append(button);
  }
  const buttons = [mortarHE,mortarSmoke,barrage,screen];
  function close() {
    panel.hidden = true;
    trigger.setAttribute('aria-expanded','false');
    mapTrigger?.setAttribute('aria-expanded','false');
  }
  function toggle() {
    if (!panel.hidden || trigger.disabled) return close();
    panel.hidden = false;
    trigger.setAttribute('aria-expanded','true');
    mapTrigger?.setAttribute('aria-expanded','true');
    if (document.activeElement !== trigger || trigger.matches(':focus-visible'))
      (buttons.find(b=>!b.disabled) || closeBtn).focus({preventScroll:true});
  }
  trigger.addEventListener('click', () => onAction('SUPPORT'));
  closeBtn.addEventListener('click', close);
  for (const surface of [trigger,panel]) {
    for (const event of ['pointerdown','pointerup','click','dblclick','contextmenu']) {
      surface.addEventListener(event, e => {
        e.stopPropagation();
        if (event==='contextmenu') e.preventDefault();
      });
    }
    surface.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !panel.hidden) {
        e.stopPropagation();
        e.preventDefault();
        close();
        const opener = mapTrigger && !mapTrigger.hidden ? mapTrigger : trigger;
        opener.focus({preventScroll:true});
      } else if (e.key === ' ' && e.target.matches(':focus-visible')) {
        e.stopPropagation();
      }
    });
  }

  function update({he,smoke,mortarHE:highExplosive,mortarSmoke:obscurant,active,disabled}) {
    const guidance = highExplosive.total
      ? 'Aim to assign one free crew. Your selection stays put.'
      : 'Add a mortar team under Crew weapons before battle.';
    if (help.textContent!==guidance) help.textContent=guidance;
    trigger.disabled = disabled;
    if (disabled && !panel.hidden) close();
    trigger.classList.toggle('is-active',buttons.some(b => b.dataset.cmd===active));
    function set(button, label, ready) {
      const status = button.querySelector('.support-status');
      if (status.textContent!==label) status.textContent = label;
      button.disabled = disabled || !ready;
      button.classList.toggle('is-active',button.dataset.cmd===active);
    }
    for (const [button,info] of [[mortarHE,highExplosive],[mortarSmoke,obscurant]]) {
      const label = !info.total ? 'No crew deployed'
        : info.ready ? info.ready+' of '+info.total+' ready' : info.reason || 'No crew ready';
      set(button,label,info.ready>0);
    }
    set(barrage,he.label,he.ready);
    set(screen,smoke.label,smoke.ready);
  }
  return {toggle,close,isOpen:()=>!panel.hidden,update};
}
