// Lines are briefing sketches, never game orders. Lettered anchors below
// project from objective locations captured by the same camera as the plate.
// Each label is [site, horizontal offset, vertical offset, optional name].
function reconPlan(key,index){
  const gateShut=journey.rows[4]?.parcel?.latch===false;
  const load=journey.rows[1]?.parcel?.allocation;
  const rail=load&&load!=='armor';
  return {
    light:[
      {lines:[[[750,594],'W','A']],tags:[['W',170,100],['A',-178,-70]]},
      {lines:[[[750,594],'W','M']],tags:[['W',160,90],['M',-176,-70,'Smoke · Mill']]}
    ],
    anne:[
      {lines:[['F','C','E']],tags:[['F',-135,91],['C',-164,-70],['E',-178,-48]]},
      {lines:[['F','M','W'],['F','C','E']],tags:[['W',-35,-72],['E',35,-72],['F',0,100]]}
    ],
    plain:[
      {sheet:'plain'},
      {lines:[[[1086,795],'R','K','Q','N']],tags:[['N',-148,-71],['K',-42,124],['Q',-156,32],['E',-194,110]]}
    ],
    siversk:[
      load==='armor'?
        {lines:[[[696,708],'S'],[[1074,675],'P',[1134,240],'F']],tags:[['S',-186,80],['P',134,90],['F',-112,-98]]}:
        {sheet:'siversk'},
      rail?{lines:[[[696,708],'S','N','F'],[[231,662],'Y','T']],tags:[['F',-120,-84],['T',0,-102],['Y',-33,107]]}:
        {lines:[[[1074,675],'P',[1120,245],'F']],tags:[['F',-149,-80],['P',140,96],['S',-157,88]]}
    ],
    shift:[
      {lines:[[[822,213],[572,267],'L']],tags:[['H',164,-71],['L',-139,96]]},
      {lines:[[[915,270],[580,400],'P'],[[822,213],'L']],tags:[['L',-152,-75],['P',165,82],['H',165,-64]]}
    ],
    estate:[
      {lines:[[[228,457],'B','C','D','A']],tags:[['B',0,120],['C',0,120],['D',0,-116],['A',0,-116]]},
      {lines:[['B','C',[1320,972],[1320,412],'D'],['C','D']],tags:[['B',0,115],['C',0,115],['D',0,-115]]}
    ],
    gate:[
      {lines:[[[342,498],'A','C'],[[345,138],'H','A']],tags:[['A',0,110],['C',-68,-117],['H',0,-93]]},
      {lines:[[[342,498],'A'],[[345,138],'H','Y','C'],[[330,812],'M','C']],tags:[['A',-105,107],['Y',-35,-107],['M',-93,103],['C',8,114]]}
    ],
    dusk:[
      {lines:[['H','W','T','S']],tags:[['W',79,-88],['T',106,-97],['S',185,-22]]},
      gateShut?{lines:[['H','W','T','S']],tags:[['W',118,-88,'First pair'],['T',112,-97,'Turn here'],['S',185,-22]]}:
        {lines:[['H','L','P','S']],tags:[['P',-135,-91],['S',166,-52]]}
    ],
    right:[
      {lines:[['B','A','R','X'],[[1025,459],'T']],tags:[['A',-114,98],['R',-78,-93],['T',-43,107]]},
      {lines:[['C','B','A','T','X']],tags:[['C',50,-92],['A',0,-100],['T',-63,112]]}
    ],
    last:[
      {lines:[['A','J','W']],tags:[['W',-176,84],['J',-151,-90],['A',16,100]]},
      {lines:[['A','R','P']],tags:[['W',-160,-95],['R',-166,60],['A',-55,-116]]}
    ]
  }[key][index];
}

