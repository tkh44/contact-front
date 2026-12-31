// Pixel anchors on the 1536 × 1024 district survey. Routes are drawn along
// the roads in the picture, independent of each mission's local game grid.
const districtRoads=[
  [[182,835],[167,781],[147,745],[161,707],[225,605],[241,582],[281,536],[261,482]],
  [[261,482],[294,528],[359,587],[455,630],[537,656],[547,679],[507,726]],
  [[507,726],[546,666],[577,656],[583,614],[610,580],[582,484],[576,430],[530,392],[547,333],[613,326]],
  [[613,326],[687,318],[808,300],[860,307],[882,330],[925,372],[993,408],[1057,435]],
  [[1057,435],[1031,516],[982,545],[976,581],[1035,611],[1029,702],[1037,749],[1007,805],[982,850],[1044,897],[1112,909],[1171,842],[1194,731]],
  [[1194,731],[1236,790],[1378,844],[1464,827],[1442,704],[1449,623],[1406,574],[1238,509],[1145,470],[1142,335],[1194,298],[1234,276],[1243,244],[1328,229],[1313,192]],
  [[1313,192],[1324,219],[1254,240],[1234,274],[1190,302],[1140,327],[1071,326],[1057,435]]
];
const districtNotes=[
  ['Eyes on the wall',436,857],['Fuel here',148,380],['Hold two fields',683,832],
  ['Keep crossing open',864,188],['Send the car',1209,558],['Take the arsenal',957,687],
  ['Secure the pass',1060,118],['Watch the beam',1210,558],['Ambulances first',1060,118],
  ['Bring them home',442,857]
];
function drawRoute(selected,passed){
  const ctx=$('#routeArt').getContext('2d');
  ctx.clearRect(0,0,1536,1024);
  ctx.lineCap=ctx.lineJoin='round';
  ctx.shadowColor='#120e0ac9';ctx.shadowBlur=4;ctx.shadowOffsetY=2;
  // Two passes leave an uneven wax-pencil edge. The seed keeps ink stable.
  let seed=12;
  function mark(points,color,width,dash=[]){
    for(let pass=0;pass<2;pass++){
      ctx.beginPath();
      const wobble=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5)*(pass?5:1.8);
      points.forEach(([x,y],i)=>{
        if(!i)return ctx.moveTo(x,y);
        const [a,b]=points[i-1],steps=Math.ceil(Math.hypot(x-a,y-b)/12);
        for(let j=1;j<=steps;j++)ctx.lineTo(a+(x-a)*j/steps+wobble(),b+(y-b)*j/steps+wobble());
      });
      ctx.setLineDash(dash);ctx.lineWidth=pass?width*.52:width;
      if(!pass){
        ctx.strokeStyle='#191509a8';ctx.lineWidth=width+3;ctx.stroke();
        ctx.lineWidth=width;
      }
      ctx.strokeStyle=color;ctx.globalAlpha=pass ? .54 : .96;ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  const chalk='#fff5d2',amber='#ffdc77',red='#ff5935';
  function arrow(x,y,angle,color,size){
    const wing=a=>[x-size*Math.cos(angle+a),y-size*Math.sin(angle+a)];
    mark([wing(.48),[x,y],wing(-.43)],color,4);
  }
  const last=districtRoads[6].concat(districtRoads.slice(0,4).flat().reverse());
  const legs=[[],...districtRoads,districtRoads[6].slice().reverse(),last];
  for(const [i,road] of districtRoads.entries()){
    if(i+1<passed)mark(road,chalk,3);
    else mark(road,'#fff6d3e8',3.5,[11,10]);
  }
  if(selected)mark(legs[selected],amber,6);
  // Ring each actual landmark. A second, unfinished sweep picks out the selection.
  for(const [x,y,visits] of towns){
    const active=visits.includes(selected),r=active?54:18;
    const ring=Array.from({length:active?61:41},(_,i)=>{
      const a=i*Math.PI/20-.9,rx=r+(i>40?6:0);
      return [x+Math.cos(a)*rx+Math.sin(2*a+x)*1.5,y+Math.sin(a)*rx*.82-Math.cos(a+x)*4];
    });
    mark(ring,active?red:chalk,active?6:4);
    if(!active)continue;
    const [text,nx,ny]=districtNotes[selected];
    const note=$('#fieldNote');
    note.textContent=text;
    note.style.left=nx/1536*100+'%';note.style.top=ny/1024*100+'%';
    const dx=Math.sign(nx-x),above=ny<y;
    const end=[x+dx*60,y+(above?-13:0)];
    const start=[nx-dx*42,ny+(above?42:-22)];
    const bend=[end[0]+dx*51,above?start[1]+14:end[1]-27];
    mark([start,bend,end],amber,4);
    arrow(...end,Math.atan2(end[1]-bend[1],end[0]-bend[0]),amber,22);
  }
}
function bindDistrict(){
  const sheet=$('#surveySheet'),frame=$('#mapWindow'),points=new Map();
  let zoom=1,x=0,y=0,dragged=false;
  function apply(){
    const clamp=(n,d)=>Math.max(d*(1-zoom),Math.min(0,n));
    x=clamp(x,frame.clientWidth);y=clamp(y,frame.clientHeight);
    sheet.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')';
    frame.dataset.zoomed=zoom>1;
    $('#zoomLess').disabled=zoom<=1;
    $('#zoomMore').disabled=zoom>=3;
  }
  function scale(value,cx=frame.clientWidth/2,cy=frame.clientHeight/2){
    const next=Math.max(1,Math.min(3,value));
    x=cx-(cx-x)*next/zoom;y=cy-(cy-y)*next/zoom;zoom=next;apply();
  }
  $('#zoomAll').onclick=()=>scale(1);
  $('#zoomMore').onclick=()=>scale(zoom+.5);
  $('#zoomLess').onclick=()=>scale(zoom-.5);
  frame.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    const r=frame.getBoundingClientRect();
    scale(zoom*Math.exp(-e.deltaY*.0015),e.clientX-r.left,e.clientY-r.top);
  },{passive:false});
  // Stop a fast pan from consuming the next tap as a browser fling cancellation.
  frame.addEventListener("touchmove",e=>{if(e.cancelable)e.preventDefault()},{passive:false});
  frame.onpointerdown=e=>{
    if(!points.size)dragged=false;
    points.set(e.pointerId,e);
    e.target.setPointerCapture(e.pointerId);
  };
  frame.onpointermove=e=>{
    const p=points.get(e.pointerId);if(!p)return;
    const dx=e.clientX-p.clientX,dy=e.clientY-p.clientY;
    if(!dragged&&points.size===1&&Math.hypot(dx,dy)<5)return;
    dragged=true;points.set(e.pointerId,e);
    const other=[...points.values()].find(pt=>pt.pointerId!==e.pointerId);
    if(other){
      const r=frame.getBoundingClientRect();
      const distance=pt=>Math.hypot(pt.clientX-other.clientX,pt.clientY-other.clientY);
      x+=dx/2;y+=dy/2;
      scale(zoom*distance(e)/Math.max(1,distance(p)),(e.clientX+other.clientX)/2-r.left,(e.clientY+other.clientY)/2-r.top);
    }else{x+=dx;y+=dy;apply()}
  };
  frame.onpointerup=frame.onpointercancel=e=>points.delete(e.pointerId);
  frame.addEventListener('click',e=>{if(dragged&&e.detail)e.stopPropagation()},true);
  new ResizeObserver(apply).observe(frame);
  $('#routeHelp').onclick=()=>{
    const note=$('#routeSummary');note.hidden=!note.hidden;
    $('#routeHelp').setAttribute('aria-expanded',!note.hidden);
  };
  apply();
}
