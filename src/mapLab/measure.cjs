// Renderer probe for a desktop host, including two CSS viewport sizes.
// Measure input dispatch to the following paint opportunity with two rAFs.
// Device, compositing, network and physical display delays are excluded.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const url=pathToFileURL(resolve(process.argv[2],'index.html')).href;
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN||'/opt/google/chrome/chrome'});
 try{
  for(const width of [1440,390]){
    const phone=width<700;
    const p=await b.newPage({viewport:{width,height:phone?844:900},isMobile:phone,hasTouch:phone});
    await p.goto(url);await p.selectOption('#size','24');
    const press=sel=>phone?p.tap(sel):p.click(sel);
    for(const n of [1,2,4,5,6]){
      await press('#groups button:nth-child('+n+')');
      await press('#targets button:nth-child('+(n<=2?2:3)+')');
    }
    await press('#speed');await press('#speed');await press('#go');
    await p.getByText('00:00',{exact:true}).waitFor({state:'hidden'});
    await p.evaluate(()=>{
      const start=performance.now(),data=window.probe={start,inputs:[],frames:[]};
      let last;
      function measure(t){
        if(last)data.frames.push(t-last);
        last=t;
        if(t-start<12000)requestAnimationFrame(measure);
      }
      requestAnimationFrame(measure);
      document.addEventListener('click',e=>{
        if(!e.target.closest('#groups'))return;
        const dispatch=performance.now();
        requestAnimationFrame(()=>requestAnimationFrame(()=>data.inputs.push(performance.now()-dispatch)));
      },true);
    });
    for(let i=0;i<12;i++){
      await press('#groups button:nth-child('+(i%6+1)+')');await p.waitForTimeout(360);
    }
    await p.waitForFunction(()=>performance.now()-window.probe.start>=12000);
    const report=await p.evaluate(()=>{
      const {frames,inputs}=window.probe;
      const stats=a=>{
        a.sort((x,y)=>x-y);
        const q=f=>+a[Math.ceil(a.length*f)-1].toFixed(1);
        return {count:a.length,median:q(.5),p95:q(.95),worst:q(1)};
      };
      return {frameMs:stats(frames),inputMs:stats(inputs),clock:document.querySelector('#clock').textContent};
    });
    console.log(JSON.stringify({width,...report}));await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
