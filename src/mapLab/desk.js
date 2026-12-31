// One scroll surface per order book. Jumping only changes the view. The
// canvas, elapsed time, current command and outstanding orders stay live.
function deskStart(){
  const panel=$('#desk aside');
  const jumps=[
    ['#toMission','.brief'],['#toGroups','#groups'],
    ['#toTargets','#targets'],['#toTeams','#individual']
  ];
  let queued=false,chosen=null;
  const current=()=>{
    queued=false;
    if(!$('#quick').offsetHeight)return;
    const y=panel.getBoundingClientRect().top;
    let selected=0;
    for(const [i,[,to]] of jumps.entries()){
      const el=$(to);
      if(el.getBoundingClientRect().top<y+14&&el.offsetHeight)selected=i;
    }
    if(panel.scrollTop>5&&panel.scrollHeight-panel.clientHeight-panel.scrollTop<=1){
      selected=$('#individual').open?3:2;
    }
    if(chosen&&Math.abs(chosen.scroll-panel.scrollTop)<=2)selected=chosen.i;
    else chosen=null;
    for(const [i,[id]] of jumps.entries()){
      if(i===selected)$(id).setAttribute('aria-current','location');
      else $(id).removeAttribute('aria-current');
    }
  };
  function track(){
    if(!queued){queued=true;requestAnimationFrame(current)}
  }
  for(const [i,[id]] of jumps.entries()){
    $(id).onclick=e=>{
      if(i===3)$('#individual').open=true;
      const aim=$('#targets');
      const enough=aim.getBoundingClientRect().bottom-$('#modes').getBoundingClientRect().top+12<=panel.clientHeight;
      const signal=i===0&&!$('#manual').hidden;
      const target=signal?$('#manual'):i===2?(enough?$('#modes'):$('#orderLabel')):$(jumps[i][1]);
      const top=target.getBoundingClientRect().top-panel.getBoundingClientRect().top;
      if(signal){
        const bottom=panel.scrollTop+top+target.offsetHeight;
        panel.scrollTop=Math.max(0,bottom+7-panel.clientHeight);
      }else panel.scrollTop=i?panel.scrollTop+top-4:0;
      chosen={i,scroll:panel.scrollTop};
      if(e.detail===0){
        const focus=signal?target:$(jumps[i][1]).querySelector('summary,button:not([disabled]):not([hidden])')||panel;
        focus.focus({preventScroll:true});
      }
      track();
    };
  }
  panel.addEventListener('resetposition',()=>{chosen=null;track()});
  panel.addEventListener('scroll',track,{passive:true});
  new ResizeObserver(track).observe(panel);
  new ResizeObserver(track).observe($('.control'));
}
function deskReset(){
  const aside=$('#desk aside');
  aside.scrollTop=0;aside.dispatchEvent(new Event('resetposition'));
  const nav=$('header nav');
  const selected=$('header nav [aria-pressed=true]');
  if(selected&&nav.clientWidth){
    const x=selected.getBoundingClientRect().left-nav.getBoundingClientRect().left;
    nav.scrollLeft+=x+(selected.offsetWidth-nav.clientWidth)/2;
  }
}
function deskCall(){
  const name=game.wings[selection]?.name;
  const order=$('[data-mode="'+mode+'"]');
  const label=$('#orderLabel');
  if(name&&order){
    const cue=roleName(name)+(team?' · One team':'')+'   /   '+(append?'Add stop':order.textContent);
    if(label.textContent!==cue)label.textContent=cue;
  }
  const waiting=game.manual&&!game.result;
  $('#toMission').toggleAttribute('data-call',!!waiting);
  const text=waiting?'Signal':'Mission';
  if($('#toMission').textContent!==text)$('#toMission').textContent=text;
}
