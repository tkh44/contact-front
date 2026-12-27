// Match the off-map shortcuts, with Shift for a crew on the battlefield.
const commands = [
  ['MORTAR_HE', 'Mortar HE', 'Shift+E', 'Fire up to two HE rounds from one idle mortar in range · O shows range limits'],
  ['MORTAR_SMOKE', 'Mortar smoke', 'Shift+B', 'Fire one smoke round from one idle mortar in range · O shows range limits'],
  ['OFFMAP_HE', 'Barrage', 'E', 'Call an off-map HE barrage'],
  ['OFFMAP_SMOKE', 'Screen', 'B', 'Call an off-map smoke screen']
];

export function mountSupportCommands(bar) {
  bar.insertAdjacentHTML('beforeend', `
    <div class="fire-support" role="group" aria-label="Fire support">
      ${commands.map(([cmd, name, shortcut, help]) => `
        <button type="button" class="cmd-btn${cmd.endsWith('_HE') ? ' is-danger' : ''}" data-cmd="${cmd}"
          aria-keyshortcuts="${shortcut}" aria-pressed="false" title="${help} [${shortcut}]">
          <span class="cmd-key" aria-hidden="true">${shortcut.replace('Shift+', '⇧')}</span>
          <strong>${name}</strong><span class="support-status"></span>
        </button>`).join('')}
    </div>`);
  const group = bar.querySelector('.fire-support');
  const buttons = Array.from(group.querySelectorAll('button'), button => ({
    button, status: button.querySelector('.support-status')
  }));
  // Keyboard activation must not also pause or resume the battle.
  group.addEventListener('keydown', e => {
    if (e.key === ' ' && e.target.matches(':focus-visible')) e.stopPropagation();
  });

  function crewStatus(info) {
    if (info.ready) return info.ready + '/' + info.total + ' ready';
    if (!info.total) return 'No crew';
    return {
      'Mortars already tasked': 'Tasked',
      'Mortars holding fire': 'Hold fire',
      'Mortar crews suppressed': 'Suppressed',
      'Mortars moving': 'Moving',
      'Mortars setting up': 'Setting up',
      'Mortars reloading': 'Reloading',
      'No HE rounds left': 'No HE',
      'No smoke rounds left': 'No smoke',
      'Available in battle': 'In battle'
    }[info.reason] || 'No crew free';
  }

  return function update({mortarHE, mortarSmoke, he, smoke, active, disabled}) {
    const availability = { MORTAR_HE: mortarHE, MORTAR_SMOKE: mortarSmoke, OFFMAP_HE: he, OFFMAP_SMOKE: smoke };
    for (const {button, status} of buttons) {
      const info = availability[button.dataset.cmd];
      const label = info.label ?? crewStatus(info);
      if (status.textContent !== label) status.textContent = label;
      const pressed = button.dataset.cmd === active;
      button.disabled = disabled || !info.ready;
      button.classList.toggle('is-active', pressed);
      if (button.getAttribute('aria-pressed') !== String(pressed)) button.setAttribute('aria-pressed', String(pressed));
    }
  };
}
