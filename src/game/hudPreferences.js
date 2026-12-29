// Preferences are device-local presentation state. They never enter battle
// orders, saves or replays. Shift+L remains a temporary field override.
const key='contact-front.display.v1';
const groups=[
  ['scale','Interface size',[['90','90%'],['100','100%'],['110','110%']]],
  ['roster','Roster',[['full','Standard'],['narrow','Narrow']]],
  ['labels','Unit labels',[['auto','Adaptive'],['compact','Compact'],['focus','Focus']]]
];

export function validDisplay(raw) {
  const display={scale:'100',roster:'full',labels:'auto'};
  for(const [name,,options] of groups) {
    if(options.some(([value])=>raw?.[name]===value)) display[name]=raw[name];
  }
  return display;
}

export function createHudPreferences(hud) {
  let stored;
  try {stored=JSON.parse(window.localStorage.getItem(key));} catch { /* Defaults also work without storage. */ }
  let settings=validDisplay(stored);
  function apply(renderer) {
    hud.dataset.scale=settings.scale;
    hud.dataset.rosterWidth=settings.roster;
    if (renderer) {
      renderer.compactLabels=settings.labels==='compact';
      renderer.quietLabels=settings.labels==='focus';
    }
  }
  function mount(host,renderer) {
    host.innerHTML=groups.map(([name,title,options])=>`<div role="group" aria-label="${title}">
      <span>${title}</span>${options.map(([value,label])=>
        `<button type="button" data-pref="${name}" value="${value}">${label}</button>`).join('')}
    </div>`).join('')+`<p></p>`;
    function refresh() {
      for(const button of host.querySelectorAll('button')) {
        button.setAttribute('aria-pressed',String(settings[button.dataset.pref]===button.value));
      }
      host.querySelector('p').textContent={
        auto:'Zoom out to shorten names. Active threats stay prominent.',
        compact:'Short names at every zoom. Select or hover for details.',
        focus:'Keep labels for combat, warnings and selections. Hide quiet friendlies.'
      }[settings.labels]+' Shift+L toggles focus on the field.';
    }
    host.onclick=e=>{
      const button=e.target.closest('button[data-pref]');
      if (!button) return;
      settings=validDisplay({...settings,[button.dataset.pref]:button.value});
      apply(renderer);
      try {window.localStorage.setItem(key,JSON.stringify(settings));} catch { /* Session only. */ }
      refresh();
    };
    refresh();
  }
  return {apply,mount};
}