function reconDrawing(frame,plan){
  if(plan.sheet)return '/two-bells/plates/'+plan.sheet+'.svg';
  const {width,height,sites}=frame;
  const at=p=>typeof p==='string'?sites[p]:p;
  let strokes='',labels='';
  for(const path of plan.lines){
    const points=path.map(p=>at(p).slice(0,2).join(',')).join(' ');
    strokes+='<polyline points="'+points+'" stroke="#141815" stroke-width="15"/>'+
      '<polyline points="'+points+'" stroke="#ffda73" stroke-width="8" stroke-dasharray="26 16" marker-end="url(#tip)"/>';
  }
  for(const [site,dx,dy,name] of plan.tags){
    const [x,y,title]=sites[site],label=(name||title).toUpperCase();
    const w=label.length*20+94;
    const left=Math.max(10,Math.min(width-w-10,x+dx-w/2));
    labels+='<g transform="translate('+x+' '+y+')">'+
      '<path stroke="#ffda73" stroke-width="4" d="M0 0L'+dx+' '+dy+'"/>'+
      '<circle r="32" stroke="#141815" stroke-width="10"/><circle r="32" stroke="#ffda73" stroke-width="5"/>'+
      '<g transform="translate('+(left-x)+' '+dy+')"><rect y="-31" width="'+w+'" height="62" fill="#141815" stroke="#ffda73" stroke-width="2"/>'+
      '<rect y="-31" width="57" height="62" fill="#ffda73"/>'+
      '<text x="28" y="12" text-anchor="middle" fill="#141815">'+site+'</text>'+
      '<text x="73" y="12" fill="#ffdf8c" textLength="'+(w-91)+'" lengthAdjust="spacingAndGlyphs">'+label+'</text></g></g>';
  }
  // Local authored site names only. Render in an isolated image, outside the document.
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'">'+
    '<defs><marker id="tip" orient="auto" refX="8" refY="4" markerWidth="9" markerHeight="8">'+
    '<path fill="#ffda73" stroke="#141815" stroke-width=".4" d="M1 1L8 4L1 7L3 4Z"/></marker></defs>'+
    '<g fill="none" stroke-linejoin="round" font-family="monospace" font-weight="bold" font-size="34">'+strokes+labels+'</g></svg>');
}

function platePhoto(key){
  const image=new Image();
  image.alt=chapters.find(c=>c[0]===key)[3]+' · aerial view';
  image.src='/two-bells/plates/'+key+'.webp';
  return image;
}

function planCard(key,plans){
  const frame=plateFrames[key];
  const card=document.createElement('button');
  card.className='reconCard';card.type='button';
  card.setAttribute('aria-label','Enlarge battlefield plan');
  const photo=platePhoto(key),ink=new Image();
  ink.alt='';ink.className='reconInk';
  const expand=document.createElement('span');expand.textContent='Enlarge  ↗';
  const crop=document.createElement('div');crop.className='reconCrop';
  crop.append(photo,ink);card.append(crop,expand);
  function choose(i){
    ink.src=reconDrawing(frame,reconPlan(key,i));
    card.title=plans[i][0]+' · '+plans[i][1];
  }
  choose(0);
  card.onclick=()=>{
    const d=document.createElement('dialog');
    d.id='reconViewer';d.setAttribute('aria-label',photo.alt);
    const controls=document.createElement('div');controls.className='reconTools';
    const view=document.createElement('div');view.className='reconFull';
    const terrain=photo.cloneNode(),overlay=ink.cloneNode();
    view.append(terrain,overlay);
    const tabs=plans.map(([name],i)=>button(controls,name,()=>{
      overlay.src=reconDrawing(frame,reconPlan(key,i));
      tabs.forEach((tab,n)=>tab.setAttribute('aria-pressed',i===n));
      description.textContent=plans[i][1];
    }));
    const description=document.createElement('p');
    button(controls,'Ink',e=>{
      overlay.hidden=!overlay.hidden;
      toggle.setAttribute('aria-pressed',!overlay.hidden);
    });
    const toggle=controls.lastElementChild;
    toggle.setAttribute('aria-pressed','true');
    button(controls,'Close',()=>d.close());
    d.append(controls,view,description);
    d.addEventListener('close',()=>d.remove(),{once:true});
    document.body.append(d);d.showModal();
    tabs[plans.findIndex(([name])=>card.title.startsWith(name))].click();
  };
  return {card,choose};
}
