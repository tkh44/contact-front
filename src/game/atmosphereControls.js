import { choices, conditions } from './atmosphere.js';

export function viewConditions(params) {
  let settings=conditions(Object.fromEntries(params));
  function share(url) {
    for(const [key,value] of Object.entries(settings)) {
      if(value==='original') url.searchParams.delete(key);
      else url.searchParams.set(key,value);
    }
    return url;
  }
  function mount(host,renderer,links) {
    const panel=document.createElement('details');
    panel.className='sky-controls';
    panel.innerHTML='<summary>Conditions</summary><div>'+
      Object.entries(choices).map(([name,values])=>`<label>${name==='light'?'Light':name==='season'?'Foliage':'Weather'}
      <select name="${name}">${Object.entries(values).map(([value,text])=>
        `<option value="${value}">${text}</option>`).join('')}</select></label>`).join('')+
      '<p>Visual only. Spotting and cover stay the same.</p><button type="button">Restore mission look</button></div>';
    function update() {
      for(const select of panel.querySelectorAll('select')) select.value=settings[select.name];
      if (links) for(const a of links) a.href=share(new URL(a.href,window.location.href)).href;
    }
    function apply(changes) {
      settings=conditions(changes);
      renderer()?.setConditions?.(settings);
      update();
      try {window.history.replaceState(window.history.state,'',share(new URL(window.location.href)));} catch { /* Offline file */ }
    }
    panel.onchange=e=>apply({...settings,[e.target.name]:e.target.value});
    panel.querySelector('button').onclick=()=>apply({});
    panel.onfocusout=e=>{if(e.relatedTarget && !panel.contains(e.relatedTarget)) panel.open=false;};
    host.append(panel);
    update();
    return panel;
  }
  return {mount,share,get settings(){return settings;}};
}
